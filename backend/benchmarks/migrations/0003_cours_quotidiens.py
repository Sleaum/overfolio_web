from django.db import migrations


def forget_prices(apps, schema_editor):
    """
    Les historiques lus avec range=max n'avaient qu'un cours par mois : les cours de Yahoo sont oubliés pour être relus
    jour par jour à la prochaine visite (données publiques). Les prix du Big Mac, d'une autre source, restent.
    """
    apps.get_model("benchmarks", "BenchmarkPrice").objects.exclude(symbol__startswith="BIGMAC-").delete()


class Migration(migrations.Migration):
    dependencies = [("benchmarks", "0002_variation_du_jour")]

    operations = [migrations.RunPython(forget_prices, migrations.RunPython.noop)]
