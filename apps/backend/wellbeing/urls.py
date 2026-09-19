from rest_framework.routers import DefaultRouter

from .viewsets import WellbeingCategoryViewSet, WellbeingModuleViewSet

router = DefaultRouter()
router.register("categories", WellbeingCategoryViewSet, basename="wellbeing-category")
router.register("modules", WellbeingModuleViewSet, basename="wellbeing-module")

urlpatterns = router.urls
