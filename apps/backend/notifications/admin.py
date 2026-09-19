from django.contrib import admin

from .models import PushDevice


@admin.register(PushDevice)
class PushDeviceAdmin(admin.ModelAdmin):
    list_display = ["user", "platform", "is_active", "created_at"]
    search_fields = ["expo_token", "user__email"]
