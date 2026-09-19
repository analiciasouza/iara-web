from django.contrib import admin

from .models import WellbeingCategory, WellbeingMedia, WellbeingModule


class WellbeingMediaInline(admin.TabularInline):
    model = WellbeingMedia
    extra = 0


@admin.register(WellbeingCategory)
class WellbeingCategoryAdmin(admin.ModelAdmin):
    list_display = ["name", "position", "is_active"]
    search_fields = ["name"]


@admin.register(WellbeingModule)
class WellbeingModuleAdmin(admin.ModelAdmin):
    list_display = ["title", "category", "is_published", "position"]
    search_fields = ["title"]
    inlines = [WellbeingMediaInline]
