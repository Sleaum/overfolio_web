# Ton objectif (montant, date, versement, rendement) gardé sur le profil : un seul pour tout le site

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("profiles", "0011_patrimoine_usage"),
    ]

    operations = [
        migrations.AddField(
            model_name="profile",
            name="goal",
            field=models.JSONField(blank=True, default=dict),
        ),
    ]
