import pytest
from rest_framework_simplejwt.tokens import RefreshToken

from accounts import services
from accounts.models import Membership, Role, User

from .factories import InstitutionFactory, MembershipFactory, UserFactory

pytestmark = pytest.mark.django_db


class TestNormalizeEmail:
    def test_lowercases_and_strips(self) -> None:
        assert services.normalize_email("  Joao@X.com  ") == "joao@x.com"


class TestCreateTeacher:
    def test_creates_teacher_with_role_teacher(self) -> None:
        teacher = services.create_teacher(email="Ana@Example.com", name="Ana")

        assert teacher.email == "ana@example.com"
        assert teacher.role == Role.TEACHER

    def test_is_idempotent_for_same_email_regardless_of_case(self) -> None:
        services.create_teacher(email="Joao@X.com", name="Joao")
        services.create_teacher(email="joao@x.com", name="Joao outra vez")

        assert User.objects.filter(email="joao@x.com").count() == 1


class TestUpdateTeacher:
    def test_updates_only_provided_fields(self) -> None:
        teacher = UserFactory(name="Nome antigo", is_active=True)

        updated = services.update_teacher(teacher=teacher, name="Nome novo")

        updated.refresh_from_db()
        assert updated.name == "Nome novo"
        assert updated.is_active is True

    def test_can_deactivate_teacher(self) -> None:
        teacher = UserFactory(is_active=True)

        services.update_teacher(teacher=teacher, is_active=False)

        teacher.refresh_from_db()
        assert teacher.is_active is False

    def test_no_op_when_nothing_is_provided(self) -> None:
        teacher = UserFactory(name="Mantém")

        result = services.update_teacher(teacher=teacher)

        assert result.name == "Mantém"


class TestCreateInstitution:
    def test_creates_institution(self) -> None:
        institution = services.create_institution(name="Escola Municipal")

        assert institution.name == "Escola Municipal"
        assert institution.is_active is True


class TestCreateMembership:
    def test_creates_user_and_membership_when_none_exist(self) -> None:
        institution = InstitutionFactory()

        membership = services.create_membership(
            email="novo@example.com", name="Novo Professor", institution=institution
        )

        assert membership.user.email == "novo@example.com"
        assert membership.institution == institution

    def test_normalizes_email_to_avoid_duplicate_teacher(self) -> None:
        institution = InstitutionFactory()

        services.create_membership(email="Maria@Escola.com", name="Maria", institution=institution)
        services.create_membership(email="maria@escola.com ", name="Maria", institution=institution)

        assert User.objects.filter(email="maria@escola.com").count() == 1
        assert Membership.objects.filter(user__email="maria@escola.com").count() == 1

    def test_reuses_existing_teacher_across_institutions(self) -> None:
        teacher = UserFactory(email="prof@escola.com")
        institution_a = InstitutionFactory()
        institution_b = InstitutionFactory()

        services.create_membership(email="prof@escola.com", name="Prof", institution=institution_a)
        services.create_membership(email="prof@escola.com", name="Prof", institution=institution_b)

        assert User.objects.filter(email="prof@escola.com").count() == 1
        assert Membership.objects.filter(user=teacher).count() == 2

    def test_is_idempotent_when_membership_already_exists(self) -> None:
        institution = InstitutionFactory()
        services.create_membership(email="dup@escola.com", name="Dup", institution=institution)

        services.create_membership(email="dup@escola.com", name="Dup", institution=institution)

        assert Membership.objects.filter(institution=institution).count() == 1


class TestGetProfile:
    def test_returns_user_with_memberships_prefetched(self) -> None:
        membership = MembershipFactory()

        profile = services.get_profile(user=membership.user)

        assert list(profile.memberships.all()) == [membership]


class TestLogout:
    def test_blacklists_valid_refresh_token(self) -> None:
        user = UserFactory()
        refresh = RefreshToken.for_user(user)

        services.logout(refresh_token=str(refresh))

        with pytest.raises(services.InvalidTokenError):
            services.logout(refresh_token=str(refresh))

    def test_raises_invalid_token_error_for_garbage_token(self) -> None:
        with pytest.raises(services.InvalidTokenError):
            services.logout(refresh_token="not-a-real-token")
