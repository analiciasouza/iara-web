from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView

from accounts.pages import PasswordSetPageView

urlpatterns = [
    path("admin/", admin.site.urls),
    # Página web, não API: é o destino do link do e-mail de senha (fora de `/api/v1/`).
    path("password/new/", PasswordSetPageView.as_view(), name="password_set_page"),
    path("api/v1/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/v1/", include("core.urls")),
    path("api/v1/", include("accounts.urls")),
    path("api/v1/", include("lesson_plans.urls")),
    path("api/v1/schedule/", include("schedule.urls")),
    path("api/v1/wellbeing/", include("wellbeing.urls")),
    path("api/v1/notifications/", include("notifications.urls")),
    path("api/v1/reports/", include("reports.urls")),
    path("api/v1/ai/", include("ai_providers.urls")),
]

# Em desenvolvimento o `runserver` não entrega os arquivos enviados sozinho: sem
# esta rota, a URL de `WellbeingMedia.file` responde 404 no app e no painel. Em
# produção quem serve a mídia é o storage, não o Django.
if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
