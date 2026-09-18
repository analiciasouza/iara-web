from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from . import services
from .serializers import HealthCheckSerializer


class HealthCheckView(APIView):
    """Endpoint público — checa Postgres e Redis (architecture-core.md §4.10)."""

    permission_classes = [AllowAny]
    authentication_classes = []

    @extend_schema(responses=HealthCheckSerializer)
    def get(self, request):
        result = services.check_health()
        http_status = (
            status.HTTP_200_OK
            if result["status"] == "ok"
            else status.HTTP_503_SERVICE_UNAVAILABLE
        )
        return Response(result, status=http_status)
