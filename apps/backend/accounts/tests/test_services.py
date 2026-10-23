import pytest
from django.core.files.base import ContentFile
from django.core.files.storage import default_storage
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework_simplejwt.tokens import RefreshToken

from accounts import services
from accounts.models import Membership, Role, User

from .factories import InstitutionFactory, MembershipFactory, UserFactory

JPEG = b"\xff\xd8\xff\xe0" + b"\x00" * 12
CURRENT_PASSWORD = "Senha-forte-1"
NEW_PASSWORD = "Outra-senha-2"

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


class TestPasswordPolicy:
    @pytest.mark.parametrize(
        ("password", "message"),
        [
            ("Ab1!", "A senha deve ter no mínimo 8 caracteres."),
            ("abcdef1!", "A senha deve ter pelo menos uma letra maiúscula."),
            ("ABCDEF1!", "A senha deve ter pelo menos uma letra minúscula."),
            ("Abcdefg!", "A senha deve ter pelo menos um número."),
            ("Abcdefg1", "A senha deve ter pelo menos um caractere especial."),
            ("Abcdef1 ", "A senha deve ter pelo menos um caractere especial."),
            ("Ábcdef12", "A senha deve ter pelo menos um caractere especial."),
            ("Abcdefg!١", "A senha deve ter pelo menos um número."),
        ],
    )
    def test_names_each_broken_rule(self, password: str, message: str) -> None:
        assert message in services.password_policy_errors(password)

    def test_accepts_the_app_checklist(self) -> None:
        assert services.password_policy_errors("Abcdef1@") == []
        assert services.password_policy_errors("Abcdef1#") == []
        assert services.password_policy_errors("Abcdef1_") == []


class TestChangePassword:
    def test_replaces_the_password(self) -> None:
        user = UserFactory(password=CURRENT_PASSWORD)

        services.change_password(
            user=user, current_password=CURRENT_PASSWORD, new_password=NEW_PASSWORD
        )

        user.refresh_from_db()
        assert user.check_password(NEW_PASSWORD)

    def test_rejects_the_current_password_without_changing_it(self) -> None:
        user = UserFactory(password=CURRENT_PASSWORD)

        with pytest.raises(services.IncorrectPasswordError, match="Senha atual incorreta."):
            services.change_password(
                user=user, current_password="errada", new_password=NEW_PASSWORD
            )

        user.refresh_from_db()
        assert user.check_password(CURRENT_PASSWORD)

    def test_rejects_reusing_the_current_password(self) -> None:
        user = UserFactory(password=CURRENT_PASSWORD)

        with pytest.raises(services.PasswordPolicyError) as exc_info:
            services.change_password(
                user=user, current_password=CURRENT_PASSWORD, new_password=CURRENT_PASSWORD
            )

        assert exc_info.value.messages == ["A nova senha deve ser diferente da senha atual."]

    def test_rejects_a_password_outside_the_policy(self) -> None:
        user = UserFactory(password=CURRENT_PASSWORD)

        with pytest.raises(services.PasswordPolicyError) as exc_info:
            services.change_password(
                user=user, current_password=CURRENT_PASSWORD, new_password="sem-regra"
            )

        assert exc_info.value.messages


class TestUpdateProfile:
    def test_updates_the_name_and_keeps_the_photo_when_it_is_omitted(self) -> None:
        user = UserFactory(name="Antigo")
        user.photo.save("foto.jpg", ContentFile(JPEG), save=True)
        previous_name = user.photo.name

        updated = services.update_profile(user=user, name="Novo")

        assert updated.name == "Novo"
        assert updated.photo.name == previous_name
        assert default_storage.exists(previous_name)

    def test_replaces_the_photo_and_deletes_the_previous_file(self) -> None:
        user = UserFactory()
        user.photo.save("antes.jpg", ContentFile(JPEG), save=True)
        previous_name = user.photo.name
        upload = SimpleUploadedFile("depois.jpg", JPEG, content_type="image/jpeg")

        updated = services.update_profile(user=user, photo=upload)

        assert updated.photo.name != previous_name
        assert default_storage.exists(updated.photo.name)
        assert not default_storage.exists(previous_name)

    def test_clears_the_photo(self) -> None:
        user = UserFactory()
        user.photo.save("foto.jpg", ContentFile(JPEG), save=True)
        previous_name = user.photo.name

        updated = services.update_profile(user=user, photo=None)

        assert not updated.photo
        assert not default_storage.exists(previous_name)

    def test_no_op_when_nothing_is_provided(self) -> None:
        user = UserFactory(name="Mantém")

        updated = services.update_profile(user=user)

        assert updated.name == "Mantém"
        assert not updated.photo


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
