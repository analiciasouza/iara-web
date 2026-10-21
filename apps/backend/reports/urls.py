from django.urls import path

from .views import DailySummaryView, SummaryView

urlpatterns = [
    path("summary/", SummaryView.as_view(), name="reports-summary"),
    path("daily-summary/", DailySummaryView.as_view(), name="reports-daily-summary"),
]
