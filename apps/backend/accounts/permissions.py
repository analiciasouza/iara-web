from rest_framework.permissions import BasePermission

from .models import Role


class IsAdmin(BasePermission):
    """Restringe o acesso a usuários autenticados com `role=ADMIN`."""

    message = "Apenas administradores podem executar esta ação."

    def has_permission(self, request, view) -> bool:
        user = request.user
        return bool(user and user.is_authenticated and user.role == Role.ADMIN)
