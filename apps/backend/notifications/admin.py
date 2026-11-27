from django.contrib import admin

from .models import Notification, PushDevice


@admin.register(PushDevice)
class PushDeviceAdmin(admin.ModelAdmin):
    list_display = ["user", "platform", "is_active", "created_at"]
    search_fields = ["expo_token", "user__email"]


@admin.register(Notification)
class NotificationAdmin(admin.ModelAdmin):
    list_display = ["user", "kind", "title", "created_at"]
    list_filter = ["kind"]
    search_fields = ["user__email", "title"]
