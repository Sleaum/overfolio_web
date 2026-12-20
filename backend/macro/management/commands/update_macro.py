from django.core.management.base import BaseCommand

from macro.sources import JOBS
from macro.update import update_macro


class Command(BaseCommand):
    help = "Relit les indicateurs macroéconomiques de la rubrique Macro (OCDE, BRI…)."

    def add_arguments(self, parser):
        parser.add_argument("--force", action="store_true", help="interroge les sources même si elles ont été lues aujourd'hui")

    def handle(self, *args, **options):
        update = update_macro(force=options["force"])
        for name in JOBS:
            if name in update.errors:
                self.stderr.write(self.style.WARNING(f"{name} : {update.errors[name]} (les valeurs en base restent utilisées)"))
            else:
                self.stdout.write(f"{name} : {update.added.get(name, 0)} valeurs")
