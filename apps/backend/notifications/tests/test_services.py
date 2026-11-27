from datetime import timedelta

import pytest
from django.utils import timezone
from freezegun import freeze_time

from accounts.tests.factories import UserFactory
from lesson_plans.models import LessonPlan, PlanStatus
from lesson_plans.signals import generation_finished
from lesson_plans.tests.factories import LessonPlanFactory
from notifications import services
from notifications.models import Notification, NotificationKind, Platform, PushDevice
from notifications.tasks import scan_upcoming_activities_task
from schedule.tests.factories import ActivityFactory

from .factories import NotificationFactory, PushDeviceFactory

pytestmark = pytest.mark.django_db


def _spy_on_send_reminder(monkeypatch) -> list:
    """Substitui `services.send_reminder` por um espião que sempre aceita — usado para
    provar que a varredura nem chega a chamá-lo para atividades fora do escopo."""
    calls: list = []
    monkeypatch.setattr(
        services, "send_reminder", lambda activity: calls.append(activity) or True
    )
    return calls


class TestRegisterDevice:
    def test_creates_new_device(self) -> None:
        user = UserFactory()

        device = services.register_device(user=user, expo_token="tok-1", platform=Platform.IOS)

        assert device.user == user
        assert device.expo_token == "tok-1"
        assert device.is_active is True

    def test_migrating_token_between_users_does_not_duplicate(self) -> None:
        """Mesmo aparelho, dono novo: o token migra, não duplica linha (§4.6)."""
        first_owner = UserFactory()
        second_owner = UserFactory()
        services.register_device(
            user=first_owner, expo_token="shared-token", platform=Platform.ANDROID
        )

        device = services.register_device(
            user=second_owner, expo_token="shared-token", platform=Platform.IOS
        )

        assert PushDevice.objects.filter(expo_token="shared-token").count() == 1
        assert device.user == second_owner
        assert device.platform == Platform.IOS

    def test_reactivates_device_previously_deactivated(self) -> None:
        device = PushDeviceFactory(is_active=False)

        result = services.register_device(
            user=device.user, expo_token=device.expo_token, platform=device.platform
        )

        assert result.is_active is True


class TestDeactivateDevice:
    def test_deactivates_own_device(self) -> None:
        device = PushDeviceFactory(is_active=True)

        services.deactivate_device(user=device.user, device_id=device.id)

        device.refresh_from_db()
        assert device.is_active is False

    def test_raises_not_found_for_device_of_another_user(self) -> None:
        device = PushDeviceFactory()
        intruder = UserFactory()

        with pytest.raises(services.DeviceNotFoundError):
            services.deactivate_device(user=intruder, device_id=device.id)


class TestSendReminder:
    def test_returns_true_and_keeps_device_active_on_success(self, monkeypatch) -> None:
        activity = ActivityFactory()
        device = PushDeviceFactory(user=activity.teacher)
        monkeypatch.setattr(
            services.push,
            "send_push_messages",
            lambda messages: [services.push.PushResult(token=device.expo_token, accepted=True)],
        )

        result = services.send_reminder(activity)

        device.refresh_from_db()
        assert result is True
        assert device.is_active is True

    def test_sends_the_activity_id_for_the_app_deep_link(self, monkeypatch) -> None:
        activity = ActivityFactory()
        device = PushDeviceFactory(user=activity.teacher)
        sent = []
        monkeypatch.setattr(
            services.push,
            "send_push_messages",
            lambda messages: sent.extend(messages)
            or [services.push.PushResult(token=device.expo_token, accepted=True)],
        )

        services.send_reminder(activity)

        assert [message.data for message in sent] == [{"activity_id": str(activity.id)}]

    def test_device_not_registered_marks_device_inactive(self, monkeypatch) -> None:
        activity = ActivityFactory()
        device = PushDeviceFactory(user=activity.teacher)
        monkeypatch.setattr(
            services.push,
            "send_push_messages",
            lambda messages: [
                services.push.PushResult(
                    token=device.expo_token,
                    accepted=False,
                    error=services.push.DEVICE_NOT_REGISTERED,
                )
            ],
        )

        result = services.send_reminder(activity)

        device.refresh_from_db()
        assert result is False
        assert device.is_active is False

    def test_mixed_results_returns_true_when_at_least_one_device_accepts(self, monkeypatch) -> None:
        activity = ActivityFactory()
        accepted_device = PushDeviceFactory(user=activity.teacher)
        unregistered_device = PushDeviceFactory(user=activity.teacher)
        monkeypatch.setattr(
            services.push,
            "send_push_messages",
            lambda messages: [
                services.push.PushResult(token=accepted_device.expo_token, accepted=True),
                services.push.PushResult(
                    token=unregistered_device.expo_token,
                    accepted=False,
                    error=services.push.DEVICE_NOT_REGISTERED,
                ),
            ],
        )

        result = services.send_reminder(activity)

        unregistered_device.refresh_from_db()
        accepted_device.refresh_from_db()
        assert result is True
        assert unregistered_device.is_active is False
        assert accepted_device.is_active is True

    def test_teacher_without_active_device_does_not_call_push_and_returns_false(
        self, monkeypatch
    ) -> None:
        activity = ActivityFactory()
        calls = []
        monkeypatch.setattr(
            services.push, "send_push_messages", lambda messages: calls.append(messages) or []
        )

        result = services.send_reminder(activity)

        assert result is False
        assert calls == []


class TestScanUpcomingActivities:
    def test_sends_reminder_when_remind_time_has_arrived(self, monkeypatch) -> None:
        now = timezone.now()
        with freeze_time(now):
            activity = ActivityFactory(starts_at=now + timedelta(minutes=27))
            PushDeviceFactory(user=activity.teacher, is_active=True)
            monkeypatch.setattr(services, "send_reminder", lambda activity: True)

            sent = services.scan_upcoming_activities()

        activity.refresh_from_db()
        assert sent == 1
        assert activity.notified_at is not None
        notification = Notification.objects.get(user=activity.teacher)
        assert notification.kind == NotificationKind.ACTIVITY_REMINDER
        assert notification.title == "Lembrete de atividade"
        assert notification.message == activity.title

    def test_reminder_not_accepted_records_no_notification(self, monkeypatch) -> None:
        now = timezone.now()
        with freeze_time(now):
            activity = ActivityFactory(starts_at=now + timedelta(minutes=27))
            monkeypatch.setattr(services, "send_reminder", lambda activity: False)

            sent = services.scan_upcoming_activities()

        activity.refresh_from_db()
        assert sent == 0
        assert activity.notified_at is None
        assert not Notification.objects.exists()

    def test_sends_reminder_for_activity_created_after_its_remind_time(self, monkeypatch) -> None:
        now = timezone.now()
        calls = _spy_on_send_reminder(monkeypatch)
        with freeze_time(now):
            activity = ActivityFactory(starts_at=now + timedelta(minutes=10))

            sent = services.scan_upcoming_activities()

        assert sent == 1
        assert calls == [activity]

    def test_skips_activity_whose_remind_time_has_not_arrived(self, monkeypatch) -> None:
        now = timezone.now()
        calls = _spy_on_send_reminder(monkeypatch)
        with freeze_time(now):
            activity = ActivityFactory(starts_at=now + timedelta(minutes=31))

            sent = services.scan_upcoming_activities()

        activity.refresh_from_db()
        assert sent == 0
        assert activity.notified_at is None
        assert calls == []

    def test_skips_activity_that_already_started(self, monkeypatch) -> None:
        now = timezone.now()
        calls = _spy_on_send_reminder(monkeypatch)
        with freeze_time(now):
            ActivityFactory(starts_at=now - timedelta(minutes=1))

            sent = services.scan_upcoming_activities()

        assert sent == 0
        assert calls == []

    def test_long_lead_sends_reminder_days_before(self, monkeypatch) -> None:
        now = timezone.now()
        calls = _spy_on_send_reminder(monkeypatch)
        with freeze_time(now):
            due = ActivityFactory(
                starts_at=now + timedelta(days=6, hours=23), reminder_lead_minutes=10_080
            )
            ActivityFactory(
                starts_at=now + timedelta(days=7, hours=1), reminder_lead_minutes=10_080
            )

            sent = services.scan_upcoming_activities()

        assert sent == 1
        assert calls == [due]

    def test_skips_activity_with_reminder_off(self, monkeypatch) -> None:
        now = timezone.now()
        calls = _spy_on_send_reminder(monkeypatch)
        with freeze_time(now):
            activity = ActivityFactory(
                starts_at=now + timedelta(minutes=27), reminder_enabled=False
            )

            sent = services.scan_upcoming_activities()

        activity.refresh_from_db()
        assert sent == 0
        assert activity.notified_at is None
        assert calls == []

    def test_skips_activity_already_notified(self, monkeypatch) -> None:
        now = timezone.now()
        calls = _spy_on_send_reminder(monkeypatch)
        with freeze_time(now):
            ActivityFactory(starts_at=now + timedelta(minutes=27), notified_at=now)

            sent = services.scan_upcoming_activities()

        assert sent == 0
        assert calls == []

    def test_skips_activity_marked_done(self, monkeypatch) -> None:
        now = timezone.now()
        calls = _spy_on_send_reminder(monkeypatch)
        with freeze_time(now):
            ActivityFactory(starts_at=now + timedelta(minutes=27), is_done=True)

            sent = services.scan_upcoming_activities()

        assert sent == 0
        assert calls == []

    def test_does_not_mark_notified_at_when_send_reminder_returns_false(self, monkeypatch) -> None:
        now = timezone.now()
        monkeypatch.setattr(services, "send_reminder", lambda activity: False)
        with freeze_time(now):
            activity = ActivityFactory(starts_at=now + timedelta(minutes=27))

            sent = services.scan_upcoming_activities()

        activity.refresh_from_db()
        assert sent == 0
        assert activity.notified_at is None


class TestScanUpcomingActivitiesTask:
    def test_delegates_to_service(self, monkeypatch) -> None:
        monkeypatch.setattr(services, "scan_upcoming_activities", lambda: 3)

        result = scan_upcoming_activities_task.run()

        assert result == 3


class TestNotifyLessonPlanFinished:
    def test_completed_plan_records_ready_notification(self) -> None:
        lesson_plan = LessonPlanFactory(title="Frações", status=PlanStatus.COMPLETED)

        notification = services.notify_lesson_plan_finished(lesson_plan)

        assert notification.user == lesson_plan.teacher
        assert notification.kind == NotificationKind.LESSON_PLAN_COMPLETED
        assert notification.title == "Plano de aula pronto"
        assert notification.message == "Frações foi gerado e já pode ser consultado."

    def test_failed_plan_records_failure_notification(self) -> None:
        lesson_plan = LessonPlanFactory(title="Frações", status=PlanStatus.FAILED)

        notification = services.notify_lesson_plan_finished(lesson_plan)

        assert notification.kind == NotificationKind.LESSON_PLAN_FAILED
        assert notification.title == "Plano de aula não gerado"
        assert notification.message == "Não foi possível gerar Frações. Tente de novo."

    @pytest.mark.parametrize("status", [PlanStatus.PENDING, PlanStatus.PROCESSING])
    def test_unfinished_plan_records_nothing(self, status) -> None:
        lesson_plan = LessonPlanFactory(status=status)

        assert services.notify_lesson_plan_finished(lesson_plan) is None
        assert not Notification.objects.exists()

    def test_generation_finished_signal_records_notification(self) -> None:
        """O receiver está conectado: `lesson_plans` avisa, `notifications` grava."""
        lesson_plan = LessonPlanFactory(status=PlanStatus.COMPLETED)

        generation_finished.send(sender=LessonPlan, lesson_plan=lesson_plan)

        assert Notification.objects.get().kind == NotificationKind.LESSON_PLAN_COMPLETED


class TestListNotifications:
    def test_lists_only_the_users_own_newest_first(self) -> None:
        user = UserFactory()
        with freeze_time("2026-10-20 10:00"):
            older = NotificationFactory(user=user)
        with freeze_time("2026-10-21 10:00"):
            newer = NotificationFactory(user=user)
        NotificationFactory()

        assert list(services.list_notifications(user=user)) == [newer, older]
