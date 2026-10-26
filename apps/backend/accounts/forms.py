from django import forms


class SetPasswordForm(forms.Form):
    """Formulário da página web de definir senha. A política de senha fica no service."""

    new_password = forms.CharField(
        label="Nova senha", strip=False, error_messages={"required": "Informe a nova senha."}
    )
    confirm_password = forms.CharField(
        label="Confirme a nova senha",
        strip=False,
        error_messages={"required": "Repita a nova senha."},
    )

    def clean(self):
        cleaned = super().clean()
        new_password = cleaned.get("new_password")
        confirm_password = cleaned.get("confirm_password")
        if new_password and confirm_password and new_password != confirm_password:
            self.add_error("confirm_password", "As senhas não conferem.")
        return cleaned
