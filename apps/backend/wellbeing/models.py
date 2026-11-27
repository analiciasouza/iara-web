from django.db import models

from core.models import BaseModel


class WellbeingCategory(BaseModel):
    name = models.CharField(max_length=100, unique=True)
    position = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["position", "name"]

    def __str__(self) -> str:
        return self.name


class WellbeingModule(BaseModel):
    # PROTECT: apagar categoria com módulo vinculado deve falhar, não cascatear
    # (mesmo raciocínio de Institution/Membership em architecture-web.md §4.2).
    category = models.ForeignKey(
        WellbeingCategory, on_delete=models.PROTECT, related_name="modules"
    )
    title = models.CharField(max_length=200)
    summary = models.CharField(max_length=500, blank=True)
    body = models.TextField(blank=True)  # markdown
    # Link público opcional (ex.: vídeo do YouTube). Os dois ficam vazios juntos ou
    # preenchidos juntos; a regra vive em `services.validate_external_link`.
    link_url = models.URLField(max_length=500, blank=True)
    link_title = models.CharField(max_length=200, blank=True)
    # Imagem de capa opcional, exibida no card do app. Tipo e tamanho são
    # conferidos em `services.set_cover`.
    cover = models.FileField(upload_to="wellbeing/covers/%Y/%m/", blank=True)
    is_published = models.BooleanField(default=False)
    position = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["position", "-created_at"]

    def __str__(self) -> str:
        return self.title


class MediaKind(models.TextChoices):
    IMAGE = "IMAGE", "Imagem"
    PDF = "PDF", "PDF"
    VIDEO = "VIDEO", "Vídeo"


class WellbeingMedia(BaseModel):
    module = models.ForeignKey(WellbeingModule, on_delete=models.CASCADE, related_name="media")
    kind = models.CharField(max_length=20, choices=MediaKind.choices)
    file = models.FileField(upload_to="wellbeing/%Y/%m/")
    caption = models.CharField(max_length=300, blank=True)
    position = models.PositiveIntegerField(default=0)
    # Calculados no upload (`services.add_media`). `null` na mídia anterior a eles e,
    # em `page_count`, em todo arquivo que não é PDF ou que não pôde ser lido.
    size_bytes = models.PositiveBigIntegerField(null=True, blank=True)
    page_count = models.PositiveIntegerField(null=True, blank=True)

    class Meta:
        ordering = ["position", "created_at"]

    def __str__(self) -> str:
        return f"{self.module.title} — {self.get_kind_display()}"
