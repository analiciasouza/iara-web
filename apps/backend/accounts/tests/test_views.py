import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APIClient

from accounts.models import Institution, Membership, Role, User
from accounts.serializers import absolute_file_url

from .factories import AdminUserFactory, InstitutionFactory, MembershipFactory, UserFactory

JPEG = b"\xff\xd8\xff\xe0" + b"\x00" * 12
PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 12
GIF = b"GIF89a" + b"\x00" * 12
WEBP = b"RIFF" + b"\x00\x00\x00\x00" + b"WEBP" + b"\x00" * 4
CURRENT_PASSWORD = "Senha-forte-1"
NEW_PASSWORD = "Outra-senha-2"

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
        assert response.data["error"] == {
            "code": "UNAUTHENTICATED",
            "message": "E-mail ou senha incorretos.",
            "details": {},
        }

    def test_refresh_rotates_pair(self, client: APIClient) -> None:
        UserFactory(email="prof@escola.com", password=PASSWORD)
        login = client.post(
            "/api/v1/auth/token/", {"email": "prof@escola.com", "password": PASSWORD}
        )

        response = client.post("/api/v1/auth/token/refresh/", {"refresh": login.data["refresh"]})

        assert response.status_code == 200
        assert "access" in response.data

    def test_refresh_with_malformed_token_returns_401_with_error_contract(
        self, client: APIClient
    ) -> None:
        response = client.post("/api/v1/auth/token/refresh/", {"refresh": "nao-e-um-token"})

        assert response.status_code == 401
        assert response.data["error"]["code"] == "UNAUTHENTICATED"
        assert response.data["error"]["message"] == "Sessão inválida ou expirada. Entre novamente."
        assert response.data["error"]["details"] == {}

    def test_refresh_already_rotated_returns_401_with_error_contract(
        self, client: APIClient
    ) -> None:
        """Com rotação e blacklist, o refresh já usado é recusado — o app desloga."""
        UserFactory(email="prof@escola.com", password=PASSWORD)
        login = client.post(
            "/api/v1/auth/token/", {"email": "prof@escola.com", "password": PASSWORD}
        )
        client.post("/api/v1/auth/token/refresh/", {"refresh": login.data["refresh"]})

        response = client.post("/api/v1/auth/token/refresh/", {"refresh": login.data["refresh"]})

        assert response.status_code == 401
        assert response.data["error"]["code"] == "UNAUTHENTICATED"

    def test_refresh_ignores_an_expired_access_token_in_the_header(self, client: APIClient) -> None:
        """O app pode mandar o Bearer vencido junto; o refresh não pode virar 401 por isso."""
        UserFactory(email="prof@escola.com", password=PASSWORD)
        login = client.post(
            "/api/v1/auth/token/", {"email": "prof@escola.com", "password": PASSWORD}
        )
        client.credentials(HTTP_AUTHORIZATION="Bearer token-vencido")

        response = client.post("/api/v1/auth/token/refresh/", {"refresh": login.data["refresh"]})

        assert response.status_code == 200

    def test_logout_without_bearer_returns_401(self, client: APIClient) -> None:
        response = client.post("/api/v1/auth/logout/", {"refresh": "qualquer"})

        assert response.status_code == 401
        assert response.data["error"]["code"] == "UNAUTHENTICATED"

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
        assert set(response.data) == {
            "id",
            "email",
            "name",
            "role",
            "is_active",
            "memberships",
            "photo",
        }
        assert response.data["email"] == membership.user.email
        assert response.data["photo"] is None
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

    def test_list_includes_every_membership_of_the_teacher(self) -> None:
        admin = AdminUserFactory()
        teacher = UserFactory(role=Role.TEACHER)
        aurora = InstitutionFactory(name="Escola Aurora")
        boa_vista = InstitutionFactory(name="Escola Boa Vista", is_active=False)
        MembershipFactory(user=teacher, institution=aurora)
        MembershipFactory(user=teacher, institution=boa_vista)
        auth_client = authenticated_client(admin)

        response = auth_client.get("/api/v1/teachers/")

        memberships = response.data["results"][0]["memberships"]
        assert sorted(
            (m["institution"]["name"], m["institution"]["is_active"]) for m in memberships
        ) == [("Escola Aurora", True), ("Escola Boa Vista", False)]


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

    def test_admin_renames_institution(self) -> None:
        institution = InstitutionFactory(name="Escola Velha")
        auth_client = authenticated_client(AdminUserFactory())

        response = auth_client.patch(
            f"/api/v1/institutions/{institution.id}/", {"name": "Escola Nova"}
        )

        assert response.status_code == 200
        assert response.data["name"] == "Escola Nova"
        assert response.data["is_active"] is True
        institution.refresh_from_db()
        assert institution.name == "Escola Nova"

    def test_deactivating_keeps_memberships_and_teacher_access(self) -> None:
        membership = MembershipFactory()
        institution = membership.institution
        auth_client = authenticated_client(AdminUserFactory())

        response = auth_client.patch(
            f"/api/v1/institutions/{institution.id}/", {"is_active": False}, format="json"
        )

        assert response.status_code == 200
        assert response.data["is_active"] is False
        membership.refresh_from_db()
        membership.user.refresh_from_db()
        assert membership.is_active is True
        assert membership.user.is_active is True

    def test_admin_reactivates_institution(self) -> None:
        institution = InstitutionFactory(is_active=False)
        auth_client = authenticated_client(AdminUserFactory())

        response = auth_client.patch(
            f"/api/v1/institutions/{institution.id}/", {"is_active": True}, format="json"
        )

        assert response.status_code == 200
        assert response.data["is_active"] is True

    def test_update_with_blank_name_returns_validation_contract(self) -> None:
        institution = InstitutionFactory()
        auth_client = authenticated_client(AdminUserFactory())

        response = auth_client.patch(
            f"/api/v1/institutions/{institution.id}/", {"name": ""}, format="json"
        )

        assert response.status_code == 400
        assert response.data["error"]["code"] == "VALIDATION"
        assert "name" in response.data["error"]["details"]

    def test_admin_deletes_institution_without_memberships(self) -> None:
        institution = InstitutionFactory()
        auth_client = authenticated_client(AdminUserFactory())

        response = auth_client.delete(f"/api/v1/institutions/{institution.id}/")

        assert response.status_code == 204
        assert not Institution.objects.filter(id=institution.id).exists()

    def test_delete_with_memberships_is_refused_and_keeps_everything(self) -> None:
        membership = MembershipFactory()
        institution = membership.institution
        auth_client = authenticated_client(AdminUserFactory())

        response = auth_client.delete(f"/api/v1/institutions/{institution.id}/")

        assert response.status_code == 400
        assert response.data["error"]["code"] == "VALIDATION"
        assert response.data["error"]["details"]["memberships"] == [
            "Instituição com professores vinculados não pode ser excluída. Desative-a."
        ]
        assert Institution.objects.filter(id=institution.id).exists()
        assert Membership.objects.filter(id=membership.id).exists()

    def test_teacher_cannot_update_or_delete(self) -> None:
        institution = InstitutionFactory()
        auth_client = authenticated_client(UserFactory(role=Role.TEACHER))

        patch = auth_client.patch(f"/api/v1/institutions/{institution.id}/", {"name": "X"})
        delete = auth_client.delete(f"/api/v1/institutions/{institution.id}/")

        assert patch.status_code == 403
        assert delete.status_code == 403
        assert Institution.objects.filter(id=institution.id, name=institution.name).exists()

    def test_unknown_institution_returns_404_on_update_and_delete(self) -> None:
        auth_client = authenticated_client(AdminUserFactory())
        url = "/api/v1/institutions/00000000-0000-0000-0000-000000000000/"

        assert auth_client.patch(url, {"name": "X"}).status_code == 404
        assert auth_client.delete(url).status_code == 404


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

    def test_inactive_institution_refuses_new_membership(self) -> None:
        institution = InstitutionFactory(is_active=False)
        auth_client = authenticated_client(AdminUserFactory())

        response = auth_client.post(
            f"/api/v1/institutions/{institution.id}/memberships/",
            {"email": "novo@escola.com", "name": "Novo"},
        )

        assert response.status_code == 400
        assert response.data["error"]["details"]["institution"] == [
            "Instituição desativada não aceita novos vínculos."
        ]
        assert not User.objects.filter(email="novo@escola.com").exists()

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


class TestAbsoluteFileUrl:
    def test_returns_none_without_a_file(self) -> None:
        assert absolute_file_url(request=None, file=None) is None

    def test_keeps_an_absolute_storage_url(self) -> None:
        class StoredFile:
            url = "https://cdn.example/photo.jpg"

        assert absolute_file_url(request=None, file=StoredFile()) == "https://cdn.example/photo.jpg"

    def test_returns_the_storage_url_when_there_is_no_request(self) -> None:
        class StoredFile:
            url = "media/accounts/photos/foto.jpg"

        assert (
            absolute_file_url(request=None, file=StoredFile()) == "media/accounts/photos/foto.jpg"
        )

    def test_prefixes_a_relative_storage_url_before_resolving_it(self) -> None:
        class Request:
            def build_absolute_uri(self, url: str) -> str:
                return f"http://testserver{url}"

        class StoredFile:
            url = "media/accounts/photos/foto.jpg"

        assert (
            absolute_file_url(request=Request(), file=StoredFile())
            == "http://testserver/media/accounts/photos/foto.jpg"
        )


class TestMePhoto:
    def test_get_returns_an_absolute_photo_url(self) -> None:
        user = UserFactory()
        user.photo.save("foto.jpg", SimpleUploadedFile("foto.jpg", JPEG), save=True)
        auth_client = authenticated_client(user)

        response = auth_client.get("/api/v1/auth/me/")

        assert response.status_code == 200
        assert response.data["photo"].startswith("http://testserver/media/")
        assert "/api/v1/" not in response.data["photo"]

    def test_patch_updates_name_and_photo(self) -> None:
        user = UserFactory(name="Antigo")
        auth_client = authenticated_client(user)
        photo = SimpleUploadedFile("foto.jpg", JPEG, content_type="image/jpeg")

        response = auth_client.patch(
            "/api/v1/auth/me/",
            {"name": "  Ana  ", "photo": photo},
            format="multipart",
        )

        assert response.status_code == 200
        assert response.data["name"] == "Ana"
        assert response.data["photo"].startswith("http://testserver/media/")
        user.refresh_from_db()
        assert user.name == "Ana"
        assert user.photo.name

    @pytest.mark.parametrize(
        ("filename", "content", "content_type"),
        [
            ("foto.png", PNG, "image/png"),
            ("foto.gif", GIF, "image/gif"),
            ("foto.webp", WEBP, "image/webp"),
            ("foto.jpg", JPEG, "application/octet-stream"),
        ],
    )
    def test_patch_accepts_supported_images(
        self, filename: str, content: bytes, content_type: str
    ) -> None:
        user = UserFactory()
        auth_client = authenticated_client(user)

        response = auth_client.patch(
            "/api/v1/auth/me/",
            {"photo": SimpleUploadedFile(filename, content, content_type=content_type)},
            format="multipart",
        )

        assert response.status_code == 200
        assert response.data["photo"].startswith("http://testserver/media/")

    def test_patch_without_photo_keeps_the_current_one(self) -> None:
        user = UserFactory(name="Antigo")
        user.photo.save("foto.jpg", SimpleUploadedFile("foto.jpg", JPEG), save=True)
        previous_name = user.photo.name
        auth_client = authenticated_client(user)

        response = auth_client.patch("/api/v1/auth/me/", {"name": "Novo"}, format="json")

        assert response.status_code == 200
        assert response.data["name"] == "Novo"
        user.refresh_from_db()
        assert user.photo.name == previous_name
        assert response.data["photo"].endswith(previous_name)

    def test_patch_null_photo_removes_it(self) -> None:
        user = UserFactory()
        user.photo.save("foto.jpg", SimpleUploadedFile("foto.jpg", JPEG), save=True)
        auth_client = authenticated_client(user)

        response = auth_client.patch("/api/v1/auth/me/", {"photo": None}, format="json")

        assert response.status_code == 200
        assert response.data["photo"] is None
        user.refresh_from_db()
        assert not user.photo

    def test_patch_empty_photo_removes_it(self) -> None:
        user = UserFactory()
        user.photo.save("foto.jpg", SimpleUploadedFile("foto.jpg", JPEG), save=True)
        auth_client = authenticated_client(user)

        response = auth_client.patch("/api/v1/auth/me/", {"photo": ""}, format="multipart")

        assert response.status_code == 200
        assert response.data["photo"] is None
        user.refresh_from_db()
        assert not user.photo

    def test_patch_rejects_a_file_that_is_not_an_image(self) -> None:
        user = UserFactory()
        auth_client = authenticated_client(user)
        upload = SimpleUploadedFile("notas.txt", b"texto", content_type="text/plain")

        response = auth_client.patch("/api/v1/auth/me/", {"photo": upload}, format="multipart")

        assert response.status_code == 400
        assert response.data["error"]["code"] == "VALIDATION"
        assert response.data["error"]["details"]["photo"] == [
            "Envie uma imagem JPEG, PNG, WEBP ou GIF."
        ]
        user.refresh_from_db()
        assert not user.photo

    def test_patch_ignores_read_only_account_fields(self) -> None:
        user = UserFactory(name="Ana", role=Role.TEACHER, is_active=True, is_staff=False)
        auth_client = authenticated_client(user)

        response = auth_client.patch(
            "/api/v1/auth/me/",
            {
                "name": "Ana Maria",
                "email": "outro@escola.com",
                "role": Role.ADMIN,
                "is_active": False,
                "is_staff": True,
            },
            format="json",
        )

        assert response.status_code == 200
        assert response.data["email"] == user.email
        assert response.data["role"] == Role.TEACHER
        assert response.data["is_active"] is True
        user.refresh_from_db()
        assert user.name == "Ana Maria"
        assert user.email != "outro@escola.com"
        assert user.role == Role.TEACHER
        assert user.is_active is True
        assert user.is_staff is False

    def test_patch_rejects_a_blank_name(self) -> None:
        user = UserFactory(name="Ana")
        auth_client = authenticated_client(user)

        response = auth_client.patch("/api/v1/auth/me/", {"name": "   "}, format="json")

        assert response.status_code == 400
        assert response.data["error"]["details"]["name"] == ["Informe o nome."]
        user.refresh_from_db()
        assert user.name == "Ana"

    def test_patch_requires_authentication(self, client: APIClient) -> None:
        response = client.patch("/api/v1/auth/me/", {"name": "Ana"}, format="json")

        assert response.status_code == 401
        assert response.data["error"]["code"] == "UNAUTHENTICATED"

    def test_patch_does_not_change_another_user(self) -> None:
        user = UserFactory(name="Ana")
        other = UserFactory(name="Bruno")
        auth_client = authenticated_client(user)

        response = auth_client.patch("/api/v1/auth/me/", {"name": "Ana Maria"}, format="json")

        assert response.status_code == 200
        other.refresh_from_db()
        assert other.name == "Bruno"


class TestPasswordChange:
    def test_changes_only_the_authenticated_user_password(self, client: APIClient) -> None:
        user = UserFactory(password=CURRENT_PASSWORD)
        other = UserFactory(password=CURRENT_PASSWORD)
        auth_client = authenticated_client(user)

        response = auth_client.post(
            "/api/v1/auth/password/",
            {
                "current_password": CURRENT_PASSWORD,
                "new_password": NEW_PASSWORD,
                "email": other.email,
            },
            format="json",
        )

        assert response.status_code == 204
        user.refresh_from_db()
        other.refresh_from_db()
        assert user.check_password(NEW_PASSWORD)
        assert other.check_password(CURRENT_PASSWORD)
        login = client.post("/api/v1/auth/token/", {"email": user.email, "password": NEW_PASSWORD})
        assert login.status_code == 200

    def test_wrong_current_password_is_a_validation_error_on_that_field(self) -> None:
        user = UserFactory(password=CURRENT_PASSWORD)
        auth_client = authenticated_client(user)

        response = auth_client.post(
            "/api/v1/auth/password/",
            {"current_password": "errada", "new_password": NEW_PASSWORD},
            format="json",
        )

        assert response.status_code == 400
        assert response.data["error"]["code"] == "VALIDATION"
        assert response.data["error"]["message"] == "Dados inválidos."
        assert response.data["error"]["details"] == {"current_password": ["Senha atual incorreta."]}
        user.refresh_from_db()
        assert user.check_password(CURRENT_PASSWORD)

    def test_new_password_outside_the_policy_names_the_field(self) -> None:
        user = UserFactory(password=CURRENT_PASSWORD)
        auth_client = authenticated_client(user)

        response = auth_client.post(
            "/api/v1/auth/password/",
            {"current_password": CURRENT_PASSWORD, "new_password": "curta"},
            format="json",
        )

        assert response.status_code == 400
        assert response.data["error"]["code"] == "VALIDATION"
        assert (
            "A senha deve ter no mínimo 8 caracteres."
            in response.data["error"]["details"]["new_password"]
        )
        user.refresh_from_db()
        assert user.check_password(CURRENT_PASSWORD)

    def test_missing_passwords_are_validation_errors(self) -> None:
        user = UserFactory()
        auth_client = authenticated_client(user)

        response = auth_client.post("/api/v1/auth/password/", {}, format="json")

        assert response.status_code == 400
        assert response.data["error"]["code"] == "VALIDATION"
        assert response.data["error"]["details"]["current_password"] == ["Informe a senha atual."]
        assert response.data["error"]["details"]["new_password"] == ["Informe a nova senha."]

    def test_requires_authentication(self, client: APIClient) -> None:
        response = client.post(
            "/api/v1/auth/password/",
            {"current_password": CURRENT_PASSWORD, "new_password": NEW_PASSWORD},
            format="json",
        )

        assert response.status_code == 401
        assert response.data["error"]["code"] == "UNAUTHENTICATED"
