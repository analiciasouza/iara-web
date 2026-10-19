import unicodedata

from django.db import transaction
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken

from .models import Institution, Membership, Role, User

# Ausente no `update_profile`: não é `None`, que significa remover a foto.
_MISSING = object()

MIN_PASSWORD_LENGTH = 8


class InvalidTokenError(Exception):
    """Refresh token inválido, expirado ou já revogado."""


class IncorrectPasswordError(Exception):
    """Senha atual não confere. A mensagem não informa se a conta existe."""


class PasswordPolicyError(Exception):
    """Nova senha fora da política. `messages` vai para `error.details`."""

    def __init__(self, messages: list[str]) -> None:
        self.messages = messages
        super().__init__(messages[0])


def normalize_email(email: str) -> str:
    return email.lower().strip()


def create_teacher(*, email: str, name: str) -> User:
    """Cria um professor direto (sem instituição). Idempotente por e-mail normalizado."""
    user, _ = User.objects.get_or_create(
        email=normalize_email(email),
        defaults={"name": name, "role": Role.TEACHER},
    )
    return user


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


@transaction.atomic
def create_membership(*, email: str, name: str, institution: Institution) -> Membership:
    """`get_or_create` pelo e-mail normalizado — é o que impede professor duplicado."""
    user, _ = User.objects.get_or_create(
        email=normalize_email(email),
        defaults={"name": name, "role": Role.TEACHER},
    )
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
