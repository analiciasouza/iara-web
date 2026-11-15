from drf_spectacular.utils import extend_schema
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from . import services
from .models import Institution, Role, User
from .permissions import IsAdmin
from .serializers import (
    InstitutionCreateSerializer,
    InstitutionSerializer,
    InstitutionUpdateSerializer,
    MembershipCreateSerializer,
    MembershipSerializer,
    TeacherCreateSerializer,
    TeacherSerializer,
    TeacherUpdateSerializer,
)


class TeacherViewSet(
    mixins.ListModelMixin,
    mixins.CreateModelMixin,
    mixins.RetrieveModelMixin,
    mixins.UpdateModelMixin,
    viewsets.GenericViewSet,
):
    """`GET/POST /teachers/`, `GET/PATCH /teachers/{id}/` — só admin (§6.1)."""

    permission_classes = [IsAdmin]
    http_method_names = ["get", "post", "patch", "head", "options"]

    def get_queryset(self):
        return User.objects.filter(role=Role.TEACHER).prefetch_related("memberships__institution")

    def get_serializer_class(self):
        if self.action == "create":
            return TeacherCreateSerializer
        if self.action == "partial_update":
            return TeacherUpdateSerializer
        return TeacherSerializer

    @extend_schema(request=TeacherCreateSerializer, responses={201: TeacherSerializer})
    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        teacher = services.create_teacher(**serializer.validated_data)
        return Response(TeacherSerializer(teacher).data, status=status.HTTP_201_CREATED)

    @extend_schema(request=TeacherUpdateSerializer, responses={200: TeacherSerializer})
    def partial_update(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        teacher = services.update_teacher(teacher=self.get_object(), **serializer.validated_data)
        return Response(TeacherSerializer(teacher).data)


class InstitutionViewSet(
    mixins.ListModelMixin,
    mixins.CreateModelMixin,
    mixins.RetrieveModelMixin,
    mixins.UpdateModelMixin,
    mixins.DestroyModelMixin,
    viewsets.GenericViewSet,
):
    """`GET/POST /institutions/`, `GET/PATCH/DELETE /institutions/{id}/`,
    `POST /institutions/{id}/memberships/` — só admin."""

    permission_classes = [IsAdmin]
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    queryset = Institution.objects.all()

    def get_serializer_class(self):
        if self.action == "create":
            return InstitutionCreateSerializer
        if self.action == "partial_update":
            return InstitutionUpdateSerializer
        return InstitutionSerializer

    @extend_schema(request=InstitutionCreateSerializer, responses={201: InstitutionSerializer})
    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        institution = services.create_institution(**serializer.validated_data)
        return Response(InstitutionSerializer(institution).data, status=status.HTTP_201_CREATED)

    @extend_schema(request=InstitutionUpdateSerializer, responses={200: InstitutionSerializer})
    def partial_update(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        institution = services.update_institution(
            institution=self.get_object(), **serializer.validated_data
        )
        return Response(InstitutionSerializer(institution).data)

    def destroy(self, request, *args, **kwargs):
        try:
            services.delete_institution(institution=self.get_object())
        except services.InstitutionInUseError as exc:
            raise ValidationError({"memberships": [str(exc)]}) from exc
        return Response(status=status.HTTP_204_NO_CONTENT)

    @extend_schema(request=MembershipCreateSerializer, responses={201: MembershipSerializer})
    @action(detail=True, methods=["post"], url_path="memberships")
    def memberships(self, request, pk=None):
        institution = self.get_object()
        serializer = MembershipCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            membership = services.create_membership(
                institution=institution, **serializer.validated_data
            )
        except services.InactiveInstitutionError as exc:
            raise ValidationError({"institution": [str(exc)]}) from exc
        return Response(MembershipSerializer(membership).data, status=status.HTTP_201_CREATED)
