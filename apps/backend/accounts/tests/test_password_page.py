import pytest
from django.contrib.auth.tokens import default_token_generator
from django.test import Client
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken
from rest_framework_simplejwt.tokens import RefreshToken

from accounts import services

from .factories import UserFactory

NEW_PASSWORD = "Nova-senha-1"

pytestmark = pytest.mark.django_db


def page_url(user, token: str | None = None) -> str:
    uid = urlsafe_base64_encode(force_bytes(user.pk))
    token = token or default_token_generator.make_token(user)
    return f"/password/new/?uid={uid}&token={token}"


def submit(
    url: str,
    new_password: str = NEW_PASSWORD,
    confirm: str | None = None,
    csrf_from: str | None = None,
    origin: str | None = None,
):
    """Abre a página e envia o formulário com o token CSRF, como o navegador faz.

    `csrf_from`: página de onde tirar o token quando `url` não mostra o formulário.
    `origin`: header `Origin` do POST. O `Client` não envia nenhum; o navegador sempre envia.
    """
    client = Client(enforce_csrf_checks=True)
    page = client.get(csrf_from or url)
    csrf = page.cookies["csrftoken"].value
    return client.post(
        url,
        {
            "csrfmiddlewaretoken": csrf,
            "new_password": new_password,
            "confirm_password": new_password if confirm is None else confirm,
        },
        **({"HTTP_ORIGIN": origin} if origin else {}),
    )


class TestPasswordPageGet:
    def test_valid_link_shows_the_form_with_the_owner(self) -> None:
        user = UserFactory(name="Ana Souza", email="ana@escola.com")

        response = Client().get(page_url(user))

        assert response.status_code == 200
        html = response.content.decode()
        assert "Olá, Ana Souza!" in html
        assert 'value="ana@escola.com"' in html
        assert 'name="new_password"' in html
        assert 'autocomplete="new-password"' in html
        assert 'aria-label="IARA"' in html

    def test_each_password_field_has_a_hidden_until_js_toggle(self) -> None:
        html = Client().get(page_url(UserFactory())).content.decode()

        assert 'aria-controls="id_new_password"' in html
        assert 'aria-label="Mostrar nova senha"' in html
        assert 'aria-controls="id_confirm_password"' in html
        assert 'aria-label="Mostrar confirmação da senha"' in html
        assert html.count('aria-pressed="false" hidden') == 2

    def test_token_never_leaks_by_referrer_or_cache(self) -> None:
        response = Client().get(page_url(UserFactory()))

        assert response["Referrer-Policy"] == "same-origin"
        assert response["Cache-Control"] == "no-store"
        assert response["X-Frame-Options"] == "DENY"

    @pytest.mark.parametrize(
        "query",
        ["", "?uid=x&token=y", "?uid=bm9wZQ&token=abc"],
    )
    def test_invalid_link_explains_how_to_get_a_new_one(self, query: str) -> None:
        response = Client().get(f"/password/new/{query}")

        assert response.status_code == 200
        html = response.content.decode()
        assert "Link inválido ou expirado" in html
        assert "Esqueceu a senha?" in html
        assert 'name="new_password"' not in html

    def test_inactive_user_link_is_invalid(self) -> None:
        user = UserFactory(is_active=False)

        response = Client().get(page_url(user))

        assert "Link inválido ou expirado" in response.content.decode()

    def test_wrong_token_is_invalid(self) -> None:
        response = Client().get(page_url(UserFactory(), token="token-errado"))

        assert "Link inválido ou expirado" in response.content.decode()


class TestPasswordPagePost:
    def test_sets_the_password_and_revokes_sessions(self) -> None:
        user = UserFactory()
        refresh = RefreshToken.for_user(user)

        response = submit(page_url(user))

        assert response.status_code == 200
        assert "Senha definida" in response.content.decode()
        user.refresh_from_db()
        assert user.check_password(NEW_PASSWORD)
        assert BlacklistedToken.objects.filter(token__jti=refresh["jti"]).exists()

    def test_browser_post_with_same_site_origin_passes_csrf(self) -> None:
        user = UserFactory()

        response = submit(page_url(user), origin="http://testserver")

        assert response.status_code == 200
        user.refresh_from_db()
        assert user.check_password(NEW_PASSWORD)

    def test_null_origin_is_why_the_page_cannot_use_no_referrer(self) -> None:
        # É o `Origin` que o navegador manda sob `no-referrer`: recusado pelo CSRF.
        user = UserFactory(password="Senha-antiga-1")

        response = submit(page_url(user), origin="null")

        assert response.status_code == 403
        user.refresh_from_db()
        assert user.check_password("Senha-antiga-1")

    def test_link_works_only_once(self) -> None:
        user = UserFactory()
        url = page_url(user)
        submit(url)

        response = Client().get(url)

        assert "Link inválido ou expirado" in response.content.decode()

    def test_policy_errors_show_on_the_field_and_keep_the_password(self) -> None:
        user = UserFactory(password="Senha-antiga-1")

        response = submit(page_url(user), new_password="curta")

        assert response.status_code == 400
        html = response.content.decode()
        assert "A senha deve ter no mínimo 8 caracteres." in html
        assert "A senha deve ter pelo menos uma letra maiúscula." in html
        assert 'aria-invalid="true"' in html
        assert 'aria-describedby="new-password-hint new-password-errors"' in html
        user.refresh_from_db()
        assert user.check_password("Senha-antiga-1")

    def test_mismatched_confirmation_is_refused(self) -> None:
        user = UserFactory(password="Senha-antiga-1")

        response = submit(page_url(user), confirm="Outra-senha-1")

        assert response.status_code == 400
        assert "As senhas não conferem." in response.content.decode()
        user.refresh_from_db()
        assert user.check_password("Senha-antiga-1")

    def test_empty_fields_are_refused(self) -> None:
        response = submit(page_url(UserFactory()), new_password="", confirm="")

        assert response.status_code == 400
        html = response.content.decode()
        assert "Informe a nova senha." in html
        assert "Repita a nova senha." in html

    def test_invalid_link_on_post_sets_nothing(self) -> None:
        user = UserFactory(password="Senha-antiga-1")

        response = submit(page_url(user, token="token-errado"), csrf_from=page_url(UserFactory()))

        assert response.status_code == 400
        assert "Link inválido ou expirado" in response.content.decode()
        user.refresh_from_db()
        assert user.check_password("Senha-antiga-1")

    def test_link_used_between_opening_and_sending_shows_invalid(self, monkeypatch) -> None:
        user = UserFactory(password="Senha-antiga-1")

        def already_used(**kwargs):
            raise services.InvalidPasswordResetLinkError("Link inválido ou expirado.")

        monkeypatch.setattr(services, "confirm_password_reset", already_used)

        response = submit(page_url(user))

        assert response.status_code == 400
        assert "Link inválido ou expirado" in response.content.decode()

    def test_post_without_csrf_token_is_refused(self) -> None:
        user = UserFactory(password="Senha-antiga-1")

        response = Client(enforce_csrf_checks=True).post(
            page_url(user),
            {"new_password": NEW_PASSWORD, "confirm_password": NEW_PASSWORD},
        )

        assert response.status_code == 403
        user.refresh_from_db()
        assert user.check_password("Senha-antiga-1")


class TestPasswordLinkUser:
    def test_checks_without_spending_the_token(self) -> None:
        user = UserFactory()
        uid = urlsafe_base64_encode(force_bytes(user.pk))
        token = default_token_generator.make_token(user)

        assert services.password_link_user(uid=uid, token=token) == user
        assert services.password_link_user(uid=uid, token=token) == user
