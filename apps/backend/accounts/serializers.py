from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from .models import Institution, Membership, User

_JPEG = b"\xff\xd8\xff"
_PNG = b"\x89PNG\r\n\x1a\n"
_GIF = (b"GIF87a", b"GIF89a")
_HEADER_LENGTH = 16


def absolute_file_url(request, file) -> str | None:
    """URL que o celular abre direto, a partir de `file.url` do storage.

    URL absoluta (storage externo) passa intacta. Caminho sem barra inicial
    vira raiz do host: resolvido contra `/api/v1/auth/me/`, cairia fora do arquivo.
    """
    if not file:
        return None
    url = file.url
    if url.startswith(("http://", "https://", "//")):
        return url
    if request is None:
        return url
    if not url.startswith("/"):
        url = f"/{url}"
    return request.build_absolute_uri(url)


def _is_supported_image(uploaded) -> bool:
    header = uploaded.read(_HEADER_LENGTH)
    uploaded.seek(0)
    if header.startswith(_JPEG) or header.startswith(_PNG) or header.startswith(_GIF):
        return True
    return len(header) >= 12 and header.startswith(b"RIFF") and header[8:12] == b"WEBP"


@extend_schema_field({"type": "string", "format": "binary", "nullable": True})
class ClearablePhotoField(serializers.FileField):
    """Arquivo da foto. Vazio ou `null` remove; ausente no PATCH não entra aqui."""

    def to_internal_value(self, data):
        uploaded = super().to_internal_value(data)
        if not _is_supported_image(uploaded):
            raise serializers.ValidationError("Envie uma imagem JPEG, PNG, WEBP ou GIF.")
        return uploaded


class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ["id", "email", "name", "role", "is_active", "created_at"]
        read_only_fields = fields


class TeacherCreateSerializer(serializers.Serializer):
    email = serializers.EmailField()
    name = serializers.CharField(max_length=150)


class TeacherUpdateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=150, required=False)
    is_active = serializers.BooleanField(required=False)


class InstitutionSerializer(serializers.ModelSerializer):
    class Meta:
        model = Institution
        fields = ["id", "name", "is_active", "created_at"]
        read_only_fields = fields


class InstitutionCreateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=200)


class InstitutionUpdateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=200, required=False)
    is_active = serializers.BooleanField(required=False)


class MembershipCreateSerializer(serializers.Serializer):
    email = serializers.EmailField()
    name = serializers.CharField(max_length=150)


class MembershipSerializer(serializers.ModelSerializer):
    user = UserSerializer(read_only=True)

    class Meta:
        model = Membership
        fields = ["id", "user", "institution", "is_active", "created_at"]
        read_only_fields = fields


class MembershipSummarySerializer(serializers.ModelSerializer):
    institution = InstitutionSerializer(read_only=True)

    class Meta:
        model = Membership
        fields = ["id", "institution", "is_active"]
        read_only_fields = fields


class TeacherSerializer(serializers.ModelSerializer):
    """Professor com os vínculos de instituição, para o painel administrativo."""

    memberships = MembershipSummarySerializer(many=True, read_only=True)

    class Meta:
        model = User
        fields = ["id", "email", "name", "role", "is_active", "created_at", "memberships"]
        read_only_fields = fields


class MeSerializer(serializers.ModelSerializer):
    memberships = MembershipSummarySerializer(many=True, read_only=True)
    photo = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ["id", "email", "name", "role", "is_active", "memberships", "photo"]
        read_only_fields = fields

    @extend_schema_field({"type": "string", "format": "uri", "nullable": True, "readOnly": True})
    def get_photo(self, user: User) -> str | None:
        return absolute_file_url(self.context.get("request"), user.photo)


class MeUpdateSerializer(serializers.Serializer):
    name = serializers.CharField(
        max_length=150,
        required=False,
        error_messages={
            "blank": "Informe o nome.",
            "null": "Informe o nome.",
            "max_length": "O nome deve ter no máximo 150 caracteres.",
        },
    )
    photo = ClearablePhotoField(required=False, allow_null=True)

    def validate_name(self, value: str) -> str:
        # O `CharField` já recusa vazio (com ou sem espaços) antes daqui.
        return value.strip()


class PasswordChangeSerializer(serializers.Serializer):
    current_password = serializers.CharField(
        trim_whitespace=False,
        write_only=True,
        error_messages={
            "required": "Informe a senha atual.",
            "blank": "Informe a senha atual.",
        },
    )
    new_password = serializers.CharField(
        trim_whitespace=False,
        write_only=True,
        error_messages={
            "required": "Informe a nova senha.",
            "blank": "Informe a nova senha.",
        },
    )


class PasswordResetRequestSerializer(serializers.Serializer):
    email = serializers.EmailField(
        error_messages={
            "required": "Informe o e-mail.",
            "blank": "Informe o e-mail.",
            "invalid": "Informe um e-mail válido.",
        },
    )


class PasswordResetConfirmSerializer(serializers.Serializer):
    uid = serializers.CharField(
        write_only=True,
        error_messages={"required": "Link incompleto.", "blank": "Link incompleto."},
    )
    token = serializers.CharField(
        write_only=True,
        error_messages={"required": "Link incompleto.", "blank": "Link incompleto."},
    )
    new_password = serializers.CharField(
        trim_whitespace=False,
        write_only=True,
        error_messages={
            "required": "Informe a nova senha.",
            "blank": "Informe a nova senha.",
        },
    )


class LogoutSerializer(serializers.Serializer):
    refresh = serializers.CharField()
