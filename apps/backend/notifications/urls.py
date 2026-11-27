from django.urls import path
from rest_framework.routers import SimpleRouter

from .viewsets import NotificationViewSet, PushDeviceViewSet

# `SimpleRouter`: a raiz `/notifications/` é a lista do sino, não a página de rotas do
# `DefaultRouter`.
router = SimpleRouter()
router.register("devices", PushDeviceViewSet, basename="push-device")

urlpatterns = [
    path("", NotificationViewSet.as_view({"get": "list"}), name="notification-list"),
    *router.urls,
]
