# Réglages de la page Models > FIRE (dépenses, taux de retrait, inflation, âge, temps partiel), gardés sur le profil

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("profiles", "0013_notes_annuelles"),
    ]

    operations = [
        migrations.AddField(
            model_name="profile",
            name="fire",
            field=models.JSONField(blank=True, default=dict),
        ),
    ]
