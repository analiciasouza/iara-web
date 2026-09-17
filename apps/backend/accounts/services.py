from django.db import transaction
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken

from .models import Institution, Membership, Role, User


class InvalidTokenError(Exception):
    """Refresh token inválido, expirado ou já revogado."""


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


def logout(*, refresh_token: str) -> None:
    try:
        token = RefreshToken(refresh_token)
        token.blacklist()
    except TokenError as exc:
        raise InvalidTokenError(str(exc)) from exc
