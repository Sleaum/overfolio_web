# Actifs en courbes de « Patrimoine par devise » (bitcoin, or, maïs, Big Mac, Brent), gardés sur le profil

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("profiles", "0015_estate"),
    ]

    operations = [
        migrations.AddField(
            model_name="profile",
            name="chart_assets",
            field=models.JSONField(blank=True, default=None, null=True),
        ),
    ]
