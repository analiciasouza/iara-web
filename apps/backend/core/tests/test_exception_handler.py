from rest_framework import exceptions
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import InvalidToken

from core.exception_handler import handler


def _context() -> dict:
    return {"view": APIView()}


def test_validation_error_maps_to_400_with_field_details() -> None:
    exc = exceptions.ValidationError({"title": ["Campo obrigatório."]})

    response = handler(exc, _context())

    assert response.status_code == 400
    assert response.data == {
        "error": {
            "code": "VALIDATION",
            "message": "Dados inválidos.",
            "details": {"title": ["Campo obrigatório."]},
        }
    }


def test_not_authenticated_maps_to_401() -> None:
    response = handler(exceptions.NotAuthenticated(), _context())

    assert response.status_code == 401
    assert response.data["error"]["code"] == "UNAUTHENTICATED"


def test_invalid_jwt_maps_to_401_in_portuguese_without_internal_details() -> None:
    exc = InvalidToken({"detail": "Token is invalid or expired", "code": "token_not_valid"})

    response = handler(exc, _context())

    assert response.status_code == 401
    assert response.data == {
        "error": {
            "code": "UNAUTHENTICATED",
            "message": "Sessão inválida ou expirada. Entre novamente.",
            "details": {},
        }
    }


def test_unknown_401_keeps_its_message() -> None:
    response = handler(exceptions.AuthenticationFailed("Conta bloqueada."), _context())

    assert response.data["error"]["message"] == "Conta bloqueada."
    assert response.data["error"]["details"] == {}


def test_permission_denied_maps_to_403() -> None:
    response = handler(exceptions.PermissionDenied(), _context())

    assert response.status_code == 403
    assert response.data["error"]["code"] == "FORBIDDEN"


def test_not_found_maps_to_404() -> None:
    response = handler(exceptions.NotFound(), _context())

    assert response.status_code == 404
    assert response.data["error"]["code"] == "NOT_FOUND"


def test_django_http404_maps_to_404() -> None:
    from django.http import Http404

    response = handler(Http404(), _context())

    assert response.status_code == 404
    assert response.data["error"]["code"] == "NOT_FOUND"


def test_throttled_maps_to_429() -> None:
    response = handler(exceptions.Throttled(wait=30), _context())

    assert response.status_code == 429
    assert response.data["error"]["code"] == "RATE_LIMITED"


def test_validation_error_with_list_detail_maps_to_400_with_errors_key() -> None:
    exc = exceptions.ValidationError(["Erro genérico de validação."])

    response = handler(exc, _context())

    assert response.status_code == 400
    assert response.data["error"]["details"] == {"errors": ["Erro genérico de validação."]}


def test_unmapped_exception_maps_to_500() -> None:
    response = handler(ValueError("boom"), _context())

    assert response.status_code == 500
    assert response.data == {
        "error": {
            "code": "INTERNAL_ERROR",
            "message": "Erro interno do servidor.",
            "details": {},
        }
    }
