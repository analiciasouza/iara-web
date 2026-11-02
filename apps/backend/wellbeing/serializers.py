from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers
from rest_framework.validators import UniqueValidator

from .models import MediaKind, WellbeingCategory, WellbeingMedia, WellbeingModule

BODY_HELP_TEXT = "Markdown."
LINK_URL_HELP_TEXT = "Link público opcional (https). Vazio quando o módulo não tem link."
LINK_TITLE_HELP_TEXT = "Obrigatório quando houver `link_url`; vazio quando não houver."


class WellbeingCategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = WellbeingCategory
        fields = ["id", "name", "position", "is_active", "created_at", "updated_at"]
        read_only_fields = fields


def _category_name_field(**kwargs) -> serializers.CharField:
    # `iexact`: "Sono" e "sono" seriam a mesma categoria para o professor. Com
    # `instance` (edição), o `UniqueValidator` já ignora a própria categoria.
    return serializers.CharField(
        max_length=100,
        validators=[
            UniqueValidator(
                queryset=WellbeingCategory.objects.all(),
                lookup="iexact",
                message="Já existe uma categoria com este nome.",
            )
        ],
        **kwargs,
    )


class WellbeingCategoryCreateSerializer(serializers.ModelSerializer):
    name = _category_name_field()

    class Meta:
        model = WellbeingCategory
        fields = ["name", "position"]


class WellbeingCategoryUpdateSerializer(serializers.ModelSerializer):
    name = _category_name_field(required=False)

    class Meta:
        model = WellbeingCategory
        fields = ["name", "is_active"]


class WellbeingMediaSerializer(serializers.ModelSerializer):
    class Meta:
        model = WellbeingMedia
        fields = [
            "id",
            "kind",
            "file",
            "caption",
            "position",
            "size_bytes",
            "page_count",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields


class WellbeingModuleSerializer(serializers.ModelSerializer):
    media = WellbeingMediaSerializer(many=True, read_only=True)
    # `allow_null` deixa o `null` de "sem capa" explícito no schema do app.
    cover = serializers.FileField(
        read_only=True, allow_null=True, help_text="URL da imagem de capa; `null` sem capa."
    )

    class Meta:
        model = WellbeingModule
        fields = [
            "id",
            "category",
            "title",
            "summary",
            "body",
            "link_url",
            "link_title",
            "cover",
            "is_published",
            "position",
            "media",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields
        extra_kwargs = {
            "body": {"help_text": BODY_HELP_TEXT},
            "link_url": {"help_text": LINK_URL_HELP_TEXT},
            "link_title": {"help_text": LINK_TITLE_HELP_TEXT},
        }


class WellbeingModuleListQuerySerializer(serializers.Serializer):
    """`?category=<id>` opcional. Id que não existe só devolve a lista vazia."""

    category = serializers.UUIDField(required=False)


class WellbeingModuleCreateSerializer(serializers.Serializer):
    category = serializers.PrimaryKeyRelatedField(queryset=WellbeingCategory.objects.all())
    title = serializers.CharField(max_length=200)
    # Sem `default` nos campos opcionais: o `openapi-typescript` os trataria como
    # obrigatórios no tipo gerado. O padrão fica em `services.create_module`.
    summary = serializers.CharField(max_length=500, required=False, allow_blank=True)
    body = serializers.CharField(required=False, allow_blank=True, help_text=BODY_HELP_TEXT)
    link_url = serializers.URLField(
        max_length=500, required=False, allow_blank=True, help_text=LINK_URL_HELP_TEXT
    )
    link_title = serializers.CharField(
        max_length=200, required=False, allow_blank=True, help_text=LINK_TITLE_HELP_TEXT
    )
    is_published = serializers.BooleanField(required=False)
    position = serializers.IntegerField(required=False, min_value=0)


class WellbeingModuleUpdateSerializer(serializers.Serializer):
    category = serializers.PrimaryKeyRelatedField(
        queryset=WellbeingCategory.objects.all(), required=False
    )
    title = serializers.CharField(max_length=200, required=False)
    summary = serializers.CharField(max_length=500, required=False, allow_blank=True)
    body = serializers.CharField(required=False, allow_blank=True, help_text=BODY_HELP_TEXT)
    link_url = serializers.URLField(
        max_length=500, required=False, allow_blank=True, help_text=LINK_URL_HELP_TEXT
    )
    link_title = serializers.CharField(
        max_length=200, required=False, allow_blank=True, help_text=LINK_TITLE_HELP_TEXT
    )
    is_published = serializers.BooleanField(required=False)
    position = serializers.IntegerField(required=False, min_value=0)


@extend_schema_field(OpenApiTypes.BINARY)
class UploadedFileField(serializers.FileField):
    """Só para o schema: sem isto o `drf-spectacular` descreve o upload como URL (`uri`)."""


class WellbeingMediaCreateSerializer(serializers.Serializer):
    kind = serializers.ChoiceField(choices=MediaKind.choices)
    file = UploadedFileField()
    # Sem `default`, como em `WellbeingModuleCreateSerializer`: o padrão fica no service.
    caption = serializers.CharField(max_length=300, required=False, allow_blank=True)
    position = serializers.IntegerField(required=False, min_value=0)


class WellbeingModuleCoverSerializer(serializers.Serializer):
    cover = UploadedFileField(help_text="Imagem JPEG, PNG ou WebP de até 5 MB.")
