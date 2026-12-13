from django.core.management.base import BaseCommand

from funds.catalog import FUNDS
from funds.ishares import update_funds
from funds.models import Fund


class Command(BaseCommand):
    help = "Relit chez iShares la composition (pays, secteurs) des indices suivis par les ETF : page Strategy."

    def add_arguments(self, parser):
        parser.add_argument("--force", action="store_true", help="relit même une composition lue il y a moins de 10 minutes")

    def handle(self, *args, **options):
        update = update_funds(force=options["force"])
        for key in FUNDS:
            if key in update.errors:
                self.stderr.write(self.style.WARNING(f"{key} : {update.errors[key]} (la composition en base reste utilisée)"))
            elif key in update.updated:
                fund = Fund.objects.get(key=key)
                self.stdout.write(f"{key} : {fund.holdings} actions, au {fund.as_of}")
            else:
                self.stdout.write(f"{key} : déjà à jour")
