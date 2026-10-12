"""Regra de negócio de `wellbeing` — sem `rest_framework`, sem `Request`/`Response`."""

from django.core.exceptions import ValidationError

from .models import WellbeingCategory, WellbeingMedia, WellbeingModule


class MediaNotFoundError(Exception):
    """`media_id` não existe ou não pertence ao módulo informado."""


def list_categories():
    return WellbeingCategory.objects.all()


def list_modules(*, is_admin: bool):
    """Professor não-admin só enxerga `is_published=True` — a view não decide isso
    sozinha (architecture-web.md §4.5: "o mobile só recebe `is_published=True`;
    o painel enxerga tudo")."""
    queryset = WellbeingModule.objects.select_related("category").prefetch_related("media")
    if not is_admin:
        queryset = queryset.filter(is_published=True)
    return queryset


def create_module(
    *,
    category: WellbeingCategory,
    title: str,
    summary: str = "",
    body: str = "",
    is_published: bool = False,
    position: int = 0,
) -> WellbeingModule:
    return WellbeingModule.objects.create(
        category=category,
        title=title,
        summary=summary,
        body=body,
        is_published=is_published,
        position=position,
    )


def update_module(*, module: WellbeingModule, **data) -> WellbeingModule:
    for field, value in data.items():
        setattr(module, field, value)
    module.save()
    return module


def add_media(
    *,
    module: WellbeingModule,
    kind: str,
    file,
    caption: str = "",
    position: int = 0,
) -> WellbeingMedia:
    return WellbeingMedia.objects.create(
        module=module, kind=kind, file=file, caption=caption, position=position
    )


def remove_media(*, module: WellbeingModule, media_id) -> None:
    try:
        media = WellbeingMedia.objects.get(id=media_id, module=module)
    # `ValidationError`: a rota aceita qualquer texto como `media_id`, e um valor
    # que não é UUID falha na conversão do campo antes de chegar ao banco.
    except (WellbeingMedia.DoesNotExist, ValidationError) as exc:
        raise MediaNotFoundError("Mídia não encontrada.") from exc
    media.delete()
