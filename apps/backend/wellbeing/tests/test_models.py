import pytest
from django.db import IntegrityError, transaction

from wellbeing.models import MediaKind

from .factories import WellbeingCategoryFactory, WellbeingMediaFactory, WellbeingModuleFactory

pytestmark = pytest.mark.django_db


def test_category_str_shows_name() -> None:
    category = WellbeingCategoryFactory(name="Saúde mental")

    assert str(category) == "Saúde mental"


def test_module_str_shows_title() -> None:
    module = WellbeingModuleFactory(title="Respiração consciente")

    assert str(module) == "Respiração consciente"


def test_media_str_shows_module_title_and_kind() -> None:
    media = WellbeingMediaFactory(kind=MediaKind.PDF, module=WellbeingModuleFactory(title="Guia"))

    assert str(media) == "Guia — PDF"


def test_category_name_is_unique() -> None:
    WellbeingCategoryFactory(name="Duplicada")

    with pytest.raises(IntegrityError):
        with transaction.atomic():
            WellbeingCategoryFactory(name="Duplicada")
