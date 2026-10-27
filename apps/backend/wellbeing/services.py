"""Regra de negócio de `wellbeing` — sem `rest_framework`, sem `Request`/`Response`."""

import ipaddress
import logging
from urllib.parse import urlsplit

from django.core.exceptions import ValidationError
from pypdf import PdfReader
from pypdf.errors import PdfReadError

from .models import MediaKind, WellbeingCategory, WellbeingMedia, WellbeingModule

logger = logging.getLogger(__name__)


class MediaNotFoundError(Exception):
    """`media_id` não existe ou não pertence ao módulo informado."""


class CategoryInUseError(Exception):
    """`delete_category` em categoria com módulos vinculados."""


class InvalidExternalLinkError(Exception):
    """Link do módulo inválido. `field` diz a qual campo a mensagem pertence."""

    def __init__(self, field: str, message: str) -> None:
        super().__init__(message)
        self.field = field


# Sufixos que só resolvem em rede interna; o link precisa abrir no celular do professor.
_NON_PUBLIC_HOST_SUFFIXES = (".localhost", ".local", ".internal")


def validate_external_link(*, link_url: str, link_title: str) -> None:
    """Validação só sintática, sem resolver DNS: https, host público e título junto."""
    if not link_url:
        if link_title:
            raise InvalidExternalLinkError(
                "link_title", "O título só pode ser preenchido junto com o link."
            )
        return
    parts = urlsplit(link_url)
    if parts.scheme.lower() != "https":
        raise InvalidExternalLinkError("link_url", "O link deve começar com https://.")
    if not _is_public_host(parts.hostname or ""):
        raise InvalidExternalLinkError("link_url", "O link deve apontar para um endereço público.")
    if not link_title:
        raise InvalidExternalLinkError("link_title", "Informe o título do link.")


def _is_public_host(host: str) -> bool:
    host = host.lower().rstrip(".")
    if not host or host == "localhost" or host.endswith(_NON_PUBLIC_HOST_SUFFIXES):
        return False
    try:
        ip = ipaddress.ip_address(host)
    except ValueError:
        return True  # nome de domínio comum
    if isinstance(ip, ipaddress.IPv6Address) and ip.ipv4_mapped:
        ip = ip.ipv4_mapped  # `::ffff:10.0.0.1` é o IPv4 privado disfarçado
    # `is_global` já exclui privado, loopback, link-local e reservado; multicast não.
    return ip.is_global and not ip.is_multicast


def list_categories(*, is_admin: bool):
    """Professor só enxerga categoria ativa; o painel enxerga todas, para reativar."""
    queryset = WellbeingCategory.objects.all()
    if not is_admin:
        queryset = queryset.filter(is_active=True)
    return queryset


def create_category(*, name: str, position: int = 0) -> WellbeingCategory:
    return WellbeingCategory.objects.create(name=name, position=position)


def update_category(
    *, category: WellbeingCategory, name: str | None = None, is_active: bool | None = None
) -> WellbeingCategory:
    """Desativar só esconde a categoria do professor; os módulos dela ficam como estão."""
    update_fields = ["updated_at"]
    if name is not None:
        category.name = name
        update_fields.append("name")
    if is_active is not None:
        category.is_active = is_active
        update_fields.append("is_active")
    category.save(update_fields=update_fields)
    return category


def delete_category(*, category: WellbeingCategory) -> None:
    # O `PROTECT` do banco já barraria; checar antes dá a mensagem certa ao painel.
    if category.modules.exists():
        raise CategoryInUseError(
            "Categoria com módulos vinculados não pode ser excluída. "
            "Mova ou exclua os módulos antes."
        )
    category.delete()


def list_modules(*, is_admin: bool, category_id=None):
    """Professor não-admin só enxerga `is_published=True` em categoria ativa — a view
    não decide isso sozinha (architecture-web.md §4.5: "o mobile só recebe
    `is_published=True`; o painel enxerga tudo"). `category_id` `None` não filtra."""
    queryset = WellbeingModule.objects.select_related("category").prefetch_related("media")
    if not is_admin:
        # categoria desativada some do app inteira, não só da lista de categorias
        queryset = queryset.filter(is_published=True, category__is_active=True)
    if category_id is not None:
        queryset = queryset.filter(category_id=category_id)
    return queryset


def create_module(
    *,
    category: WellbeingCategory,
    title: str,
    summary: str = "",
    body: str = "",
    is_published: bool = False,
    position: int = 0,
    link_url: str = "",
    link_title: str = "",
) -> WellbeingModule:
    validate_external_link(link_url=link_url, link_title=link_title)
    return WellbeingModule.objects.create(
        category=category,
        title=title,
        summary=summary,
        body=body,
        is_published=is_published,
        position=position,
        link_url=link_url,
        link_title=link_title,
    )


def update_module(*, module: WellbeingModule, **data) -> WellbeingModule:
    # PATCH parcial: o campo do link que não veio vale o que já está gravado.
    validate_external_link(
        link_url=data.get("link_url", module.link_url),
        link_title=data.get("link_title", module.link_title),
    )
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
        module=module,
        kind=kind,
        file=file,
        caption=caption,
        position=position,
        size_bytes=file.size,
        page_count=_pdf_page_count(file) if kind == MediaKind.PDF else None,
    )


def _pdf_page_count(file) -> int | None:
    """PDF ilegível não impede o upload: o app só deixa de mostrar o número de páginas."""
    try:
        return len(PdfReader(file).pages)
    except (PdfReadError, ValueError, OSError):
        logger.warning("Não foi possível contar as páginas do PDF %s.", file.name)
        return None
    finally:
        file.seek(0)  # o storage grava a partir da posição atual do arquivo


def remove_media(*, module: WellbeingModule, media_id) -> None:
    try:
        media = WellbeingMedia.objects.get(id=media_id, module=module)
    # `ValidationError`: a rota aceita qualquer texto como `media_id`, e um valor
    # que não é UUID falha na conversão do campo antes de chegar ao banco.
    except (WellbeingMedia.DoesNotExist, ValidationError) as exc:
        raise MediaNotFoundError("Mídia não encontrada.") from exc
    media.delete()
