from django.http import HttpResponse
from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework.generics import ListAPIView
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdmin

from . import services
from .serializers import (
    DailySummaryQuerySerializer,
    DailySummarySerializer,
    LessonPlanReportSerializer,
    ReportFilterSerializer,
    SummarySerializer,
    TeacherUsageSerializer,
)

CSV_RESPONSE = OpenApiResponse(response=OpenApiTypes.STR, description="Arquivo CSV (`;`).")


class SummaryView(APIView):
    """`GET /reports/summary/` — os três números do painel, só admin (§4.7, §6.1)."""

    permission_classes = [IsAdmin]

    @extend_schema(responses=SummarySerializer)
    def get(self, request):
        return Response(SummarySerializer(services.summary()).data)


class DailySummaryView(APIView):
    """`GET /reports/daily-summary/` — "Atividade do dia" do usuário autenticado."""

    @extend_schema(parameters=[DailySummaryQuerySerializer], responses=DailySummarySerializer)
    def get(self, request):
        query = DailySummaryQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        counts = services.daily_summary(teacher=request.user, **query.validated_data)
        return Response(DailySummarySerializer(counts).data)


def _filters(request) -> dict:
    query = ReportFilterSerializer(data=request.query_params)
    query.is_valid(raise_exception=True)
    return query.validated_data


def _csv_response(content: str, name: str) -> HttpResponse:
    filename = f"{name}-{timezone.localdate():%Y-%m-%d}.csv"
    response = HttpResponse(content, content_type="text/csv; charset=utf-8")
    response["Content-Disposition"] = f'attachment; filename="{filename}"'
    return response


class LessonPlanReportView(APIView):
    """`GET /reports/lesson-plans/` — relatório de planos de aula, só admin."""

    permission_classes = [IsAdmin]

    @extend_schema(parameters=[ReportFilterSerializer], responses=LessonPlanReportSerializer)
    def get(self, request):
        report = services.lesson_plan_report(**_filters(request))
        return Response(LessonPlanReportSerializer(report).data)


class LessonPlanReportExportView(APIView):
    """`GET /reports/lesson-plans/export/` — um plano por linha, em CSV."""

    permission_classes = [IsAdmin]

    @extend_schema(parameters=[ReportFilterSerializer], responses={200: CSV_RESPONSE})
    def get(self, request):
        return _csv_response(services.lesson_plans_csv(**_filters(request)), "relatorio-planos")


class TeacherUsageReportView(ListAPIView):
    """`GET /reports/teachers/` — uso por professor, paginado, só admin."""

    permission_classes = [IsAdmin]
    serializer_class = TeacherUsageSerializer

    def get_queryset(self):
        return services.teacher_usage(**_filters(self.request))

    @extend_schema(parameters=[ReportFilterSerializer])
    def get(self, request, *args, **kwargs):
        return super().get(request, *args, **kwargs)


class TeacherUsageReportExportView(APIView):
    """`GET /reports/teachers/export/` — a tabela inteira de uso por professor, em CSV."""

    permission_classes = [IsAdmin]

    @extend_schema(parameters=[ReportFilterSerializer], responses={200: CSV_RESPONSE})
    def get(self, request):
        return _csv_response(
            services.teacher_usage_csv(**_filters(request)), "relatorio-professores"
        )
