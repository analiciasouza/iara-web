import pytest

from accounts.models import Role, User

pytestmark = pytest.mark.django_db


def test_create_user_normalizes_email_domain() -> None:
    user = User.objects.create_user(email="ana@EXAMPLE.com", password="senha-forte-123", name="Ana")

    assert user.email == "ana@example.com"
    assert user.check_password("senha-forte-123")
    assert user.is_staff is False
    assert user.is_superuser is False


def test_create_user_without_email_raises() -> None:
    with pytest.raises(ValueError):
        User.objects.create_user(email="", password="x", name="Sem email")


def test_create_superuser_sets_admin_role_and_flags() -> None:
    admin = User.objects.create_superuser(
        email="admin@example.com", password="senha-forte-123", name="Admin"
    )

    assert admin.role == Role.ADMIN
    assert admin.is_staff is True
    assert admin.is_superuser is True


def test_create_superuser_rejects_is_staff_false() -> None:
    with pytest.raises(ValueError):
        User.objects.create_superuser(
            email="admin@example.com", password="x", name="Admin", is_staff=False
        )


def test_create_superuser_rejects_is_superuser_false() -> None:
    with pytest.raises(ValueError):
        User.objects.create_superuser(
            email="admin@example.com", password="x", name="Admin", is_superuser=False
        )
