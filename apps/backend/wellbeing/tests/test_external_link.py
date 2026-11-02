"""Link público opcional do módulo: regra em `services`, contrato de erro nas rotas."""

import pytest
from rest_framework.test import APIClient

from accounts.tests.factories import AdminUserFactory, UserFactory
from wellbeing import services
from wellbeing.services import InvalidExternalLinkError

from .factories import WellbeingCategoryFactory, WellbeingModuleFactory

pytestmark = pytest.mark.django_db

YOUTUBE_URL = "https://www.youtube.com/watch?v=dQw4w9WgXcQ"
LINK_FIELDS = {"link_url", "link_title"}
# Campo aditivo posterior ao link (capa do módulo).
COVER_FIELDS = {"cover"}
# Campos da leitura do módulo antes do link — nenhum deles pode sumir ou mudar.
LEGACY_MODULE_FIELDS = {
    "id",
    "category",
    "title",
    "summary",
    "body",
    "is_published",
    "position",
    "media",
    "created_at",
    "updated_at",
}


def authenticated_client(user) -> APIClient:
    client = APIClient()
    client.force_authenticate(user=user)
    return client


def link_error(**kwargs) -> InvalidExternalLinkError:
    with pytest.raises(InvalidExternalLinkError) as exc_info:
        services.validate_external_link(**kwargs)
    return exc_info.value


class TestValidateExternalLink:
    @pytest.mark.parametrize(
        "url",
        [
            YOUTUBE_URL,
            "https://youtu.be/dQw4w9WgXcQ",
            "https://exemplo.com.br/artigo?x=1#trecho",
            "https://8.8.8.8/",
            "https://[2001:4860:4860::8888]/",
        ],
    )
    def test_accepts_public_https_url_with_title(self, url: str) -> None:
        services.validate_external_link(link_url=url, link_title="Vídeo")

    def test_accepts_both_empty(self) -> None:
        services.validate_external_link(link_url="", link_title="")

    @pytest.mark.parametrize("url", ["http://www.youtube.com/watch?v=x", "ftp://exemplo.com/a"])
    def test_rejects_non_https(self, url: str) -> None:
        error = link_error(link_url=url, link_title="Vídeo")

        assert error.field == "link_url"
        assert str(error) == "O link deve começar com https://."

    @pytest.mark.parametrize(
        "url",
        [
            "https://localhost/",
            "https://LOCALHOST.:8000/",
            "https://app.localhost/",
            "https://impressora.local/",
            "https://api.internal/",
            "https://127.0.0.1/",
            "https://10.0.0.5/",
            "https://172.16.0.1/",
            "https://192.168.1.10/",
            "https://169.254.169.254/latest/meta-data",
            "https://0.0.0.0/",
            "https://240.0.0.1/",
            "https://224.0.0.1/",
            "https://[::1]/",
            "https://[fe80::1]/",
            "https://[fd00::1]/",
            "https://[::ffff:10.0.0.1]/",
            "https:///sem-host",
        ],
    )
    def test_rejects_non_public_host(self, url: str) -> None:
        error = link_error(link_url=url, link_title="Vídeo")

        assert error.field == "link_url"
        assert str(error) == "O link deve apontar para um endereço público."

    def test_requires_title_with_url(self) -> None:
        error = link_error(link_url=YOUTUBE_URL, link_title="")

        assert error.field == "link_title"
        assert str(error) == "Informe o título do link."

    def test_rejects_title_without_url(self) -> None:
        error = link_error(link_url="", link_title="Vídeo")

        assert error.field == "link_title"
        assert str(error) == "O título só pode ser preenchido junto com o link."


class TestModuleServicesWithLink:
    def test_create_module_saves_link(self) -> None:
        module = services.create_module(
            category=WellbeingCategoryFactory(),
            title="Respiração",
            link_url=YOUTUBE_URL,
            link_title="Vídeo guiado",
        )

        module.refresh_from_db()
        assert module.link_url == YOUTUBE_URL
        assert module.link_title == "Vídeo guiado"

    def test_create_module_without_link_keeps_both_empty(self) -> None:
        module = services.create_module(category=WellbeingCategoryFactory(), title="Sem link")

        assert (module.link_url, module.link_title) == ("", "")

    def test_create_module_rejects_invalid_link_without_saving(self) -> None:
        with pytest.raises(InvalidExternalLinkError):
            services.create_module(
                category=WellbeingCategoryFactory(), title="X", link_url="http://exemplo.com"
            )

        assert not services.list_modules(is_admin=True).exists()

    def test_partial_update_checks_against_stored_link(self) -> None:
        module = WellbeingModuleFactory(link_url=YOUTUBE_URL, link_title="Vídeo")

        with pytest.raises(InvalidExternalLinkError) as exc_info:
            services.update_module(module=module, link_title="")

        assert exc_info.value.field == "link_title"
        module.refresh_from_db()
        assert module.link_title == "Vídeo"

    def test_update_changing_only_url_keeps_stored_title(self) -> None:
        module = WellbeingModuleFactory(link_url=YOUTUBE_URL, link_title="Vídeo")

        services.update_module(module=module, link_url="https://youtu.be/abc")

        module.refresh_from_db()
        assert (module.link_url, module.link_title) == ("https://youtu.be/abc", "Vídeo")


class TestModuleLinkThroughApi:
    def test_admin_creates_module_with_youtube_link(self) -> None:
        response = authenticated_client(AdminUserFactory()).post(
            "/api/v1/wellbeing/modules/",
            {
                "category": str(WellbeingCategoryFactory().id),
                "title": "Respiração",
                "link_url": YOUTUBE_URL,
                "link_title": "Vídeo guiado",
            },
            format="json",
        )

        assert response.status_code == 201
        assert response.data["link_url"] == YOUTUBE_URL
        assert response.data["link_title"] == "Vídeo guiado"

    @pytest.mark.parametrize(
        ("payload", "field", "message"),
        [
            (
                {"link_url": "http://www.youtube.com/watch?v=x", "link_title": "V"},
                "link_url",
                "O link deve começar com https://.",
            ),
            (
                {"link_url": "https://localhost/video", "link_title": "V"},
                "link_url",
                "O link deve apontar para um endereço público.",
            ),
            (
                {"link_url": "https://192.168.0.10/video", "link_title": "V"},
                "link_url",
                "O link deve apontar para um endereço público.",
            ),
            ({"link_url": YOUTUBE_URL}, "link_title", "Informe o título do link."),
            (
                {"link_title": "Vídeo"},
                "link_title",
                "O título só pode ser preenchido junto com o link.",
            ),
        ],
    )
    def test_create_with_invalid_link_returns_validation_on_the_field(
        self, payload: dict, field: str, message: str
    ) -> None:
        response = authenticated_client(AdminUserFactory()).post(
            "/api/v1/wellbeing/modules/",
            {"category": str(WellbeingCategoryFactory().id), "title": "X", **payload},
            format="json",
        )

        assert response.status_code == 400
        assert response.data["error"]["code"] == "VALIDATION"
        assert response.data["error"]["details"] == {field: [message]}

    def test_malformed_url_is_rejected_by_the_serializer(self) -> None:
        response = authenticated_client(AdminUserFactory()).post(
            "/api/v1/wellbeing/modules/",
            {
                "category": str(WellbeingCategoryFactory().id),
                "title": "X",
                "link_url": "nao é url",
                "link_title": "V",
            },
            format="json",
        )

        assert response.status_code == 400
        assert set(response.data["error"]["details"]) == {"link_url"}

    def test_admin_adds_link_with_patch(self) -> None:
        module = WellbeingModuleFactory()

        response = authenticated_client(AdminUserFactory()).patch(
            f"/api/v1/wellbeing/modules/{module.id}/",
            {"link_url": YOUTUBE_URL, "link_title": "Vídeo"},
            format="json",
        )

        assert response.status_code == 200
        assert response.data["link_url"] == YOUTUBE_URL

    def test_admin_removes_link_sending_both_empty(self) -> None:
        module = WellbeingModuleFactory(link_url=YOUTUBE_URL, link_title="Vídeo")

        response = authenticated_client(AdminUserFactory()).patch(
            f"/api/v1/wellbeing/modules/{module.id}/",
            {"link_url": "", "link_title": ""},
            format="json",
        )

        assert response.status_code == 200
        assert (response.data["link_url"], response.data["link_title"]) == ("", "")
        module.refresh_from_db()
        assert (module.link_url, module.link_title) == ("", "")

    def test_patch_clearing_only_the_title_is_validation_error(self) -> None:
        module = WellbeingModuleFactory(link_url=YOUTUBE_URL, link_title="Vídeo")

        response = authenticated_client(AdminUserFactory()).patch(
            f"/api/v1/wellbeing/modules/{module.id}/", {"link_title": ""}, format="json"
        )

        assert response.status_code == 400
        assert response.data["error"]["details"] == {"link_title": ["Informe o título do link."]}

    def test_teacher_reads_link_in_list_and_detail(self) -> None:
        module = WellbeingModuleFactory(is_published=True, link_url=YOUTUBE_URL, link_title="Vídeo")
        client = authenticated_client(UserFactory())

        listed = client.get("/api/v1/wellbeing/modules/").data["results"][0]
        detail = client.get(f"/api/v1/wellbeing/modules/{module.id}/").data

        for item in (listed, detail):
            assert item["link_url"] == YOUTUBE_URL
            assert item["link_title"] == "Vídeo"

    def test_module_without_link_reads_empty_strings_and_keeps_old_fields(self) -> None:
        module = WellbeingModuleFactory(is_published=True)

        data = (
            authenticated_client(UserFactory()).get(f"/api/v1/wellbeing/modules/{module.id}/").data
        )

        assert set(data) == LEGACY_MODULE_FIELDS | LINK_FIELDS | COVER_FIELDS
        assert (data["link_url"], data["link_title"]) == ("", "")

    def test_create_without_link_fields_still_works(self) -> None:
        response = authenticated_client(AdminUserFactory()).post(
            "/api/v1/wellbeing/modules/",
            {"category": str(WellbeingCategoryFactory().id), "title": "Antigo"},
        )

        assert response.status_code == 201
        assert set(response.data) == LEGACY_MODULE_FIELDS | LINK_FIELDS | COVER_FIELDS
        assert (response.data["link_url"], response.data["link_title"]) == ("", "")


@pytest.mark.django_db
class TestModuleLinkInDjangoAdmin:
    def _form(self, **link):
        from wellbeing.admin import WellbeingModuleAdminForm

        data = {
            "category": WellbeingCategoryFactory().pk,
            "title": "Respiração",
            "position": 0,
            "link_url": "",
            "link_title": "",
            **link,
        }
        return WellbeingModuleAdminForm(data=data)

    def test_accepts_public_https_link_with_title(self) -> None:
        form = self._form(link_url="https://www.youtube.com/watch?v=abc", link_title="Vídeo")
        assert form.is_valid(), form.errors

    def test_rejects_http_on_the_url_field(self) -> None:
        form = self._form(link_url="http://example.com", link_title="Site")
        assert not form.is_valid()
        assert form.errors["link_url"] == ["O link deve começar com https://."]

    def test_rejects_title_without_url(self) -> None:
        form = self._form(link_title="Sem link")
        assert not form.is_valid()
        assert form.errors["link_title"] == ["O título só pode ser preenchido junto com o link."]
