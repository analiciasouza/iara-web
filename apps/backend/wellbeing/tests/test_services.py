import pytest
from django.core.files.uploadedfile import SimpleUploadedFile

from wellbeing import services
from wellbeing.models import MediaKind

from .factories import WellbeingCategoryFactory, WellbeingMediaFactory, WellbeingModuleFactory

pytestmark = pytest.mark.django_db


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

        result = services.list_categories()

        assert category in result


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
