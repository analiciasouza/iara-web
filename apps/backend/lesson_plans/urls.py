from rest_framework.routers import DefaultRouter

from .viewsets import LessonPlanViewSet

router = DefaultRouter()
router.register("lesson-plans", LessonPlanViewSet, basename="lesson-plan")

urlpatterns = router.urls
