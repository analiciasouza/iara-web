import importlib
from collections.abc import Iterator

import pytest
from django.urls import Resolver404, clear_url_caches, resolve
from django.views.static import serve

import config.urls

MEDIA_FILE_PATH = "/media/wellbeing/cover.png"


def _reload_urlconf() -> None:
    # `urls.py` é avaliado só no import; recarregar é o único jeito de reavaliar o
    # `if settings.DEBUG`. O cache do resolver precisa ser limpo junto.
    importlib.reload(config.urls)
    clear_url_caches()


@pytest.fixture
def reload_urlconf(settings) -> Iterator[None]:
    yield
    # Volta ao estado dos testes (DEBUG desligado) para não vazar a rota de mídia.
    settings.DEBUG = False
    _reload_urlconf()


def test_media_route_is_served_in_debug(settings, reload_urlconf) -> None:
    settings.DEBUG = True
    _reload_urlconf()

    assert resolve(MEDIA_FILE_PATH).func is serve


def test_media_route_is_absent_without_debug(settings, reload_urlconf) -> None:
    settings.DEBUG = False
    _reload_urlconf()

    with pytest.raises(Resolver404):
        resolve(MEDIA_FILE_PATH)
