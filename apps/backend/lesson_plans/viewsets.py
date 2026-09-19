from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle

from . import services
from .models import LessonPlan
from .serializers import LessonPlanCreateSerializer, LessonPlanSerializer
from .services import InvalidRetryError


class LessonPlanGenerationThrottle(UserRateThrottle):
    scope = "lesson_plan_generation"


class LessonPlanViewSet(
    mixins.ListModelMixin,
    mixins.CreateModelMixin,
    mixins.RetrieveModelMixin,
    mixins.DestroyModelMixin,
    viewsets.GenericViewSet,
):
    """`GET/POST /lesson-plans/`, `GET/DELETE /lesson-plans/{id}/`, `POST .../retry/` (§6.1)."""

    def get_queryset(self):
        # É este filtro — não a permission class — que faz recurso de outro professor
        # devolver 404 (§6.3, regra 8 do CLAUDE.md).
        return LessonPlan.objects.filter(teacher=self.request.user)

    def get_serializer_class(self):
        if self.action == "create":
            return LessonPlanCreateSerializer
        return LessonPlanSerializer

    def get_throttles(self):
        if self.action == "create":
            return [LessonPlanGenerationThrottle()]
        return super().get_throttles()

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        lesson_plan = services.request_generation(
            teacher=request.user, **serializer.validated_data
        )
        return Response(
            LessonPlanSerializer(lesson_plan).data, status=status.HTTP_202_ACCEPTED
        )

    @action(detail=True, methods=["post"], url_path="retry")
    def retry(self, request, pk=None):
        try:
            lesson_plan = services.retry_generation(lesson_plan=self.get_object())
        except InvalidRetryError as exc:
            raise ValidationError({"status": [str(exc)]}) from exc
        return Response(LessonPlanSerializer(lesson_plan).data)
