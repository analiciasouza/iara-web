from django.db import migrations

# Campos que a versão 1 copia do plano: antes do versionamento, a saída ficava só nele.
_COPIED_FIELDS = [
    "status",
    "content",
    "error_message",
    "raw_response",
    "model_used",
    "prompt_version",
    "input_tokens",
    "output_tokens",
    "estimated_cost",
    "generated_at",
]


def create_first_generation(apps, schema_editor):
    LessonPlan = apps.get_model("lesson_plans", "LessonPlan")
    LessonPlanGeneration = apps.get_model("lesson_plans", "LessonPlanGeneration")
    LessonPlanGeneration.objects.bulk_create(
        LessonPlanGeneration(
            lesson_plan=lesson_plan,
            version=1,
            **{field: getattr(lesson_plan, field) for field in _COPIED_FIELDS},
        )
        for lesson_plan in LessonPlan.objects.filter(generations__isnull=True).iterator()
    )


class Migration(migrations.Migration):
    dependencies = [
        ("lesson_plans", "0002_lesson_plan_generation"),
    ]

    operations = [
        migrations.RunPython(create_first_generation, migrations.RunPython.noop),
    ]
