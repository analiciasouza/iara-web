from drf_spectacular.utils import extend_schema
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdmin

from . import services
from .serializers import SummarySerializer


class SummaryView(APIView):
    """`GET /reports/summary/` — os três números do painel, só admin (§4.7, §6.1)."""

    permission_classes = [IsAdmin]

    @extend_schema(responses=SummarySerializer)
    def get(self, request):
        return Response(SummarySerializer(services.summary()).data)
