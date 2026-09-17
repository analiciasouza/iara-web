from django.contrib.auth.base_user import BaseUserManager


class UserManager(BaseUserManager):
    """Gerenciador próprio — exigido por `USERNAME_FIELD = "email"` sem `username`."""

    use_in_migrations = True

    def _create_user(self, email: str, password: str | None, **extra_fields) -> "UserManager":
        if not email:
            raise ValueError("O e-mail é obrigatório.")
        email = self.normalize_email(email)
        user = self.model(email=email, **extra_fields)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_user(self, email: str, password: str | None = None, **extra_fields):
        extra_fields.setdefault("is_staff", False)
        extra_fields.setdefault("is_superuser", False)
        return self._create_user(email, password, **extra_fields)

    def create_superuser(self, email: str, password: str | None = None, **extra_fields):
        from .models import Role  # import tardio evita ciclo com models.py

        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        extra_fields.setdefault("role", Role.ADMIN)

        if extra_fields.get("is_staff") is not True:
            raise ValueError("Superuser precisa de is_staff=True.")
        if extra_fields.get("is_superuser") is not True:
            raise ValueError("Superuser precisa de is_superuser=True.")

        return self._create_user(email, password, **extra_fields)
