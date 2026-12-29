from django.conf import settings
from django.core.management.base import BaseCommand

from legends.update import update_legends


class Command(BaseCommand):
    help = "Relit à la SEC les déclarations des investisseurs légendaires (page Explore > Allocation > Legends)."

    def add_arguments(self, parser):
        parser.add_argument("--force", action="store_true", help="interroge la SEC même si elle a été lue aujourd'hui")

    def handle(self, *args, **options):
        if not settings.SEC_CONTACT:
            self.stderr.write(self.style.WARNING("SEC_CONTACT est vide dans le .env : la SEC demande une adresse e-mail de contact, rien n'est lu."))
            return
        result = update_legends(force=options["force"], budget=None)
        for investor, outcome in result.items():
            if isinstance(outcome, str):
                self.stderr.write(self.style.WARNING(f"{investor} : {outcome} (les positions connues restent utilisées)"))
            else:
                self.stdout.write(f"{investor} : {outcome} trimestre(s) enregistré(s)" if outcome else f"{investor} : à jour")
        if not result:
            self.stdout.write("Déjà vérifié aujourd'hui (--force pour relire).")
