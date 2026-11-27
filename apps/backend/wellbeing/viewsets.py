from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from accounts.models import Role
from accounts.permissions import IsAdmin

from . import services
from .serializers import (
    WellbeingCategoryCreateSerializer,
    WellbeingCategorySerializer,
    WellbeingCategoryUpdateSerializer,
    WellbeingMediaCreateSerializer,
    WellbeingMediaSerializer,
    WellbeingModuleCoverSerializer,
    WellbeingModuleCreateSerializer,
    WellbeingModuleListQuerySerializer,
    WellbeingModuleSerializer,
    WellbeingModuleUpdateSerializer,
)
from .services import (
    CategoryInUseError,
    InvalidExternalLinkError,
    InvalidUploadError,
    MediaNotFoundError,
)


class WellbeingCategoryViewSet(
    mixins.ListModelMixin,
    mixins.CreateModelMixin,
    mixins.RetrieveModelMixin,
    mixins.UpdateModelMixin,
    mixins.DestroyModelMixin,
    viewsets.GenericViewSet,
):
    """`GET` para qualquer autenticado; `POST`/`PATCH`/`DELETE` só `IsAdmin` (§6.1)."""

    serializer_class = WellbeingCategorySerializer
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def get_permissions(self):
        if self.action in {"list", "retrieve"}:
            return [IsAuthenticated()]
        return [IsAdmin()]

    def get_queryset(self):
        return services.list_categories(is_admin=self.request.user.role == Role.ADMIN)

    @extend_schema(
        request=WellbeingCategoryCreateSerializer, responses={201: WellbeingCategorySerializer}
    )
    def create(self, request, *args, **kwargs):
        serializer = WellbeingCategoryCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        category = services.create_category(**serializer.validated_data)
        return Response(WellbeingCategorySerializer(category).data, status=status.HTTP_201_CREATED)

    @extend_schema(
        request=WellbeingCategoryUpdateSerializer, responses={200: WellbeingCategorySerializer}
    )
    def partial_update(self, request, *args, **kwargs):
        instance = self.get_object()
        serializer = WellbeingCategoryUpdateSerializer(instance, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        category = services.update_category(category=instance, **serializer.validated_data)
        return Response(WellbeingCategorySerializer(category).data)

    def destroy(self, request, *args, **kwargs):
        try:
            services.delete_category(category=self.get_object())
        except CategoryInUseError as exc:
            raise ValidationError({"modules": [str(exc)]}) from exc
        return Response(status=status.HTTP_204_NO_CONTENT)


class WellbeingModuleViewSet(
    mixins.ListModelMixin,
    mixins.CreateModelMixin,
    mixins.RetrieveModelMixin,
    mixins.UpdateModelMixin,
    mixins.DestroyModelMixin,
    viewsets.GenericViewSet,
):
    """`GET` para qualquer autenticado; `POST`/`PATCH`/`DELETE` só `IsAdmin` (§6.1).

    Decisão sinalizada — upload de mídia: a arquitetura não especifica se entra como
    serializer aninhado no `PATCH` do módulo ou como sub-rota dedicada. Optamos pela
    sub-rota (`POST /wellbeing/modules/{id}/media/`,
    `DELETE /wellbeing/modules/{id}/media/{media_id}/`) por ser o padrão já usado no
    domínio `accounts` para sub-recurso (`/institutions/{id}/memberships/`) e por não
    exigir um serializer aninhado com múltiplos arquivos no `PATCH` do módulo.
    """

    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def get_permissions(self):
        if self.action in {"list", "retrieve"}:
            return [IsAuthenticated()]
        return [IsAdmin()]

    def get_queryset(self):
        is_admin = self.request.user.role == Role.ADMIN
        return services.list_modules(is_admin=is_admin)

    @extend_schema(parameters=[WellbeingModuleListQuerySerializer])
    def list(self, request, *args, **kwargs):
        query = WellbeingModuleListQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        modules = services.list_modules(
            is_admin=request.user.role == Role.ADMIN,
            category_id=query.validated_data.get("category"),
        )
        page = self.paginate_queryset(modules)
        serializer = self.get_serializer(page, many=True)
        return self.get_paginated_response(serializer.data)

    def get_serializer_class(self):
        if self.action == "create":
            return WellbeingModuleCreateSerializer
        if self.action == "partial_update":
            return WellbeingModuleUpdateSerializer
        return WellbeingModuleSerializer

    @extend_schema(
        request=WellbeingModuleCreateSerializer, responses={201: WellbeingModuleSerializer}
    )
    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            module = services.create_module(**serializer.validated_data)
        except InvalidExternalLinkError as exc:
            raise ValidationError({exc.field: [str(exc)]}) from exc
        return Response(WellbeingModuleSerializer(module).data, status=status.HTTP_201_CREATED)

    @extend_schema(
        request=WellbeingModuleUpdateSerializer, responses={200: WellbeingModuleSerializer}
    )
    def partial_update(self, request, *args, **kwargs):
        instance = self.get_object()
        serializer = self.get_serializer(instance, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        try:
            module = services.update_module(module=instance, **serializer.validated_data)
        except InvalidExternalLinkError as exc:
            raise ValidationError({exc.field: [str(exc)]}) from exc
        return Response(WellbeingModuleSerializer(module).data)

    @extend_schema(
        # Só `multipart`: o campo `file` não trafega em JSON.
        request={"multipart/form-data": WellbeingMediaCreateSerializer},
        responses={201: WellbeingMediaSerializer},
    )
    @action(detail=True, methods=["post"], url_path="media")
    def add_media(self, request, pk=None):
        module = self.get_object()
        serializer = WellbeingMediaCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            media = services.add_media(module=module, **serializer.validated_data)
        except InvalidUploadError as exc:
            raise ValidationError({"file": [str(exc)]}) from exc
        return Response(WellbeingMediaSerializer(media).data, status=status.HTTP_201_CREATED)

    @extend_schema(
        # Uma capa só por módulo: enviar outra substitui a atual. `POST` e não `PUT`
        # porque liberar `PUT` no viewset abriria também o `PUT` do módulo inteiro.
        request={"multipart/form-data": WellbeingModuleCoverSerializer},
        responses={200: WellbeingModuleSerializer},
        methods=["POST"],
    )
    @extend_schema(request=None, responses={200: WellbeingModuleSerializer}, methods=["DELETE"])
    @action(detail=True, methods=["post", "delete"], url_path="cover")
    def cover(self, request, pk=None):
        module = self.get_object()
        if request.method == "DELETE":
            module = services.remove_cover(module=module)
            return Response(self.get_serializer(module).data)
        serializer = WellbeingModuleCoverSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            module = services.set_cover(module=module, file=serializer.validated_data["cover"])
        except InvalidUploadError as exc:
            raise ValidationError({"cover": [str(exc)]}) from exc
        return Response(self.get_serializer(module).data)

    @extend_schema(
        parameters=[OpenApiParameter("media_id", OpenApiTypes.UUID, OpenApiParameter.PATH)],
        request=None,
        responses={204: None},
    )
    @action(detail=True, methods=["delete"], url_path=r"media/(?P<media_id>[^/.]+)")
    def remove_media(self, request, pk=None, media_id=None):
        module = self.get_object()
        try:
            services.remove_media(module=module, media_id=media_id)
        except MediaNotFoundError as exc:
            raise NotFound(str(exc)) from exc
        return Response(status=status.HTTP_204_NO_CONTENT)
