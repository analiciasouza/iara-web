import pytest
from rest_framework.test import APIClient

from accounts.models import Role, User

from .factories import AdminUserFactory, InstitutionFactory, MembershipFactory, UserFactory

pytestmark = pytest.mark.django_db

PASSWORD = "senha-forte-123"


@pytest.fixture
def client() -> APIClient:
    return APIClient()


def authenticated_client(user: User) -> APIClient:
    client = APIClient()
    client.force_authenticate(user=user)
    return client


class TestAuthFlow:
    def test_login_returns_access_and_refresh(self, client: APIClient) -> None:
        UserFactory(email="prof@escola.com", password=PASSWORD)

        response = client.post(
            "/api/v1/auth/token/", {"email": "prof@escola.com", "password": PASSWORD}
        )

        assert response.status_code == 200
        assert "access" in response.data
        assert "refresh" in response.data

    def test_login_with_wrong_password_returns_401_with_error_contract(
        self, client: APIClient
    ) -> None:
        UserFactory(email="prof@escola.com", password=PASSWORD)

        response = client.post(
            "/api/v1/auth/token/", {"email": "prof@escola.com", "password": "errada"}
        )

        assert response.status_code == 401
        assert response.data["error"]["code"] == "UNAUTHENTICATED"

    def test_refresh_rotates_pair(self, client: APIClient) -> None:
        UserFactory(email="prof@escola.com", password=PASSWORD)
        login = client.post(
            "/api/v1/auth/token/", {"email": "prof@escola.com", "password": PASSWORD}
        )

        response = client.post(
            "/api/v1/auth/token/refresh/", {"refresh": login.data["refresh"]}
        )

        assert response.status_code == 200
        assert "access" in response.data

    def test_logout_blacklists_refresh_token(self, client: APIClient) -> None:
        user = UserFactory(email="prof@escola.com", password=PASSWORD)
        login = client.post(
            "/api/v1/auth/token/", {"email": "prof@escola.com", "password": PASSWORD}
        )
        auth_client = authenticated_client(user)

        response = auth_client.post("/api/v1/auth/logout/", {"refresh": login.data["refresh"]})

        assert response.status_code == 204

    def test_logout_with_invalid_refresh_returns_validation_error(self) -> None:
        user = UserFactory()
        auth_client = authenticated_client(user)

        response = auth_client.post("/api/v1/auth/logout/", {"refresh": "garbage"})

        assert response.status_code == 400
        assert response.data["error"]["code"] == "VALIDATION"

    def test_logout_requires_authentication(self, client: APIClient) -> None:
        response = client.post("/api/v1/auth/logout/", {"refresh": "whatever"})

        assert response.status_code == 401
        assert response.data["error"]["code"] == "UNAUTHENTICATED"

    def test_me_returns_profile_and_memberships(self) -> None:
        membership = MembershipFactory()
        auth_client = authenticated_client(membership.user)

        response = auth_client.get("/api/v1/auth/me/")

        assert response.status_code == 200
        assert response.data["email"] == membership.user.email
        assert len(response.data["memberships"]) == 1
        assert response.data["memberships"][0]["institution"]["id"] == str(
            membership.institution.id
        )

    def test_me_requires_authentication(self, client: APIClient) -> None:
        response = client.get("/api/v1/auth/me/")

        assert response.status_code == 401


class TestTeacherViewSetPermissions:
    def test_anonymous_gets_401(self, client: APIClient) -> None:
        response = client.get("/api/v1/teachers/")

        assert response.status_code == 401
        assert response.data["error"]["code"] == "UNAUTHENTICATED"

    def test_teacher_gets_403_not_404(self) -> None:
        teacher = UserFactory(role=Role.TEACHER)
        auth_client = authenticated_client(teacher)

        response = auth_client.get("/api/v1/teachers/")

        assert response.status_code == 403
        assert response.data["error"]["code"] == "FORBIDDEN"

    def test_admin_can_list_teachers(self) -> None:
        admin = AdminUserFactory()
        UserFactory.create_batch(2, role=Role.TEACHER)
        auth_client = authenticated_client(admin)

        response = auth_client.get("/api/v1/teachers/")

        assert response.status_code == 200
        assert response.data["count"] == 2

    def test_admin_users_are_not_listed_as_teachers(self) -> None:
        admin = AdminUserFactory()
        AdminUserFactory()
        auth_client = authenticated_client(admin)

        response = auth_client.get("/api/v1/teachers/")

        assert response.data["count"] == 0


class TestTeacherViewSetCrud:
    def test_admin_creates_teacher(self) -> None:
        admin = AdminUserFactory()
        auth_client = authenticated_client(admin)

        response = auth_client.post(
            "/api/v1/teachers/", {"email": "novo@escola.com", "name": "Novo"}
        )

        assert response.status_code == 201
        assert User.objects.filter(email="novo@escola.com", role=Role.TEACHER).exists()

    def test_admin_create_with_invalid_payload_returns_validation_contract(self) -> None:
        admin = AdminUserFactory()
        auth_client = authenticated_client(admin)

        response = auth_client.post("/api/v1/teachers/", {"name": "Sem e-mail"})

        assert response.status_code == 400
        assert response.data["error"]["code"] == "VALIDATION"
        assert "email" in response.data["error"]["details"]

    def test_admin_retrieves_teacher(self) -> None:
        admin = AdminUserFactory()
        teacher = UserFactory(role=Role.TEACHER)
        auth_client = authenticated_client(admin)

        response = auth_client.get(f"/api/v1/teachers/{teacher.id}/")

        assert response.status_code == 200
        assert response.data["id"] == str(teacher.id)

    def test_retrieving_admin_user_via_teachers_endpoint_returns_404(self) -> None:
        admin = AdminUserFactory()
        other_admin = AdminUserFactory()
        auth_client = authenticated_client(admin)

        response = auth_client.get(f"/api/v1/teachers/{other_admin.id}/")

        assert response.status_code == 404
        assert response.data["error"]["code"] == "NOT_FOUND"

    def test_admin_patches_teacher_name_and_active_flag(self) -> None:
        admin = AdminUserFactory()
        teacher = UserFactory(role=Role.TEACHER, is_active=True)
        auth_client = authenticated_client(admin)

        response = auth_client.patch(
            f"/api/v1/teachers/{teacher.id}/", {"is_active": False}, format="json"
        )

        assert response.status_code == 200
        teacher.refresh_from_db()
        assert teacher.is_active is False

    def test_put_is_not_allowed(self) -> None:
        admin = AdminUserFactory()
        teacher = UserFactory(role=Role.TEACHER)
        auth_client = authenticated_client(admin)

        response = auth_client.put(f"/api/v1/teachers/{teacher.id}/", {"name": "X"})

        assert response.status_code == 405

    def test_delete_is_not_allowed(self) -> None:
        admin = AdminUserFactory()
        teacher = UserFactory(role=Role.TEACHER)
        auth_client = authenticated_client(admin)

        response = auth_client.delete(f"/api/v1/teachers/{teacher.id}/")

        assert response.status_code == 405


class TestInstitutionViewSet:
    def test_anonymous_gets_401(self, client: APIClient) -> None:
        response = client.get("/api/v1/institutions/")

        assert response.status_code == 401

    def test_teacher_gets_403(self) -> None:
        teacher = UserFactory(role=Role.TEACHER)
        auth_client = authenticated_client(teacher)

        response = auth_client.get("/api/v1/institutions/")

        assert response.status_code == 403

    def test_admin_creates_institution(self) -> None:
        admin = AdminUserFactory()
        auth_client = authenticated_client(admin)

        response = auth_client.post("/api/v1/institutions/", {"name": "Escola Nova"})

        assert response.status_code == 201
        assert response.data["name"] == "Escola Nova"

    def test_admin_lists_institutions(self) -> None:
        admin = AdminUserFactory()
        InstitutionFactory.create_batch(3)
        auth_client = authenticated_client(admin)

        response = auth_client.get("/api/v1/institutions/")

        assert response.status_code == 200
        assert response.data["count"] == 3


class TestMembershipCreationAction:
    def test_admin_links_existing_teacher_by_email(self) -> None:
        admin = AdminUserFactory()
        institution = InstitutionFactory()
        teacher = UserFactory(email="ja-existe@escola.com")
        auth_client = authenticated_client(admin)

        response = auth_client.post(
            f"/api/v1/institutions/{institution.id}/memberships/",
            {"email": "ja-existe@escola.com", "name": "Ignorado"},
        )

        assert response.status_code == 201
        assert response.data["user"]["id"] == str(teacher.id)

    def test_admin_creates_teacher_account_when_email_is_new(self) -> None:
        admin = AdminUserFactory()
        institution = InstitutionFactory()
        auth_client = authenticated_client(admin)

        response = auth_client.post(
            f"/api/v1/institutions/{institution.id}/memberships/",
            {"email": "inedito@escola.com", "name": "Inédito"},
        )

        assert response.status_code == 201
        assert User.objects.filter(email="inedito@escola.com", role=Role.TEACHER).exists()

    def test_membership_on_unknown_institution_returns_404(self) -> None:
        admin = AdminUserFactory()
        auth_client = authenticated_client(admin)
        random_id = "00000000-0000-0000-0000-000000000000"

        response = auth_client.post(
            f"/api/v1/institutions/{random_id}/memberships/",
            {"email": "x@escola.com", "name": "X"},
        )

        assert response.status_code == 404
        assert response.data["error"]["code"] == "NOT_FOUND"

    def test_teacher_cannot_create_membership(self) -> None:
        teacher = UserFactory(role=Role.TEACHER)
        institution = InstitutionFactory()
        auth_client = authenticated_client(teacher)

        response = auth_client.post(
            f"/api/v1/institutions/{institution.id}/memberships/",
            {"email": "x@escola.com", "name": "X"},
        )

        assert response.status_code == 403
