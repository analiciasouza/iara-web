from django.contrib import admin

from .models import Activity, Lesson


@admin.register(Lesson)
class LessonAdmin(admin.ModelAdmin):
    list_display = ["teacher", "title", "starts_at", "is_canceled"]
    search_fields = ["title", "subject"]


@admin.register(Activity)
class ActivityAdmin(admin.ModelAdmin):
    list_display = ["teacher", "title", "starts_at", "is_done"]
    search_fields = ["title"]
