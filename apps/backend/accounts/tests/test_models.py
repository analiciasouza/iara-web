import pytest
from django.db import IntegrityError, transaction
from django.db.models import ProtectedError

from accounts.models import Institution, Role

from .factories import InstitutionFactory, MembershipFactory, UserFactory

pytestmark = pytest.mark.django_db


def test_user_str_returns_email() -> None:
    user = UserFactory(email="joao@example.com")
    assert str(user) == "joao@example.com"


def test_user_default_role_is_teacher() -> None:
    user = UserFactory()
    assert user.role == Role.TEACHER


def test_institution_cannot_be_deleted_while_it_has_a_membership() -> None:
    membership = MembershipFactory()
    institution = membership.institution

    with pytest.raises(ProtectedError):
        institution.delete()

    institution.refresh_from_db()
    assert institution.pk is not None


def test_institution_can_be_deleted_once_membership_is_gone() -> None:
    membership = MembershipFactory()
    institution = membership.institution
    membership.delete()

    institution_id = institution.pk
    institution.delete()

    assert not Institution.objects.filter(pk=institution_id).exists()


def test_institution_str_returns_name() -> None:
    institution = InstitutionFactory(name="Escola Municipal")
    assert str(institution) == "Escola Municipal"


def test_membership_str_combines_user_and_institution() -> None:
    membership = MembershipFactory()
    assert str(membership) == f"{membership.user.email} @ {membership.institution.name}"


def test_membership_is_unique_per_user_and_institution() -> None:
    institution = InstitutionFactory()
    user = UserFactory()
    MembershipFactory(user=user, institution=institution)

    with pytest.raises(IntegrityError):
        with transaction.atomic():
            MembershipFactory(user=user, institution=institution)
