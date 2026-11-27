from django.urls import path

from .views import (
    DailySummaryView,
    LessonPlanReportExportView,
    LessonPlanReportView,
    SummaryView,
    TeacherUsageReportExportView,
    TeacherUsageReportView,
)

urlpatterns = [
    path("summary/", SummaryView.as_view(), name="reports-summary"),
    path("daily-summary/", DailySummaryView.as_view(), name="reports-daily-summary"),
    path("lesson-plans/", LessonPlanReportView.as_view(), name="reports-lesson-plans"),
    path(
        "lesson-plans/export/",
        LessonPlanReportExportView.as_view(),
        name="reports-lesson-plans-export",
    ),
    path("teachers/", TeacherUsageReportView.as_view(), name="reports-teachers"),
    path(
        "teachers/export/",
        TeacherUsageReportExportView.as_view(),
        name="reports-teachers-export",
    ),
]
