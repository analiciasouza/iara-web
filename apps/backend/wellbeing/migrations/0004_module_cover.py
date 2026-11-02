from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("wellbeing", "0003_module_external_link"),
    ]

    operations = [
        migrations.AddField(
            model_name="wellbeingmodule",
            name="cover",
            field=models.FileField(blank=True, upload_to="wellbeing/covers/%Y/%m/"),
        ),
    ]
