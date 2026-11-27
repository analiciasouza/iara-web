from django.http import HttpResponse
from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework.generics import ListAPIView
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdmin

from . import exports, services
from .serializers import (
    DailySummaryQuerySerializer,
    DailySummarySerializer,
    LessonPlanReportSerializer,
    ReportExportSerializer,
    ReportFilterSerializer,
    SummarySerializer,
    TeacherUsageSerializer,
)

FILE_RESPONSE = OpenApiResponse(
    response=OpenApiTypes.BINARY,
    description="Arquivo CSV (`;`) ou XLSX, conforme `file_type`.",
)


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


def _file_response(request, build_table) -> HttpResponse:
    query = ReportExportSerializer(data=request.query_params)
    query.is_valid(raise_exception=True)
    file_type = query.validated_data.pop("file_type")
    table = build_table(**query.validated_data)
    response = HttpResponse(
        exports.export(table, file_type), content_type=exports.CONTENT_TYPES[file_type]
    )
    filename = f"{table.filename}-{timezone.localdate():%Y-%m-%d}.{file_type}"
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
    """`GET /reports/lesson-plans/export/` — um plano por linha, em CSV ou XLSX."""

    permission_classes = [IsAdmin]

    @extend_schema(parameters=[ReportExportSerializer], responses={200: FILE_RESPONSE})
    def get(self, request):
        return _file_response(request, services.lesson_plans_table)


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
    """`GET /reports/teachers/export/` — a tabela inteira de uso por professor, em CSV ou XLSX."""

    permission_classes = [IsAdmin]

    @extend_schema(parameters=[ReportExportSerializer], responses={200: FILE_RESPONSE})
    def get(self, request):
        return _file_response(request, services.teacher_usage_table)
