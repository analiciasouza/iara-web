from django.contrib import admin

from .models import LessonPlan


@admin.register(LessonPlan)
class LessonPlanAdmin(admin.ModelAdmin):
    list_display = ["teacher", "title", "status", "created_at"]
    search_fields = ["title", "subject"]
