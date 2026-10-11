from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from .models import MediaKind, WellbeingCategory, WellbeingMedia, WellbeingModule


class WellbeingCategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = WellbeingCategory
        fields = ["id", "name", "position", "is_active", "created_at", "updated_at"]
        read_only_fields = fields


class WellbeingMediaSerializer(serializers.ModelSerializer):
    class Meta:
        model = WellbeingMedia
        fields = ["id", "kind", "file", "caption", "position", "created_at", "updated_at"]
        read_only_fields = fields


class WellbeingModuleSerializer(serializers.ModelSerializer):
    media = WellbeingMediaSerializer(many=True, read_only=True)

    class Meta:
        model = WellbeingModule
        fields = [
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
        ]
        read_only_fields = fields


class WellbeingModuleCreateSerializer(serializers.Serializer):
    category = serializers.PrimaryKeyRelatedField(queryset=WellbeingCategory.objects.all())
    title = serializers.CharField(max_length=200)
    summary = serializers.CharField(max_length=500, required=False, allow_blank=True, default="")
    body = serializers.CharField(required=False, allow_blank=True, default="")
    is_published = serializers.BooleanField(required=False, default=False)
    position = serializers.IntegerField(required=False, default=0, min_value=0)


class WellbeingModuleUpdateSerializer(serializers.Serializer):
    category = serializers.PrimaryKeyRelatedField(
        queryset=WellbeingCategory.objects.all(), required=False
    )
    title = serializers.CharField(max_length=200, required=False)
    summary = serializers.CharField(max_length=500, required=False, allow_blank=True)
    body = serializers.CharField(required=False, allow_blank=True)
    is_published = serializers.BooleanField(required=False)
    position = serializers.IntegerField(required=False, min_value=0)


@extend_schema_field(OpenApiTypes.BINARY)
class UploadedFileField(serializers.FileField):
    """Só para o schema: sem isto o `drf-spectacular` descreve o upload como URL (`uri`)."""


class WellbeingMediaCreateSerializer(serializers.Serializer):
    kind = serializers.ChoiceField(choices=MediaKind.choices)
    file = UploadedFileField()
    caption = serializers.CharField(max_length=300, required=False, allow_blank=True, default="")
    position = serializers.IntegerField(required=False, default=0, min_value=0)
