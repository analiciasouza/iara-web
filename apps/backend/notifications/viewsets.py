from drf_spectacular.utils import extend_schema
from rest_framework import mixins, status, viewsets
from rest_framework.exceptions import NotFound
from rest_framework.response import Response

from . import services
from .models import PushDevice
from .serializers import (
    NotificationSerializer,
    PushDeviceCreateSerializer,
    PushDeviceSerializer,
)
from .services import DeviceNotFoundError


class NotificationViewSet(mixins.ListModelMixin, viewsets.GenericViewSet):
    """`GET /notifications/` — o sino do app, do mais recente ao mais antigo."""

    serializer_class = NotificationSerializer

    def get_queryset(self):
        # Só as do próprio usuário (regra 8 do CLAUDE.md).
        return services.list_notifications(user=self.request.user)


class PushDeviceViewSet(viewsets.GenericViewSet):
    """`POST /notifications/devices/`, `DELETE /notifications/devices/{id}/` (§6.1)."""

    http_method_names = ["post", "delete", "head", "options"]

    def get_queryset(self):
        # Isolamento por usuário — dispositivo de outro usuário é 404 (regra 8 do
        # CLAUDE.md). `services.deactivate_device` aplica o mesmo filtro na escrita.
        return PushDevice.objects.filter(user=self.request.user)

    def get_serializer_class(self):
        if self.action == "create":
            return PushDeviceCreateSerializer
        return PushDeviceSerializer

    @extend_schema(request=PushDeviceCreateSerializer, responses={201: PushDeviceSerializer})
    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        device = services.register_device(user=request.user, **serializer.validated_data)
        return Response(PushDeviceSerializer(device).data, status=status.HTTP_201_CREATED)

    def destroy(self, request, *args, **kwargs):
        try:
            services.deactivate_device(user=request.user, device_id=kwargs["pk"])
        except DeviceNotFoundError as exc:
            raise NotFound(str(exc)) from exc
        return Response(status=status.HTTP_204_NO_CONTENT)
