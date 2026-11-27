from io import BytesIO

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from pypdf import PdfWriter

from wellbeing import services
from wellbeing.models import MediaKind

from .factories import WellbeingCategoryFactory, WellbeingMediaFactory, WellbeingModuleFactory

pytestmark = pytest.mark.django_db


def _pdf_bytes(*, pages: int) -> bytes:
    writer = PdfWriter()
    for _ in range(pages):
        writer.add_blank_page(width=200, height=200)
    buffer = BytesIO()
    writer.write(buffer)
    return buffer.getvalue()


class TestListModules:
    def test_non_admin_only_sees_published_modules(self) -> None:
        published = WellbeingModuleFactory(is_published=True)
        WellbeingModuleFactory(is_published=False)

        result = services.list_modules(is_admin=False)

        assert list(result) == [published]

    def test_admin_sees_every_module(self) -> None:
        published = WellbeingModuleFactory(is_published=True)
        draft = WellbeingModuleFactory(is_published=False)

        result = services.list_modules(is_admin=True)

        assert set(result) == {published, draft}


class TestListCategories:
    def test_lists_all_categories(self) -> None:
        category = WellbeingCategoryFactory()

        result = services.list_categories(is_admin=True)

        assert category in result

    def test_teacher_does_not_see_inactive_categories(self) -> None:
        active = WellbeingCategoryFactory()
        inactive = WellbeingCategoryFactory(is_active=False)

        result = list(services.list_categories(is_admin=False))

        assert active in result
        assert inactive not in result

    def test_admin_sees_inactive_categories(self) -> None:
        inactive = WellbeingCategoryFactory(is_active=False)

        assert inactive in services.list_categories(is_admin=True)


class TestListModulesByCategory:
    def test_filters_by_category(self) -> None:
        wanted = WellbeingModuleFactory(is_published=True)
        WellbeingModuleFactory(is_published=True)

        result = list(services.list_modules(is_admin=False, category_id=wanted.category_id))

        assert result == [wanted]


class TestCreateModule:
    def test_creates_module_with_category(self) -> None:
        category = WellbeingCategoryFactory()

        module = services.create_module(category=category, title="Meditação guiada")

        assert module.category == category
        assert module.title == "Meditação guiada"
        assert module.is_published is False


class TestUpdateModule:
    def test_updates_given_fields_only(self) -> None:
        module = WellbeingModuleFactory(title="Antigo", is_published=False)

        updated = services.update_module(module=module, title="Novo", is_published=True)

        updated.refresh_from_db()
        assert updated.title == "Novo"
        assert updated.is_published is True


class TestAddMedia:
    def test_creates_media_linked_to_module(self) -> None:
        module = WellbeingModuleFactory()
        file = SimpleUploadedFile("foto.jpg", b"conteudo-fake", content_type="image/jpeg")

        media = services.add_media(
            module=module, kind=MediaKind.IMAGE, file=file, caption="Legenda"
        )

        assert media.module == module
        assert media.caption == "Legenda"
        assert media.kind == MediaKind.IMAGE
        assert media.size_bytes == len(b"conteudo-fake")
        assert media.page_count is None

    def test_pdf_records_its_page_count(self) -> None:
        file = SimpleUploadedFile("guia.pdf", _pdf_bytes(pages=3), content_type="application/pdf")

        media = services.add_media(module=WellbeingModuleFactory(), kind=MediaKind.PDF, file=file)

        assert media.page_count == 3
        assert media.size_bytes == file.size
        media.file.open("rb")
        assert media.file.read() == _pdf_bytes(pages=3), "o arquivo é gravado inteiro"

    def test_unreadable_pdf_is_saved_without_page_count(self) -> None:
        file = SimpleUploadedFile("quebrado.pdf", b"nao-e-pdf", content_type="application/pdf")

        media = services.add_media(module=WellbeingModuleFactory(), kind=MediaKind.PDF, file=file)

        assert media.page_count is None
        assert media.size_bytes == len(b"nao-e-pdf")


class TestRemoveMedia:
    def test_deletes_media_belonging_to_module(self) -> None:
        module = WellbeingModuleFactory()
        media = WellbeingMediaFactory(module=module)

        services.remove_media(module=module, media_id=media.id)

        assert not module.media.filter(id=media.id).exists()

    def test_raises_when_media_belongs_to_another_module(self) -> None:
        module = WellbeingModuleFactory()
        other_module = WellbeingModuleFactory()
        media = WellbeingMediaFactory(module=other_module)

        with pytest.raises(services.MediaNotFoundError):
            services.remove_media(module=module, media_id=media.id)

    def test_raises_when_media_does_not_exist(self) -> None:
        module = WellbeingModuleFactory()

        with pytest.raises(services.MediaNotFoundError):
            services.remove_media(module=module, media_id="00000000-0000-0000-0000-000000000000")

    def test_raises_when_media_id_is_not_a_uuid(self) -> None:
        module = WellbeingModuleFactory()

        with pytest.raises(services.MediaNotFoundError):
            services.remove_media(module=module, media_id="nao-e-uuid")


class TestValidateMediaFile:
    @pytest.mark.parametrize(
        ("kind", "content_type"),
        [
            (MediaKind.IMAGE, "image/png"),
            (MediaKind.PDF, "application/pdf"),
            (MediaKind.VIDEO, "video/mp4"),
        ],
    )
    def test_accepts_file_matching_kind(self, kind: str, content_type: str) -> None:
        file = SimpleUploadedFile("arquivo", b"x", content_type=content_type)

        services.validate_media_file(kind=kind, file=file)

    @pytest.mark.parametrize(
        ("kind", "content_type"),
        [
            (MediaKind.IMAGE, "application/pdf"),
            (MediaKind.PDF, "image/png"),
            (MediaKind.VIDEO, "image/png"),
        ],
    )
    def test_rejects_file_not_matching_kind(self, kind: str, content_type: str) -> None:
        file = SimpleUploadedFile("arquivo", b"x", content_type=content_type)

        with pytest.raises(services.InvalidUploadError, match="não é do tipo informado"):
            services.validate_media_file(kind=kind, file=file)

    def test_rejects_file_above_limit(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.setitem(services.MEDIA_MAX_BYTES, MediaKind.IMAGE, 3)
        file = SimpleUploadedFile("foto.jpg", b"1234", content_type="image/jpeg")

        with pytest.raises(services.InvalidUploadError, match="no máximo"):
            services.validate_media_file(kind=MediaKind.IMAGE, file=file)

    def test_add_media_does_not_save_invalid_file(self) -> None:
        module = WellbeingModuleFactory()
        file = SimpleUploadedFile("nota.txt", b"x", content_type="text/plain")

        with pytest.raises(services.InvalidUploadError):
            services.add_media(module=module, kind=MediaKind.IMAGE, file=file)
        assert not module.media.exists()


def _cover(name: str = "capa.png", content: bytes = b"png") -> SimpleUploadedFile:
    return SimpleUploadedFile(name, content, content_type="image/png")


class TestSetCover:
    def test_saves_cover(self) -> None:
        module = WellbeingModuleFactory()

        services.set_cover(module=module, file=_cover())

        module.refresh_from_db()
        assert module.cover.name.startswith("wellbeing/covers/")

    def test_replacing_cover_deletes_previous_file(self) -> None:
        module = services.set_cover(module=WellbeingModuleFactory(), file=_cover("antiga.png"))
        previous_name = module.cover.name

        services.set_cover(module=module, file=_cover("nova.png"))

        assert module.cover.name != previous_name
        assert not module.cover.storage.exists(previous_name)

    def test_rejects_non_image(self) -> None:
        file = SimpleUploadedFile("capa.gif", b"gif", content_type="image/gif")

        with pytest.raises(services.InvalidUploadError, match="JPEG, PNG ou WebP"):
            services.set_cover(module=WellbeingModuleFactory(), file=file)

    def test_rejects_cover_above_limit(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.setattr(services, "COVER_MAX_BYTES", 2)

        with pytest.raises(services.InvalidUploadError, match="no máximo"):
            services.set_cover(module=WellbeingModuleFactory(), file=_cover(content=b"123"))


class TestRemoveCover:
    def test_removes_cover_and_file(self) -> None:
        module = services.set_cover(module=WellbeingModuleFactory(), file=_cover())
        name = module.cover.name

        services.remove_cover(module=module)

        module.refresh_from_db()
        assert not module.cover
        assert not module.cover.storage.exists(name)

    def test_module_without_cover_is_unchanged(self) -> None:
        module = WellbeingModuleFactory()

        services.remove_cover(module=module)

        assert not module.cover
