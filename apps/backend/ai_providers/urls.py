from rest_framework.routers import DefaultRouter

from .viewsets import AIProviderViewSet

router = DefaultRouter()
router.register("providers", AIProviderViewSet, basename="ai-provider")

urlpatterns = router.urls
