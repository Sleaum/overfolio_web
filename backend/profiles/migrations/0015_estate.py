# Réglages de la page Models > Estate (la transmission de ton patrimoine), gardés sur le profil

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("profiles", "0014_fire"),
    ]

    operations = [
        migrations.AddField(
            model_name="profile",
            name="estate",
            field=models.JSONField(blank=True, default=dict),
        ),
    ]
