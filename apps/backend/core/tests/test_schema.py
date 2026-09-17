import pytest
from rest_framework.test import APIClient

pytestmark = pytest.mark.django_db


def test_schema_endpoint_is_public_and_returns_openapi() -> None:
    client = APIClient()

    response = client.get("/api/v1/schema/")

    assert response.status_code == 200
    assert response["Content-Type"].startswith("application/vnd.oai.openapi")
