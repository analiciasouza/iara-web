import factory
from factory.django import DjangoModelFactory, FileField

from wellbeing.models import MediaKind, WellbeingCategory, WellbeingMedia, WellbeingModule


class WellbeingCategoryFactory(DjangoModelFactory):
    class Meta:
        model = WellbeingCategory

    name = factory.Sequence(lambda n: f"Categoria {n}")
    position = 0
    is_active = True


class WellbeingModuleFactory(DjangoModelFactory):
    class Meta:
        model = WellbeingModule

    category = factory.SubFactory(WellbeingCategoryFactory)
    title = factory.Sequence(lambda n: f"Módulo {n}")
    summary = ""
    body = ""
    link_url = ""
    link_title = ""
    is_published = False
    position = 0


class WellbeingMediaFactory(DjangoModelFactory):
    class Meta:
        model = WellbeingMedia

    module = factory.SubFactory(WellbeingModuleFactory)
    kind = MediaKind.IMAGE
    file = FileField(filename="media.jpg")
    caption = ""
    position = 0
