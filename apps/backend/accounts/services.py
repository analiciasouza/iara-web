import logging
import smtplib
import unicodedata

from django.conf import settings
from django.contrib.auth.hashers import make_password
from django.contrib.auth.tokens import default_token_generator
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.mail import send_mail
from django.db import transaction
from django.template.loader import render_to_string
from django.utils.encoding import force_bytes, force_str
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken
from rest_framework_simplejwt.tokens import RefreshToken

from .models import Institution, Membership, Role, User

# Ausente no `update_profile`: não é `None`, que significa remover a foto.
_MISSING = object()

MIN_PASSWORD_LENGTH = 8

PASSWORD_EMAIL_INVITE = "invite"
PASSWORD_EMAIL_RESET = "reset"
_PASSWORD_EMAIL_SUBJECTS = {
    PASSWORD_EMAIL_INVITE: "Bem-vindo ao IARA: defina sua senha",
    PASSWORD_EMAIL_RESET: "IARA: redefinição de senha",
}

logger = logging.getLogger(__name__)


class InvalidTokenError(Exception):
    """Refresh token inválido, expirado ou já revogado."""


class IncorrectPasswordError(Exception):
    """Senha atual não confere. A mensagem não informa se a conta existe."""


class PasswordPolicyError(Exception):
    """Nova senha fora da política. `messages` vai para `error.details`."""

    def __init__(self, messages: list[str]) -> None:
        self.messages = messages
        super().__init__(messages[0])


class InvalidPasswordResetLinkError(Exception):
    """`uid` ou `token` inválido, expirado ou já usado."""


class PasswordEmailTemporaryError(Exception):
    """Falha passageira do provedor de e-mail. A task tenta de novo."""


class InstitutionInUseError(Exception):
    """`delete_institution` em instituição com professores vinculados."""


class InactiveInstitutionError(Exception):
    """Vínculo novo pedido em instituição desativada."""


def normalize_email(email: str) -> str:
    return email.lower().strip()


def create_teacher(*, email: str, name: str) -> User:
    """Cria um professor direto (sem instituição). Idempotente por e-mail normalizado."""
    user, _ = _get_or_invite_teacher(email=email, name=name)
    return user


def _get_or_invite_teacher(*, email: str, name: str) -> tuple[User, bool]:
    """Professor novo nasce sem senha utilizável e recebe o e-mail para defini-la."""
    user, created = User.objects.get_or_create(
        email=normalize_email(email),
        defaults={"name": name, "role": Role.TEACHER, "password": make_password(None)},
    )
    if created:
        _enqueue_password_email(user=user, kind=PASSWORD_EMAIL_INVITE)
    return user, created


def update_teacher(
    *, teacher: User, name: str | None = None, is_active: bool | None = None
) -> User:
    update_fields = []
    if name is not None:
        teacher.name = name
        update_fields.append("name")
    if is_active is not None:
        teacher.is_active = is_active
        update_fields.append("is_active")
    if update_fields:
        teacher.save(update_fields=update_fields)
    return teacher


def create_institution(*, name: str) -> Institution:
    return Institution.objects.create(name=name)


def update_institution(
    *, institution: Institution, name: str | None = None, is_active: bool | None = None
) -> Institution:
    """Desativar não mexe nos vínculos: o professor segue usando o app normalmente."""
    update_fields = []
    if name is not None:
        institution.name = name
        update_fields.append("name")
    if is_active is not None:
        institution.is_active = is_active
        update_fields.append("is_active")
    if update_fields:
        institution.save(update_fields=[*update_fields, "updated_at"])
    return institution


def delete_institution(*, institution: Institution) -> None:
    # O `PROTECT` do banco já barraria; checar antes dá a mensagem certa ao painel.
    if institution.memberships.exists():
        raise InstitutionInUseError(
            "Instituição com professores vinculados não pode ser excluída. Desative-a."
        )
    institution.delete()


@transaction.atomic
def create_membership(*, email: str, name: str, institution: Institution) -> Membership:
    """`get_or_create` pelo e-mail normalizado — é o que impede professor duplicado."""
    if not institution.is_active:
        raise InactiveInstitutionError("Instituição desativada não aceita novos vínculos.")
    user, _ = _get_or_invite_teacher(email=email, name=name)
    membership, _ = Membership.objects.get_or_create(user=user, institution=institution)
    return membership


def get_profile(*, user: User) -> User:
    return User.objects.prefetch_related("memberships__institution").get(pk=user.pk)


def _is_uppercase(character: str) -> bool:
    return unicodedata.category(character) == "Lu"


def _is_lowercase(character: str) -> bool:
    return unicodedata.category(character) == "Ll"


def _is_ascii_digit(character: str) -> bool:
    # `\d` do app é só 0–9. Dígito unicode (ex.: "١") não conta.
    return character.isascii() and character.isdigit()


def _is_special(character: str) -> bool:
    """Nem letra, nem número, nem espaço — a mesma classe do app."""
    if character.isspace():
        return False
    category = unicodedata.category(character)
    return not (category.startswith("L") or category.startswith("N"))


def password_policy_errors(password: str) -> list[str]:
    """Política do app (`password-rules.ts`). Não usa `AUTH_PASSWORD_VALIDATORS`:
    a lista de senha comum do Django recusaria senha que o checklist do app já aceitou.
    """
    errors = []
    if len(password) < MIN_PASSWORD_LENGTH:
        errors.append("A senha deve ter no mínimo 8 caracteres.")
    if not any(_is_uppercase(character) for character in password):
        errors.append("A senha deve ter pelo menos uma letra maiúscula.")
    if not any(_is_lowercase(character) for character in password):
        errors.append("A senha deve ter pelo menos uma letra minúscula.")
    if not any(_is_ascii_digit(character) for character in password):
        errors.append("A senha deve ter pelo menos um número.")
    if not any(_is_special(character) for character in password):
        errors.append("A senha deve ter pelo menos um caractere especial.")
    return errors


def change_password(*, user: User, current_password: str, new_password: str) -> None:
    """Troca a senha deste usuário. Não recebe id: não há como atingir outra conta."""
    if not user.check_password(current_password):
        raise IncorrectPasswordError("Senha atual incorreta.")
    if user.check_password(new_password):
        raise PasswordPolicyError(["A nova senha deve ser diferente da senha atual."])
    errors = password_policy_errors(new_password)
    if errors:
        raise PasswordPolicyError(errors)
    user.set_password(new_password)
    user.save(update_fields=["password"])


def request_password_reset(*, email: str) -> None:
    """Pede (ou reenvia) o link. Não devolve nada: a resposta não revela se a conta existe."""
    user = User.objects.filter(email=normalize_email(email), is_active=True).first()
    if user is not None:
        _enqueue_password_email(user=user, kind=PASSWORD_EMAIL_RESET)


def password_link_user(*, uid: str, token: str) -> User | None:
    """Dono do link, se ele ainda vale. Só confere: não gasta o token."""
    user = _user_from_uid(uid)
    if user is None or not default_token_generator.check_token(user, token):
        return None
    return user


def confirm_password_reset(*, uid: str, token: str, new_password: str) -> None:
    """Define a senha pelo link do e-mail — vale para recuperação e para o convite."""
    user = password_link_user(uid=uid, token=token)
    if user is None:
        raise InvalidPasswordResetLinkError("Link inválido ou expirado. Peça um novo e-mail.")
    errors = password_policy_errors(new_password)
    if errors:
        raise PasswordPolicyError(errors)
    with transaction.atomic():
        user.set_password(new_password)
        user.save(update_fields=["password"])
        # Quem pediu o link pode ter perdido o aparelho: sessões abertas não sobrevivem.
        _revoke_refresh_tokens(user)


def send_password_email(*, user_id: str, kind: str) -> None:
    """Gera o token na hora do envio e manda o e-mail de convite ou de recuperação."""
    user = User.objects.filter(pk=user_id, is_active=True).first()
    if user is None:
        return  # desativado entre o pedido e o envio
    uid = urlsafe_base64_encode(force_bytes(user.pk))
    context = {
        "name": user.name,
        "link": settings.PASSWORD_RESET_URL.format(
            uid=uid, token=default_token_generator.make_token(user)
        ),
        "valid_hours": settings.PASSWORD_RESET_TIMEOUT // 3600,
    }
    body = render_to_string(f"accounts/emails/password_{kind}.txt", context)
    try:
        send_mail(_PASSWORD_EMAIL_SUBJECTS[kind], body, None, [user.email])
    except OSError as exc:  # `SMTPException` é subclasse; rede e timeout também caem aqui
        if isinstance(exc, smtplib.SMTPException) and not _is_temporary_smtp_error(exc):
            # Permanente (destinatário recusado, credencial errada): repetir não resolve.
            logger.exception("E-mail de senha não enviado para o usuário %s.", user.pk)
            return
        raise PasswordEmailTemporaryError(str(exc)) from exc


def _is_temporary_smtp_error(exc: smtplib.SMTPException) -> bool:
    if isinstance(exc, smtplib.SMTPServerDisconnected | smtplib.SMTPConnectError):
        return True
    # Códigos 4xx do SMTP são falha passageira por definição (RFC 5321 §4.2.1).
    return isinstance(exc, smtplib.SMTPResponseException) and 400 <= exc.smtp_code < 500


def _enqueue_password_email(*, user: User, kind: str) -> None:
    # import local: `tasks.py` importa este módulo para delegar o envio.
    from .tasks import send_password_email_task

    transaction.on_commit(lambda: send_password_email_task.delay(str(user.pk), kind))


def _user_from_uid(uid: str) -> User | None:
    try:
        pk = force_str(urlsafe_base64_decode(uid))
        return User.objects.filter(pk=pk, is_active=True).first()
    except (ValueError, DjangoValidationError):
        return None


def _revoke_refresh_tokens(user: User) -> None:
    pending = OutstandingToken.objects.filter(user=user, blacklistedtoken__isnull=True)
    BlacklistedToken.objects.bulk_create([BlacklistedToken(token=token) for token in pending])


def update_profile(*, user: User, name: str | None = None, photo=_MISSING) -> User:
    """Atualiza nome e foto. `photo` omitido mantém o arquivo; `None` apaga."""
    update_fields = []
    previous_photo_name = ""
    if name is not None:
        user.name = name
        update_fields.append("name")
    if photo is not _MISSING:
        previous_photo_name = user.photo.name if user.photo else ""
        user.photo = photo
        update_fields.append("photo")
    if update_fields:
        user.save(update_fields=update_fields)
    current_photo_name = user.photo.name if user.photo else ""
    if previous_photo_name and previous_photo_name != current_photo_name:
        user.photo.storage.delete(previous_photo_name)
    return get_profile(user=user)


def logout(*, refresh_token: str) -> None:
    try:
        token = RefreshToken(refresh_token)
        token.blacklist()
    except TokenError as exc:
        raise InvalidTokenError(str(exc)) from exc
