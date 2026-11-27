from drf_spectacular.utils import extend_schema
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle

from . import services
from .models import FeedbackAction
from .serializers import (
    LessonPlanCreateSerializer,
    LessonPlanFeedbackSerializer,
    LessonPlanListQuerySerializer,
    LessonPlanSerializer,
)
from .services import InvalidFeedbackError, InvalidRetryError


class LessonPlanGenerationThrottle(UserRateThrottle):
    scope = "lesson_plan_generation"


class LessonPlanViewSet(
    mixins.ListModelMixin,
    mixins.CreateModelMixin,
    mixins.RetrieveModelMixin,
    mixins.DestroyModelMixin,
    viewsets.GenericViewSet,
):
    """`GET/POST /lesson-plans/`, `GET/DELETE /lesson-plans/{id}/`, `POST .../retry/` e
    `POST .../feedback/` (§6.1)."""

    def get_queryset(self):
        # É este filtro — não a permission class — que faz recurso de outro professor
        # devolver 404 (§6.3, regra 8 do CLAUDE.md).
        return services.lesson_plans_queryset().filter(teacher=self.request.user)

    def get_serializer_class(self):
        if self.action == "create":
            return LessonPlanCreateSerializer
        if self.action == "feedback":
            return LessonPlanFeedbackSerializer
        return LessonPlanSerializer

    def get_throttles(self):
        if self.action == "create":
            return [LessonPlanGenerationThrottle()]
        return super().get_throttles()

    @extend_schema(parameters=[LessonPlanListQuerySerializer])
    def list(self, request, *args, **kwargs):
        query = LessonPlanListQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        lesson_plans = services.list_lesson_plans(teacher=request.user, **query.validated_data)
        page = self.paginate_queryset(lesson_plans)
        serializer = self.get_serializer(page, many=True)
        return self.get_paginated_response(serializer.data)

    # Sem isto o schema documenta `201` com o serializer de entrada, e o cliente gerado
    # não enxerga o `id` nem o `status` que a API devolve.
    @extend_schema(request=LessonPlanCreateSerializer, responses={202: LessonPlanSerializer})
    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        lesson_plan = services.request_generation(teacher=request.user, **serializer.validated_data)
        return Response(LessonPlanSerializer(lesson_plan).data, status=status.HTTP_202_ACCEPTED)

    @extend_schema(request=None, responses=LessonPlanSerializer)
    @action(detail=True, methods=["post"], url_path="retry")
    def retry(self, request, pk=None):
        try:
            lesson_plan = services.retry_generation(lesson_plan=self.get_object())
        except InvalidRetryError as exc:
            raise ValidationError({"status": [str(exc)]}) from exc
        return Response(LessonPlanSerializer(lesson_plan).data)

    @extend_schema(
        request=LessonPlanFeedbackSerializer,
        responses={200: LessonPlanSerializer, 202: LessonPlanSerializer},
    )
    @action(detail=True, methods=["post"], url_path="feedback")
    def feedback(self, request, pk=None):
        lesson_plan = self.get_object()
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        regenerates = data["action"] != FeedbackAction.APPROVE
        if regenerates:
            # Só o que chama a IA de novo gasta a cota diária; aprovar não.
            self._check_generation_throttle(request)

        try:
            lesson_plan = services.submit_feedback(
                lesson_plan=lesson_plan,
                action=data["action"],
                instructions=data["instructions"],
                generation_id=data.get("generation"),
            )
        except InvalidFeedbackError as exc:
            raise ValidationError({exc.field: [str(exc)]}) from exc
        return Response(
            LessonPlanSerializer(lesson_plan).data,
            status=status.HTTP_202_ACCEPTED if regenerates else status.HTTP_200_OK,
        )

    def _check_generation_throttle(self, request) -> None:
        throttle = LessonPlanGenerationThrottle()
        if not throttle.allow_request(request, self):
            self.throttled(request, throttle.wait())
