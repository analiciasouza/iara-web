import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APIClient

from accounts.tests.factories import AdminUserFactory, UserFactory
from wellbeing.models import MediaKind, WellbeingCategory

from .factories import WellbeingCategoryFactory, WellbeingMediaFactory, WellbeingModuleFactory

pytestmark = pytest.mark.django_db


def authenticated_client(user) -> APIClient:
    client = APIClient()
    client.force_authenticate(user=user)
    return client


class TestWellbeingAuthentication:
    def test_anonymous_gets_401_on_categories(self) -> None:
        response = APIClient().get("/api/v1/wellbeing/categories/")

        assert response.status_code == 401
        assert response.data["error"]["code"] == "UNAUTHENTICATED"

    def test_anonymous_gets_401_on_modules(self) -> None:
        response = APIClient().get("/api/v1/wellbeing/modules/")

        assert response.status_code == 401
        assert response.data["error"]["code"] == "UNAUTHENTICATED"


class TestWellbeingCategoryViewSet:
    def test_authenticated_teacher_lists_categories(self) -> None:
        category = WellbeingCategoryFactory()
        client = authenticated_client(UserFactory())

        response = client.get("/api/v1/wellbeing/categories/")

        assert response.status_code == 200
        names = [item["name"] for item in response.data["results"]]
        assert category.name in names

    def test_teacher_does_not_get_inactive_categories(self) -> None:
        inactive = WellbeingCategoryFactory(is_active=False)

        response = authenticated_client(UserFactory()).get("/api/v1/wellbeing/categories/")

        names = [item["name"] for item in response.data["results"]]
        assert inactive.name not in names

    def test_admin_gets_inactive_categories(self) -> None:
        inactive = WellbeingCategoryFactory(is_active=False)

        response = authenticated_client(AdminUserFactory()).get("/api/v1/wellbeing/categories/")

        names = [item["name"] for item in response.data["results"]]
        assert inactive.name in names


class TestWellbeingModuleCategoryFilter:
    def test_teacher_filters_published_modules_by_category(self) -> None:
        wanted = WellbeingModuleFactory(is_published=True)
        WellbeingModuleFactory(is_published=True)
        WellbeingModuleFactory(category=wanted.category, is_published=False)

        response = authenticated_client(UserFactory()).get(
            "/api/v1/wellbeing/modules/", {"category": str(wanted.category_id)}
        )

        assert [item["id"] for item in response.data["results"]] == [str(wanted.id)]

    def test_invalid_category_is_validation_error(self) -> None:
        response = authenticated_client(UserFactory()).get(
            "/api/v1/wellbeing/modules/", {"category": "nao-e-uuid"}
        )

        assert response.status_code == 400
        assert "category" in response.data["error"]["details"]


class TestWellbeingModuleViewSetPublicationFilter:
    def test_teacher_only_sees_published_modules(self) -> None:
        published = WellbeingModuleFactory(is_published=True)
        WellbeingModuleFactory(is_published=False)
        client = authenticated_client(UserFactory())

        response = client.get("/api/v1/wellbeing/modules/")

        ids = [item["id"] for item in response.data["results"]]
        assert str(published.id) in ids
        assert len(ids) == 1

    def test_admin_sees_every_module(self) -> None:
        WellbeingModuleFactory(is_published=True)
        WellbeingModuleFactory(is_published=False)
        client = authenticated_client(AdminUserFactory())

        response = client.get("/api/v1/wellbeing/modules/")

        assert response.data["count"] == 2

    def test_teacher_retrieving_unpublished_module_gets_404(self) -> None:
        module = WellbeingModuleFactory(is_published=False)
        client = authenticated_client(UserFactory())

        response = client.get(f"/api/v1/wellbeing/modules/{module.id}/")

        assert response.status_code == 404
        assert response.data["error"]["code"] == "NOT_FOUND"


class TestWellbeingModuleViewSetWritePermissions:
    def test_teacher_cannot_create_module(self) -> None:
        category = WellbeingCategoryFactory()
        client = authenticated_client(UserFactory())

        response = client.post(
            "/api/v1/wellbeing/modules/", {"category": str(category.id), "title": "Novo"}
        )

        assert response.status_code == 403
        assert response.data["error"]["code"] == "FORBIDDEN"

    def test_teacher_cannot_update_module(self) -> None:
        module = WellbeingModuleFactory()
        client = authenticated_client(UserFactory())

        response = client.patch(f"/api/v1/wellbeing/modules/{module.id}/", {"title": "Hack"})

        assert response.status_code == 403

    def test_teacher_cannot_delete_module(self) -> None:
        module = WellbeingModuleFactory()
        client = authenticated_client(UserFactory())

        response = client.delete(f"/api/v1/wellbeing/modules/{module.id}/")

        assert response.status_code == 403

    def test_admin_creates_module(self) -> None:
        category = WellbeingCategoryFactory()
        client = authenticated_client(AdminUserFactory())

        response = client.post(
            "/api/v1/wellbeing/modules/",
            {"category": str(category.id), "title": "Meditação"},
        )

        assert response.status_code == 201
        assert response.data["title"] == "Meditação"

    def test_admin_updates_module(self) -> None:
        module = WellbeingModuleFactory(title="Antigo")
        client = authenticated_client(AdminUserFactory())

        response = client.patch(f"/api/v1/wellbeing/modules/{module.id}/", {"title": "Atualizado"})

        assert response.status_code == 200
        assert response.data["title"] == "Atualizado"

    def test_admin_deletes_module(self) -> None:
        module = WellbeingModuleFactory()
        client = authenticated_client(AdminUserFactory())

        response = client.delete(f"/api/v1/wellbeing/modules/{module.id}/")

        assert response.status_code == 204


class TestWellbeingModuleMediaSubRoute:
    def test_teacher_cannot_upload_media(self) -> None:
        module = WellbeingModuleFactory()
        client = authenticated_client(UserFactory())
        file = SimpleUploadedFile("a.jpg", b"conteudo", content_type="image/jpeg")

        response = client.post(
            f"/api/v1/wellbeing/modules/{module.id}/media/",
            {"kind": MediaKind.IMAGE, "file": file},
            format="multipart",
        )

        assert response.status_code == 403

    def test_admin_uploads_media(self) -> None:
        module = WellbeingModuleFactory()
        client = authenticated_client(AdminUserFactory())
        file = SimpleUploadedFile("a.jpg", b"conteudo", content_type="image/jpeg")

        response = client.post(
            f"/api/v1/wellbeing/modules/{module.id}/media/",
            {"kind": MediaKind.IMAGE, "file": file, "caption": "Foto"},
            format="multipart",
        )

        assert response.status_code == 201
        assert response.data["caption"] == "Foto"
        assert module.media.count() == 1
        assert response.data["size_bytes"] == len(b"conteudo")
        assert response.data["page_count"] is None

    def test_admin_removes_media(self) -> None:
        module = WellbeingModuleFactory()
        media = WellbeingMediaFactory(module=module)
        client = authenticated_client(AdminUserFactory())

        response = client.delete(f"/api/v1/wellbeing/modules/{module.id}/media/{media.id}/")

        assert response.status_code == 204
        assert not module.media.filter(id=media.id).exists()

    def test_removing_media_from_another_module_returns_404(self) -> None:
        module = WellbeingModuleFactory()
        other_module = WellbeingModuleFactory()
        media = WellbeingMediaFactory(module=other_module)
        client = authenticated_client(AdminUserFactory())

        response = client.delete(f"/api/v1/wellbeing/modules/{module.id}/media/{media.id}/")

        assert response.status_code == 404

    def test_removing_media_with_non_uuid_id_returns_404(self) -> None:
        module = WellbeingModuleFactory()
        client = authenticated_client(AdminUserFactory())

        response = client.delete(f"/api/v1/wellbeing/modules/{module.id}/media/nao-e-uuid/")

        assert response.status_code == 404
        assert response.data["error"]["code"] == "NOT_FOUND"


class TestWellbeingCategoryAdmin:
    URL = "/api/v1/wellbeing/categories/"

    def test_admin_creates_category(self) -> None:
        response = authenticated_client(AdminUserFactory()).post(
            self.URL, {"name": "Sono", "position": 2}, format="json"
        )

        assert response.status_code == 201
        assert response.data["name"] == "Sono"
        assert response.data["position"] == 2
        assert response.data["is_active"] is True

    def test_duplicate_name_ignores_case(self) -> None:
        WellbeingCategoryFactory(name="Sono")

        response = authenticated_client(AdminUserFactory()).post(
            self.URL, {"name": "sono"}, format="json"
        )

        assert response.status_code == 400
        assert response.data["error"]["code"] == "VALIDATION"
        assert response.data["error"]["details"]["name"] == [
            "Já existe uma categoria com este nome."
        ]

    def test_name_is_required(self) -> None:
        response = authenticated_client(AdminUserFactory()).post(self.URL, {}, format="json")

        assert response.status_code == 400
        assert "name" in response.data["error"]["details"]

    def test_teacher_cannot_create_category(self) -> None:
        response = authenticated_client(UserFactory()).post(
            self.URL, {"name": "Sono"}, format="json"
        )

        assert response.status_code == 403

    def test_admin_deletes_category_without_modules(self) -> None:
        category = WellbeingCategoryFactory()

        response = authenticated_client(AdminUserFactory()).delete(f"{self.URL}{category.id}/")

        assert response.status_code == 204
        assert not WellbeingCategory.objects.filter(id=category.id).exists()

    def test_category_with_modules_is_not_deleted(self) -> None:
        module = WellbeingModuleFactory()

        response = authenticated_client(AdminUserFactory()).delete(
            f"{self.URL}{module.category_id}/"
        )

        assert response.status_code == 400
        assert "modules" in response.data["error"]["details"]
        assert WellbeingCategory.objects.filter(id=module.category_id).exists()

    def test_teacher_cannot_delete_category(self) -> None:
        category = WellbeingCategoryFactory()

        response = authenticated_client(UserFactory()).delete(f"{self.URL}{category.id}/")

        assert response.status_code == 403
        assert WellbeingCategory.objects.filter(id=category.id).exists()

    def test_admin_renames_category(self) -> None:
        category = WellbeingCategoryFactory(name="Sono")

        response = authenticated_client(AdminUserFactory()).patch(
            f"{self.URL}{category.id}/", {"name": "Sono e descanso"}, format="json"
        )

        assert response.status_code == 200
        assert response.data["name"] == "Sono e descanso"
        category.refresh_from_db()
        assert category.name == "Sono e descanso"
        assert category.is_active is True

    def test_admin_deactivates_and_reactivates_category(self) -> None:
        category = WellbeingCategoryFactory()
        client = authenticated_client(AdminUserFactory())

        client.patch(f"{self.URL}{category.id}/", {"is_active": False}, format="json")
        category.refresh_from_db()
        assert category.is_active is False

        response = client.patch(f"{self.URL}{category.id}/", {"is_active": True}, format="json")
        assert response.status_code == 200
        category.refresh_from_db()
        assert category.is_active is True

    def test_deactivated_category_disappears_for_teacher(self) -> None:
        category = WellbeingCategoryFactory()
        authenticated_client(AdminUserFactory()).patch(
            f"{self.URL}{category.id}/", {"is_active": False}, format="json"
        )

        response = authenticated_client(UserFactory()).get(self.URL)

        assert str(category.id) not in [item["id"] for item in response.data["results"]]

    def test_keeping_own_name_with_other_case_is_allowed(self) -> None:
        category = WellbeingCategoryFactory(name="Sono")

        response = authenticated_client(AdminUserFactory()).patch(
            f"{self.URL}{category.id}/", {"name": "SONO"}, format="json"
        )

        assert response.status_code == 200
        assert response.data["name"] == "SONO"

    def test_rename_to_another_category_name_is_validation_error(self) -> None:
        WellbeingCategoryFactory(name="Respiração")
        category = WellbeingCategoryFactory(name="Sono")

        response = authenticated_client(AdminUserFactory()).patch(
            f"{self.URL}{category.id}/", {"name": "respiração"}, format="json"
        )

        assert response.status_code == 400
        assert response.data["error"]["details"]["name"] == [
            "Já existe uma categoria com este nome."
        ]

    def test_teacher_cannot_update_category(self) -> None:
        category = WellbeingCategoryFactory()

        response = authenticated_client(UserFactory()).patch(
            f"{self.URL}{category.id}/", {"is_active": False}, format="json"
        )

        assert response.status_code == 403
        category.refresh_from_db()
        assert category.is_active is True

    def test_teacher_does_not_get_modules_of_inactive_category(self) -> None:
        hidden = WellbeingModuleFactory(is_published=True, category__is_active=False)
        visible = WellbeingModuleFactory(is_published=True)

        response = authenticated_client(UserFactory()).get("/api/v1/wellbeing/modules/")

        ids = [item["id"] for item in response.data["results"]]
        assert str(visible.id) in ids
        assert str(hidden.id) not in ids

    def test_admin_still_gets_modules_of_inactive_category(self) -> None:
        module = WellbeingModuleFactory(category__is_active=False)

        response = authenticated_client(AdminUserFactory()).get("/api/v1/wellbeing/modules/")

        assert str(module.id) in [item["id"] for item in response.data["results"]]


class TestWellbeingModuleMediaValidation:
    def test_media_not_matching_kind_is_validation_error_on_file(self) -> None:
        module = WellbeingModuleFactory()
        client = authenticated_client(AdminUserFactory())
        file = SimpleUploadedFile("guia.pdf", b"pdf", content_type="application/pdf")

        response = client.post(
            f"/api/v1/wellbeing/modules/{module.id}/media/",
            {"kind": MediaKind.IMAGE, "file": file},
            format="multipart",
        )

        assert response.status_code == 400
        assert response.data["error"]["code"] == "VALIDATION"
        assert "file" in response.data["error"]["details"]
        assert not module.media.exists()


class TestWellbeingModuleCoverSubRoute:
    def _url(self, module) -> str:
        return f"/api/v1/wellbeing/modules/{module.id}/cover/"

    def _image(self) -> SimpleUploadedFile:
        return SimpleUploadedFile("capa.jpg", b"jpg", content_type="image/jpeg")

    def test_module_without_cover_returns_null(self) -> None:
        module = WellbeingModuleFactory()

        response = authenticated_client(AdminUserFactory()).get(
            f"/api/v1/wellbeing/modules/{module.id}/"
        )

        assert response.data["cover"] is None

    def test_admin_sets_cover(self) -> None:
        module = WellbeingModuleFactory()

        response = authenticated_client(AdminUserFactory()).post(
            self._url(module), {"cover": self._image()}, format="multipart"
        )

        assert response.status_code == 200
        assert "/wellbeing/covers/" in response.data["cover"]
        assert response.data["id"] == str(module.id)

    def test_invalid_cover_is_validation_error_on_cover(self) -> None:
        module = WellbeingModuleFactory()
        file = SimpleUploadedFile("capa.pdf", b"pdf", content_type="application/pdf")

        response = authenticated_client(AdminUserFactory()).post(
            self._url(module), {"cover": file}, format="multipart"
        )

        assert response.status_code == 400
        assert "cover" in response.data["error"]["details"]

    def test_missing_cover_is_validation_error(self) -> None:
        module = WellbeingModuleFactory()

        response = authenticated_client(AdminUserFactory()).post(
            self._url(module), {}, format="multipart"
        )

        assert response.status_code == 400
        assert "cover" in response.data["error"]["details"]

    def test_admin_removes_cover(self) -> None:
        module = WellbeingModuleFactory()
        client = authenticated_client(AdminUserFactory())
        client.post(self._url(module), {"cover": self._image()}, format="multipart")

        response = client.delete(self._url(module))

        assert response.status_code == 200
        assert response.data["cover"] is None

    def test_teacher_cannot_set_cover(self) -> None:
        module = WellbeingModuleFactory(is_published=True)

        response = authenticated_client(UserFactory()).post(
            self._url(module), {"cover": self._image()}, format="multipart"
        )

        assert response.status_code == 403

    def test_teacher_sees_cover_of_published_module(self) -> None:
        module = WellbeingModuleFactory(is_published=True)
        authenticated_client(AdminUserFactory()).post(
            self._url(module), {"cover": self._image()}, format="multipart"
        )

        response = authenticated_client(UserFactory()).get("/api/v1/wellbeing/modules/")

        assert "/wellbeing/covers/" in response.data["results"][0]["cover"]
