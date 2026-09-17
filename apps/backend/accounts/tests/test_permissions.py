import pytest
from django.contrib.auth.models import AnonymousUser

from accounts.permissions import IsAdmin

from .factories import AdminUserFactory, UserFactory

pytestmark = pytest.mark.django_db


class _FakeRequest:
    def __init__(self, user) -> None:
        self.user = user


def test_admin_user_has_permission() -> None:
    request = _FakeRequest(AdminUserFactory())
    assert IsAdmin().has_permission(request, None) is True


def test_teacher_user_has_no_permission() -> None:
    request = _FakeRequest(UserFactory())
    assert IsAdmin().has_permission(request, None) is False


def test_anonymous_user_has_no_permission() -> None:
    request = _FakeRequest(AnonymousUser())
    assert IsAdmin().has_permission(request, None) is False
