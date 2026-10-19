from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from . import services
from .serializers import (
    LogoutSerializer,
    MeSerializer,
    MeUpdateSerializer,
    PasswordChangeSerializer,
)


class LogoutView(APIView):
    """`POST /auth/logout/` — blacklist do refresh token."""

    permission_classes = [IsAuthenticated]

    @extend_schema(request=LogoutSerializer, responses={204: None})
    def post(self, request):
        serializer = LogoutSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            services.logout(refresh_token=serializer.validated_data["refresh"])
        except services.InvalidTokenError as exc:
            raise ValidationError({"refresh": [str(exc)]}) from exc
        return Response(status=status.HTTP_204_NO_CONTENT)


class MeView(APIView):
    """`GET` e `PATCH /auth/me/` — perfil do usuário autenticado."""

    permission_classes = [IsAuthenticated]

    @extend_schema(responses=MeSerializer)
    def get(self, request):
        profile = services.get_profile(user=request.user)
        return Response(MeSerializer(profile, context={"request": request}).data)

    @extend_schema(
        request={
            "application/json": MeUpdateSerializer,
            "multipart/form-data": MeUpdateSerializer,
        },
        responses=MeSerializer,
    )
    def patch(self, request):
        serializer = MeUpdateSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        profile = services.update_profile(user=request.user, **serializer.validated_data)
        return Response(MeSerializer(profile, context={"request": request}).data)


class PasswordChangeView(APIView):
    """`POST /auth/password/` — troca a senha de quem está autenticado."""

    permission_classes = [IsAuthenticated]

    @extend_schema(request=PasswordChangeSerializer, responses={204: None})
    def post(self, request):
        serializer = PasswordChangeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            services.change_password(user=request.user, **serializer.validated_data)
        except services.IncorrectPasswordError as exc:
            raise ValidationError({"current_password": [str(exc)]}) from exc
        except services.PasswordPolicyError as exc:
            raise ValidationError({"new_password": exc.messages}) from exc
        return Response(status=status.HTTP_204_NO_CONTENT)
