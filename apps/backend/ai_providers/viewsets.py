from collections.abc import Iterator
from contextlib import contextmanager

from drf_spectacular.utils import extend_schema
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import APIException, ValidationError
from rest_framework.response import Response

from accounts.permissions import IsAdmin

from . import services
from .crypto import EncryptionKeyError
from .models import AIProvider
from .serializers import (
    AIProviderCreateSerializer,
    AIProviderSerializer,
    AIProviderUpdateSerializer,
    ConnectionCheckSerializer,
    ProviderModelsSerializer,
)


class ProviderRejected(APIException):
    """Chave, modelo ou URL recusados: o administrador corrige o cadastro."""

    status_code = status.HTTP_400_BAD_REQUEST
    default_code = "provider_rejected"


class ProviderUnavailable(APIException):
    """Fora do ar ou lento: o contrato não tem código próprio, sai como `INTERNAL_ERROR`."""

    status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    default_code = "provider_unavailable"


class EncryptionKeyUnavailable(APIException):
    """`AI_ENCRYPTION_KEY` ausente ou trocada: configuração do servidor, não do pedido."""

    status_code = status.HTTP_500_INTERNAL_SERVER_ERROR
    default_code = "encryption_key"


@contextmanager
def _domain_errors() -> Iterator[None]:
    """Exceções do domínio viram o contrato de erro (`core/exception_handler.py`)."""
    try:
        yield
    except services.ActiveProviderDeletionError as exc:
        raise ValidationError({"is_active": [str(exc)]}) from exc
    except services.ProviderRequestError as exc:
        raise ProviderRejected(str(exc)) from exc
    except services.ProviderUnavailableError as exc:
        raise ProviderUnavailable(str(exc)) from exc
    except EncryptionKeyError as exc:
        raise EncryptionKeyUnavailable(str(exc)) from exc


class AIProviderViewSet(
    mixins.ListModelMixin,
    mixins.CreateModelMixin,
    mixins.RetrieveModelMixin,
    mixins.UpdateModelMixin,
    mixins.DestroyModelMixin,
    viewsets.GenericViewSet,
):
    """`/ai/providers/` — modelos de IA cadastrados pelo administrador (§4.8). Só admin."""

    permission_classes = [IsAdmin]
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    queryset = AIProvider.objects.all()

    def get_serializer_class(self):
        if self.action == "create":
            return AIProviderCreateSerializer
        if self.action == "partial_update":
            return AIProviderUpdateSerializer
        return AIProviderSerializer

    @extend_schema(request=AIProviderCreateSerializer, responses={201: AIProviderSerializer})
    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        with _domain_errors():
            provider = services.create_provider(**serializer.validated_data)
        return Response(AIProviderSerializer(provider).data, status=status.HTTP_201_CREATED)

    @extend_schema(request=AIProviderUpdateSerializer, responses={200: AIProviderSerializer})
    def partial_update(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        with _domain_errors():
            provider = services.update_provider(
                provider=self.get_object(), **serializer.validated_data
            )
        return Response(AIProviderSerializer(provider).data)

    @extend_schema(responses={204: None})
    def destroy(self, request, *args, **kwargs):
        with _domain_errors():
            services.delete_provider(provider=self.get_object())
        return Response(status=status.HTTP_204_NO_CONTENT)

    @extend_schema(request=None, responses={200: AIProviderSerializer})
    @action(detail=True, methods=["post"])
    def activate(self, request, pk=None):
        provider = services.activate_provider(provider=self.get_object())
        return Response(AIProviderSerializer(provider).data)

    @extend_schema(request=None, responses={200: ConnectionCheckSerializer})
    @action(detail=True, methods=["post"], url_path="test")
    def test_connection(self, request, pk=None):
        with _domain_errors():
            result = services.check_provider_connection(provider=self.get_object())
        return Response(ConnectionCheckSerializer(result).data)

    @extend_schema(responses={200: ProviderModelsSerializer})
    @action(detail=True, methods=["get"], url_path="models")
    def available_models(self, request, pk=None):
        with _domain_errors():
            models = services.list_provider_models(provider=self.get_object())
        return Response(ProviderModelsSerializer({"models": models}).data)
