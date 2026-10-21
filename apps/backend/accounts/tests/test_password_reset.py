import smtplib
from urllib.parse import parse_qs, urlsplit

import pytest
from django.contrib.auth.tokens import default_token_generator
from django.core import mail
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken
from rest_framework_simplejwt.tokens import RefreshToken

from accounts import services, tasks
from accounts.models import User

from .factories import InstitutionFactory, UserFactory

NEW_PASSWORD = "Nova-senha-1"

pytestmark = pytest.mark.django_db


@pytest.fixture
def enqueued(monkeypatch) -> list[tuple[str, str]]:
    calls: list[tuple[str, str]] = []
    monkeypatch.setattr(
        tasks.send_password_email_task,
        "delay",
        lambda user_id, kind: calls.append((user_id, kind)),
    )
    return calls


def uid_for(user: User) -> str:
    return urlsafe_base64_encode(force_bytes(user.pk))


def link_params(body: str) -> dict[str, str]:
    link = next(line for line in body.splitlines() if line.startswith("iara://"))
    return {key: values[0] for key, values in parse_qs(urlsplit(link).query).items()}


class TestTeacherInvite:
    def test_new_teacher_has_no_usable_password_and_gets_the_invite(
        self, django_capture_on_commit_callbacks, enqueued
    ) -> None:
        with django_capture_on_commit_callbacks(execute=True):
            teacher = services.create_teacher(email="Ana@Escola.com", name="Ana")

        teacher.refresh_from_db()
        assert teacher.has_usable_password() is False
        assert enqueued == [(str(teacher.pk), services.PASSWORD_EMAIL_INVITE)]

    def test_invite_waits_for_the_commit(
        self, django_capture_on_commit_callbacks, enqueued
    ) -> None:
        with django_capture_on_commit_callbacks() as callbacks:
            services.create_teacher(email="ana@escola.com", name="Ana")

        assert enqueued == []
        assert len(callbacks) == 1

    def test_existing_teacher_keeps_password_and_gets_no_invite(
        self, django_capture_on_commit_callbacks, enqueued
    ) -> None:
        existing = UserFactory(email="ana@escola.com", password="Senha-forte-1")

        with django_capture_on_commit_callbacks(execute=True):
            services.create_teacher(email="ana@escola.com", name="Ana")

        existing.refresh_from_db()
        assert existing.check_password("Senha-forte-1")
        assert enqueued == []

    def test_membership_with_new_email_invites_the_teacher(
        self, django_capture_on_commit_callbacks, enqueued
    ) -> None:
        with django_capture_on_commit_callbacks(execute=True):
            membership = services.create_membership(
                email="novo@escola.com", name="Novo", institution=InstitutionFactory()
            )

        assert membership.user.has_usable_password() is False
        assert enqueued == [(str(membership.user.pk), services.PASSWORD_EMAIL_INVITE)]

    def test_membership_with_existing_email_sends_nothing(
        self, django_capture_on_commit_callbacks, enqueued
    ) -> None:
        UserFactory(email="ana@escola.com")

        with django_capture_on_commit_callbacks(execute=True):
            services.create_membership(
                email="ana@escola.com", name="Ana", institution=InstitutionFactory()
            )

        assert enqueued == []


class TestRequestPasswordReset:
    def test_enqueues_the_reset_email_for_an_active_account(
        self, django_capture_on_commit_callbacks, enqueued
    ) -> None:
        user = UserFactory(email="ana@escola.com")

        with django_capture_on_commit_callbacks(execute=True):
            services.request_password_reset(email="  Ana@Escola.com ")

        assert enqueued == [(str(user.pk), services.PASSWORD_EMAIL_RESET)]

    def test_unknown_email_sends_nothing(
        self, django_capture_on_commit_callbacks, enqueued
    ) -> None:
        with django_capture_on_commit_callbacks(execute=True):
            services.request_password_reset(email="ninguem@escola.com")

        assert enqueued == []

    def test_inactive_account_sends_nothing(
        self, django_capture_on_commit_callbacks, enqueued
    ) -> None:
        UserFactory(email="ana@escola.com", is_active=False)

        with django_capture_on_commit_callbacks(execute=True):
            services.request_password_reset(email="ana@escola.com")

        assert enqueued == []


class TestSendPasswordEmail:
    def test_reset_email_carries_a_link_that_confirms_the_reset(self) -> None:
        user = UserFactory(email="ana@escola.com", name="Ana")

        services.send_password_email(user_id=str(user.pk), kind=services.PASSWORD_EMAIL_RESET)

        assert len(mail.outbox) == 1
        message = mail.outbox[0]
        assert message.to == ["ana@escola.com"]
        assert message.subject == "IARA: redefinição de senha"
        assert "Olá, Ana!" in message.body
        assert "72 horas" in message.body
        params = link_params(message.body)
        services.confirm_password_reset(new_password=NEW_PASSWORD, **params)
        user.refresh_from_db()
        assert user.check_password(NEW_PASSWORD)

    def test_invite_email_has_its_own_subject_and_text(self) -> None:
        user = UserFactory(name="Ana")

        services.send_password_email(user_id=str(user.pk), kind=services.PASSWORD_EMAIL_INVITE)

        assert mail.outbox[0].subject == "Bem-vindo ao IARA: defina sua senha"
        assert "Sua conta no IARA foi criada" in mail.outbox[0].body

    def test_link_and_name_are_not_html_escaped(self) -> None:
        user = UserFactory(name="Joana D'Arc")

        services.send_password_email(user_id=str(user.pk), kind=services.PASSWORD_EMAIL_RESET)

        body = mail.outbox[0].body
        assert "Joana D'Arc" in body
        assert "&amp;" not in body

    def test_inactive_or_missing_user_gets_no_email(self) -> None:
        inactive = UserFactory(is_active=False)

        services.send_password_email(user_id=str(inactive.pk), kind=services.PASSWORD_EMAIL_RESET)
        services.send_password_email(
            user_id="00000000-0000-0000-0000-000000000000", kind=services.PASSWORD_EMAIL_RESET
        )

        assert mail.outbox == []

    @pytest.mark.parametrize(
        "error",
        [
            smtplib.SMTPServerDisconnected("caiu"),
            smtplib.SMTPConnectError(421, "ocupado"),
            smtplib.SMTPResponseException(451, "tente depois"),
            ConnectionRefusedError("sem rota"),
            TimeoutError("demorou"),
        ],
    )
    def test_temporary_failure_is_raised_for_retry(self, monkeypatch, error) -> None:
        user = UserFactory()
        monkeypatch.setattr(services, "send_mail", _raiser(error))

        with pytest.raises(services.PasswordEmailTemporaryError):
            services.send_password_email(user_id=str(user.pk), kind=services.PASSWORD_EMAIL_RESET)

    @pytest.mark.parametrize(
        "error",
        [
            smtplib.SMTPRecipientsRefused({"x@y.com": (550, b"nao existe")}),
            smtplib.SMTPAuthenticationError(535, "credencial"),
            smtplib.SMTPResponseException(550, "recusado"),
        ],
    )
    def test_permanent_failure_is_logged_and_not_retried(self, monkeypatch, caplog, error) -> None:
        user = UserFactory()
        monkeypatch.setattr(services, "send_mail", _raiser(error))

        services.send_password_email(user_id=str(user.pk), kind=services.PASSWORD_EMAIL_RESET)

        assert "E-mail de senha não enviado" in caplog.text


def _raiser(error: Exception):
    def send_mail(*args, **kwargs):
        raise error

    return send_mail


class TestConfirmPasswordReset:
    def test_sets_the_password_and_revokes_open_sessions(self) -> None:
        user = UserFactory()
        refresh = RefreshToken.for_user(user)
        token = default_token_generator.make_token(user)

        services.confirm_password_reset(uid=uid_for(user), token=token, new_password=NEW_PASSWORD)

        user.refresh_from_db()
        assert user.check_password(NEW_PASSWORD)
        assert BlacklistedToken.objects.filter(token__jti=refresh["jti"]).exists()

    def test_invited_teacher_defines_the_first_password(self, enqueued) -> None:
        teacher = services.create_teacher(email="ana@escola.com", name="Ana")
        token = default_token_generator.make_token(teacher)

        services.confirm_password_reset(
            uid=uid_for(teacher), token=token, new_password=NEW_PASSWORD
        )

        teacher.refresh_from_db()
        assert teacher.check_password(NEW_PASSWORD)

    def test_link_works_only_once(self) -> None:
        user = UserFactory()
        token = default_token_generator.make_token(user)
        services.confirm_password_reset(uid=uid_for(user), token=token, new_password=NEW_PASSWORD)

        with pytest.raises(services.InvalidPasswordResetLinkError):
            services.confirm_password_reset(
                uid=uid_for(user), token=token, new_password="Outra-senha-2"
            )

    @pytest.mark.parametrize(
        "uid",
        [
            "nao-e-base64!",
            urlsafe_base64_encode(b"nao-e-uuid"),
            urlsafe_base64_encode(b"00000000-0000-0000-0000-000000000000"),
        ],
    )
    def test_invalid_uid_is_an_invalid_link(self, uid) -> None:
        with pytest.raises(services.InvalidPasswordResetLinkError):
            services.confirm_password_reset(uid=uid, token="x", new_password=NEW_PASSWORD)

    def test_wrong_token_is_an_invalid_link(self) -> None:
        user = UserFactory()

        with pytest.raises(services.InvalidPasswordResetLinkError):
            services.confirm_password_reset(
                uid=uid_for(user), token="token-errado", new_password=NEW_PASSWORD
            )

    def test_inactive_account_is_an_invalid_link(self) -> None:
        user = UserFactory(is_active=False)
        token = default_token_generator.make_token(user)

        with pytest.raises(services.InvalidPasswordResetLinkError):
            services.confirm_password_reset(
                uid=uid_for(user), token=token, new_password=NEW_PASSWORD
            )

    def test_password_outside_the_policy_keeps_the_old_one(self) -> None:
        user = UserFactory(password="Senha-forte-1")
        token = default_token_generator.make_token(user)

        with pytest.raises(services.PasswordPolicyError) as exc_info:
            services.confirm_password_reset(uid=uid_for(user), token=token, new_password="curta")

        assert "A senha deve ter no mínimo 8 caracteres." in exc_info.value.messages
        user.refresh_from_db()
        assert user.check_password("Senha-forte-1")


class TestSendPasswordEmailTask:
    def test_delegates_to_the_service(self, monkeypatch) -> None:
        calls = []
        monkeypatch.setattr(services, "send_password_email", lambda **kwargs: calls.append(kwargs))

        tasks.send_password_email_task("abc", services.PASSWORD_EMAIL_RESET)

        assert calls == [{"user_id": "abc", "kind": services.PASSWORD_EMAIL_RESET}]
