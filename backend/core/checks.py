"""Contrôles lancés par `manage.py check` et `migrate` (donc au démarrage du backend dans Docker)."""
import os

from django.core.checks import Warning, register


@register()
def picker_project_number(app_configs, **kwargs):
    """GOOGLE_CLOUD_PROJECT_NUMBER : le numéro du projet Google Cloud (chiffres), pas son ID (« overfolio-123456 »)."""
    from accounts.drive import client_project_number  # import différé : les apps ne sont pas encore prêtes

    value = os.getenv("GOOGLE_CLOUD_PROJECT_NUMBER", "").strip()
    client = client_project_number()
    if client and value and value != client:
        return [
            Warning(
                f"GOOGLE_CLOUD_PROJECT_NUMBER ({value}) n'est pas le projet du client OAuth ({client}) : {client} est utilisé "
                "pour le sélecteur de Google.",
                hint="Le sélecteur n'accorde l'accès à la feuille choisie qu'au projet du client OAuth. Corrige ou retire "
                "GOOGLE_CLOUD_PROJECT_NUMBER, et vérifie que la clé GOOGLE_PICKER_API_KEY vient du même projet.",
                id="overfolio.W005",
            )
        ]
    if client or not value or value.isdigit():
        return []
    return [
        Warning(
            "GOOGLE_CLOUD_PROJECT_NUMBER n'est pas un numéro : le mode « Sélectionner depuis ton Drive » est désactivé.",
            hint="Mets le « Numéro du projet » (que des chiffres) du tableau de bord Google Cloud, celui du client OAuth, "
            "pas l'ID du projet.",
            id="overfolio.W004",
        )
    ]


@register()
def allowed_emails_retired(app_configs, **kwargs):
    """ALLOWED_EMAILS n'est plus lu : ses adresses sont devenues des accès gratuits en base (migration accounts 0003)."""
    if not os.getenv("ALLOWED_EMAILS", "").strip():
        return []
    hint = "Retire la ligne du .env. Pour accorder ou retirer un accès : python manage.py access grant | revoke <adresse>."
    if "*" in os.getenv("ALLOWED_EMAILS", ""):
        hint = "« * » (tout compte Google) n'a pas été repris : accorde les accès un par un avec `manage.py access grant`. " + hint
    return [Warning("ALLOWED_EMAILS n'est plus lu : les droits sont en base (manage.py access).", hint=hint, id="overfolio.W001")]
