"""Páginas HTML servidas pelo backend, fora da API. Só a de definir senha, aberta pelo
link do e-mail de convite e de recuperação."""

from django.shortcuts import render
from django.views import View

from . import services
from .forms import SetPasswordForm

TEMPLATE = "accounts/password_set.html"


class PasswordSetPageView(View):
    """`GET/POST /password/new/?uid=&token=` — define a senha pelo navegador."""

    def get(self, request):
        user = self._link_user(request)
        return self._render(request, user=user, form=SetPasswordForm())

    def post(self, request):
        user = self._link_user(request)
        form = SetPasswordForm(request.POST)
        if user is None or not form.is_valid():
            return self._render(request, user=user, form=form, status=400)
        try:
            services.confirm_password_reset(
                uid=request.GET.get("uid", ""),
                token=request.GET.get("token", ""),
                new_password=form.cleaned_data["new_password"],
            )
        except services.InvalidPasswordResetLinkError:
            # Usado ou expirado entre abrir a página e enviar o formulário.
            return self._render(request, user=None, form=form, status=400)
        except services.PasswordPolicyError as exc:
            for message in exc.messages:
                form.add_error("new_password", message)
            return self._render(request, user=user, form=form, status=400)
        return self._render(request, user=user, form=None, done=True)

    @staticmethod
    def _link_user(request):
        return services.password_link_user(
            uid=request.GET.get("uid", ""), token=request.GET.get("token", "")
        )

    @staticmethod
    def _render(request, *, user, form, status=200, done=False):
        response = render(
            request,
            TEMPLATE,
            {"user_for_link": user, "form": form, "done": done},
            status=status,
        )
        # O token está na URL: nada de mandá-lo a outro site nem de guardar a página.
        # Não usar `no-referrer`: o navegador passa a enviar `Origin: null` e o CSRF recusa o POST.
        response["Referrer-Policy"] = "same-origin"
        response["Cache-Control"] = "no-store"
        return response
