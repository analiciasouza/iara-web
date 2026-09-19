from rest_framework.routers import DefaultRouter

from .viewsets import ActivityViewSet, LessonViewSet

router = DefaultRouter()
router.register("lessons", LessonViewSet, basename="lesson")
router.register("activities", ActivityViewSet, basename="activity")

urlpatterns = router.urls
