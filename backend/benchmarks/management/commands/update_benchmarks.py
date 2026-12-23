from django.core.management.base import BaseCommand

from benchmarks.assets import update_assets
from benchmarks.yahoo import update_benchmarks


class Command(BaseCommand):
    help = (
        "Ajoute les cours manquants des ETF de comparaison de Performance et des actifs de « Patrimoine par devise » "
        "(Yahoo Finance ; The Economist pour le Big Mac)."
    )

    def add_arguments(self, parser):
        parser.add_argument("--force", action="store_true", help="interroge les sources même si les cours semblent à jour")

    def handle(self, *args, **options):
        for update in (update_benchmarks(force=options["force"]), update_assets(force=options["force"])):
            for symbol, code in update.errors.items():
                self.stderr.write(self.style.WARNING(f"{symbol} : {code} (les cours en base restent utilisés)"))
            for symbol, count in update.added.items():
                self.stdout.write(f"{symbol} : {count} cours ajoutés")
