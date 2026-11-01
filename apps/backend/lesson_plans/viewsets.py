from drf_spectacular.utils import extend_schema
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle

from . import services
from .models import LessonPlan
from .serializers import (
    LessonPlanCreateSerializer,
    LessonPlanFeedbackInputSerializer,
    LessonPlanFeedbackSerializer,
    LessonPlanListQuerySerializer,
    LessonPlanRefineSerializer,
    LessonPlanSerializer,
)
from .services import InvalidRetryError, PlanNotCompletedError


class LessonPlanGenerationThrottle(UserRateThrottle):
    scope = "lesson_plan_generation"


class LessonPlanViewSet(
    mixins.ListModelMixin,
    mixins.CreateModelMixin,
    mixins.RetrieveModelMixin,
    mixins.DestroyModelMixin,
    viewsets.GenericViewSet,
):
    """`GET/POST /lesson-plans/`, `GET/DELETE /lesson-plans/{id}/` e as ações do plano (§6.1):
    `POST .../retry/`, `PUT .../feedback/` e `POST .../refine/`.
    """

    def get_queryset(self):
        # É este filtro — não a permission class — que faz recurso de outro professor
        # devolver 404 (§6.3, regra 8 do CLAUDE.md).
        return LessonPlan.objects.filter(teacher=self.request.user).select_related("feedback")

    def get_serializer_class(self):
        if self.action == "create":
            return LessonPlanCreateSerializer
        if self.action == "feedback":
            return LessonPlanFeedbackInputSerializer
        if self.action == "refine":
            return LessonPlanRefineSerializer
        return LessonPlanSerializer

    def get_throttles(self):
        # mesmo escopo nas duas ações: cada refinamento consome a cota diária de geração
        if self.action in ("create", "refine"):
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
        lesson_plan = services.request_generation(
            teacher=request.user, **serializer.validated_data
        )
        return Response(
            LessonPlanSerializer(lesson_plan).data, status=status.HTTP_202_ACCEPTED
        )

    @extend_schema(request=None, responses=LessonPlanSerializer)
    @action(detail=True, methods=["post"], url_path="retry")
    def retry(self, request, pk=None):
        try:
            lesson_plan = services.retry_generation(lesson_plan=self.get_object())
        except InvalidRetryError as exc:
            raise ValidationError({"status": [str(exc)]}) from exc
        return Response(LessonPlanSerializer(lesson_plan).data)

    @extend_schema(
        request=LessonPlanFeedbackInputSerializer, responses=LessonPlanFeedbackSerializer
    )
    @action(detail=True, methods=["put"], url_path="feedback")
    def feedback(self, request, pk=None):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            feedback = services.save_feedback(
                lesson_plan=self.get_object(), **serializer.validated_data
            )
        except PlanNotCompletedError as exc:
            raise ValidationError({"status": [str(exc)]}) from exc
        return Response(LessonPlanFeedbackSerializer(feedback).data)

    @extend_schema(request=LessonPlanRefineSerializer, responses={202: LessonPlanSerializer})
    @action(detail=True, methods=["post"], url_path="refine")
    def refine(self, request, pk=None):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            refined_plan = services.request_refinement(
                lesson_plan=self.get_object(), **serializer.validated_data
            )
        except PlanNotCompletedError as exc:
            raise ValidationError({"status": [str(exc)]}) from exc
        return Response(
            LessonPlanSerializer(refined_plan).data, status=status.HTTP_202_ACCEPTED
        )
