# Sous-types de patrimoine d'usage (résidence, voiture…) gardés sur le profil : Snapshot, écart à la cible, Target

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("profiles", "0010_date_snapshot"),
    ]

    operations = [
        migrations.AddField(
            model_name="profile",
            name="usage_subtypes",
            field=models.JSONField(blank=True, default=None, null=True),
        ),
    ]
