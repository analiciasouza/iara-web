from django import forms
from django.contrib import admin

from . import services
from .models import WellbeingCategory, WellbeingMedia, WellbeingModule


class WellbeingMediaInline(admin.TabularInline):
    model = WellbeingMedia
    extra = 0


@admin.register(WellbeingCategory)
class WellbeingCategoryAdmin(admin.ModelAdmin):
    list_display = ["name", "position", "is_active"]
    search_fields = ["name"]


class WellbeingModuleAdminForm(forms.ModelForm):
    """O Django admin salva direto no model; reaplica a regra do link do painel."""

    class Meta:
        model = WellbeingModule
        fields = [
            "category",
            "title",
            "summary",
            "body",
            "is_published",
            "position",
            "link_url",
            "link_title",
        ]

    def clean(self):
        cleaned_data = super().clean()
        try:
            services.validate_external_link(
                link_url=cleaned_data.get("link_url", ""),
                link_title=cleaned_data.get("link_title", ""),
            )
        except services.InvalidExternalLinkError as error:
            self.add_error(error.field, str(error))
        return cleaned_data


@admin.register(WellbeingModule)
class WellbeingModuleAdmin(admin.ModelAdmin):
    form = WellbeingModuleAdminForm
    list_display = ["title", "category", "is_published", "position"]
    search_fields = ["title"]
    inlines = [WellbeingMediaInline]
