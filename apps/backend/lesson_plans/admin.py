from django.contrib import admin

from .models import LessonPlan, LessonPlanGeneration


class LessonPlanGenerationInline(admin.TabularInline):
    model = LessonPlanGeneration
    fk_name = "lesson_plan"
    extra = 0
    fields = ["version", "status", "feedback", "feedback_at", "refinement_instructions"]
    readonly_fields = fields
    can_delete = False


@admin.register(LessonPlan)
class LessonPlanAdmin(admin.ModelAdmin):
    list_display = ["teacher", "title", "status", "created_at"]
    search_fields = ["title", "subject"]
    inlines = [LessonPlanGenerationInline]
