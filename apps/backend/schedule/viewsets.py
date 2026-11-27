from drf_spectacular.utils import extend_schema
from rest_framework import mixins, status, viewsets
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from . import services
from .models import Activity, Lesson
from .serializers import (
    ActivityCreateSerializer,
    ActivityListQuerySerializer,
    ActivitySerializer,
    ActivityUpdateSerializer,
    LessonCreateSerializer,
    LessonListQuerySerializer,
    LessonSerializer,
    LessonUpdateSerializer,
)
from .services import (
    InvalidLessonPlanReferenceError,
    InvalidLessonReferenceError,
    MissingLessonTitleError,
)


class LessonViewSet(
    mixins.ListModelMixin,
    mixins.CreateModelMixin,
    mixins.RetrieveModelMixin,
    mixins.UpdateModelMixin,
    mixins.DestroyModelMixin,
    viewsets.GenericViewSet,
):
    """`GET/POST /schedule/lessons/`, `GET/PATCH/DELETE /schedule/lessons/{id}/` (§6.1)."""

    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def get_queryset(self):
        # É este filtro — não a permission class — que faz recurso de outro professor
        # devolver 404 (§6.3, regra 8 do CLAUDE.md).
        return Lesson.objects.filter(teacher=self.request.user)

    def get_serializer_class(self):
        if self.action == "create":
            return LessonCreateSerializer
        if self.action == "partial_update":
            return LessonUpdateSerializer
        return LessonSerializer

    @extend_schema(parameters=[LessonListQuerySerializer])
    def list(self, request, *args, **kwargs):
        # `starts_after`/`starts_before` obrigatórios — sem isso o app baixa o
        # histórico inteiro na primeira abertura (§6.2).
        query = LessonListQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        lessons = services.list_lessons(teacher=request.user, **query.validated_data)
        page = self.paginate_queryset(lessons)
        serializer = self.get_serializer(page, many=True)
        return self.get_paginated_response(serializer.data)

    # Sem `@extend_schema` o schema devolve o serializer de entrada, sem `id`.
    @extend_schema(request=LessonCreateSerializer, responses={201: LessonSerializer})
    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            lesson = services.create_lesson(teacher=request.user, **serializer.validated_data)
        except InvalidLessonPlanReferenceError as exc:
            raise ValidationError({"lesson_plan_id": [str(exc)]}) from exc
        except MissingLessonTitleError as exc:
            raise ValidationError({"title": [str(exc)]}) from exc
        return Response(LessonSerializer(lesson).data, status=status.HTTP_201_CREATED)

    @extend_schema(request=LessonUpdateSerializer, responses=LessonSerializer)
    def partial_update(self, request, *args, **kwargs):
        instance = self.get_object()
        serializer = self.get_serializer(instance, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        try:
            lesson = services.update_lesson(lesson=instance, **serializer.validated_data)
        except InvalidLessonPlanReferenceError as exc:
            raise ValidationError({"lesson_plan_id": [str(exc)]}) from exc
        return Response(LessonSerializer(lesson).data)


class ActivityViewSet(
    mixins.ListModelMixin,
    mixins.CreateModelMixin,
    mixins.RetrieveModelMixin,
    mixins.UpdateModelMixin,
    mixins.DestroyModelMixin,
    viewsets.GenericViewSet,
):
    """`GET/POST /schedule/activities/`, `GET/PATCH/DELETE /schedule/activities/{id}/` (§6.1)."""

    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def get_queryset(self):
        # `order_by` explícito: sem ele a paginação do DRF gera resultados
        # inconsistentes entre páginas (`UnorderedObjectListWarning`).
        return Activity.objects.filter(teacher=self.request.user).order_by("starts_at")

    def get_serializer_class(self):
        if self.action == "create":
            return ActivityCreateSerializer
        if self.action == "partial_update":
            return ActivityUpdateSerializer
        return ActivitySerializer

    @extend_schema(parameters=[ActivityListQuerySerializer])
    def list(self, request, *args, **kwargs):
        query = ActivityListQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        activities = services.list_activities(teacher=request.user, **query.validated_data)
        page = self.paginate_queryset(activities)
        serializer = self.get_serializer(page, many=True)
        return self.get_paginated_response(serializer.data)

    @extend_schema(request=ActivityCreateSerializer, responses={201: ActivitySerializer})
    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            activity = services.create_activity(teacher=request.user, **serializer.validated_data)
        except InvalidLessonReferenceError as exc:
            raise ValidationError({"lesson_id": [str(exc)]}) from exc
        return Response(ActivitySerializer(activity).data, status=status.HTTP_201_CREATED)

    @extend_schema(request=ActivityUpdateSerializer, responses=ActivitySerializer)
    def partial_update(self, request, *args, **kwargs):
        instance = self.get_object()
        serializer = self.get_serializer(instance, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        try:
            activity = services.update_activity(activity=instance, **serializer.validated_data)
        except InvalidLessonReferenceError as exc:
            raise ValidationError({"lesson_id": [str(exc)]}) from exc
        return Response(ActivitySerializer(activity).data)
