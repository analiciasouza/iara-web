from drf_spectacular.utils import extend_schema
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdmin

from . import services
from .serializers import DailySummaryQuerySerializer, DailySummarySerializer, SummarySerializer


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
