from uuid import uuid4

from django.contrib.auth.models import AbstractBaseUser, PermissionsMixin
from django.db import models

from core.models import BaseModel

from .managers import UserManager


class Role(models.TextChoices):
    TEACHER = "TEACHER", "Professor"  # valor em inglês, label em português
    ADMIN = "ADMIN", "Administrador"


class User(AbstractBaseUser, PermissionsMixin):
    """Login por e-mail, sem `username` — ver architecture-web.md §4.2."""

    id = models.UUIDField(primary_key=True, default=uuid4, editable=False)
    email = models.EmailField(unique=True)
    name = models.CharField(max_length=150)
    role = models.CharField(max_length=20, choices=Role.choices, default=Role.TEACHER)
    is_active = models.BooleanField(default=True)
    is_staff = models.BooleanField(default=False)
    # `FileField` (storage do Django), não `ImageField`: evita depender do Pillow.
    # O que conta como imagem é conferido na entrada do perfil.
    photo = models.FileField(upload_to="accounts/photos/%Y/%m/", null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = ["name"]

    objects = UserManager()

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return self.email


class Institution(BaseModel):
    name = models.CharField(max_length=200)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["name"]

    def __str__(self) -> str:
        return self.name


class Membership(BaseModel):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="memberships")
    # PROTECT: apagar instituição com professores vinculados deve falhar, não cascatear.
    institution = models.ForeignKey(
        Institution, on_delete=models.PROTECT, related_name="memberships"
    )
    is_active = models.BooleanField(default=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["user", "institution"], name="uniq_membership"),
        ]

    def __str__(self) -> str:
        return f"{self.user.email} @ {self.institution.name}"
