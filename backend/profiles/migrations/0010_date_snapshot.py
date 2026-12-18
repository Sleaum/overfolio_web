# Date de départ de « Depuis une date » (Snapshot) gardée sur le profil d'un compte connecté

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("profiles", "0009_langue"),
    ]

    operations = [
        migrations.AddField(
            model_name="profile",
            name="snapshot_since",
            field=models.CharField(blank=True, default="", max_length=10),
        ),
    ]
