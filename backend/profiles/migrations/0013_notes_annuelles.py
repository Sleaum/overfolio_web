# Tes décisions pour l'année suivante (page Annual review), une note par année, gardées sur le profil

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("profiles", "0012_objectif"),
    ]

    operations = [
        migrations.AddField(
            model_name="profile",
            name="annual_notes",
            field=models.JSONField(blank=True, default=dict),
        ),
    ]
