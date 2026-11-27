from uuid import uuid4

from django.db import models


class BaseModel(models.Model):
    """Base para todo model de domínio: UUID como PK e timestamps automáticos."""

    id = models.UUIDField(primary_key=True, default=uuid4, editable=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True
