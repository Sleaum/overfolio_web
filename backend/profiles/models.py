from django.conf import settings
from django.db import models


class Profile(models.Model):
    """
    Réglages d'une personne, gardés en base (couleurs des types d'actifs, mode clair ou sombre, devises, cible…).

    Un profil par compte connecté, créé à la création du compte ou au premier appel (`current_profile` dans
    services.py). Un profil sans utilisateur (`user` vide) vient d'une ancienne installation : `delete_site_data`.
    """

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name="profile",
    )
    # Couleur choisie par type d'actif : {"crypto": "#f9ab00", …} (type en minuscules)
    asset_colors = models.JSONField(default=dict, blank=True)
    # Mode clair ou sombre choisi avec le bouton de l'en-tête ; vide = suivre le réglage du système
    theme = models.CharField(max_length=10, blank=True, default="", choices=[("light", "clair"), ("dark", "sombre")])
    # Devises affichées dans « Patrimoine par devise » : ["EUR", "USD"…] ; vide = toutes celles disponibles
    chart_currencies = models.JSONField(default=list, blank=True)
    # Actifs montrés en courbes dans « Patrimoine par devise » : ["bitcoin", "gold"…] (frontend/src/lib/chartAssets.js).
    # null = pas encore choisis : bitcoin et or ; [] = aucun
    chart_assets = models.JSONField(null=True, blank=True, default=None)
    # Devise d'affichage des pages Charts et Plan (menu de l'en-tête) : code ISO ; vide = euro.
    # Gardée ici pour un compte connecté ; un visiteur la garde dans son navigateur (lib/preferences.js).
    display_currency = models.CharField(max_length=3, blank=True, default="")
    # Périodes de la page Volatility, en mois : [1, 3, 12…] ; vide = 1 mois, 3 mois et 1 an.
    # Gardées ici pour un compte connecté ; un visiteur les garde dans son navigateur (lib/preferences.js).
    volatility_months = models.JSONField(default=list, blank=True)
    # Périodes du graphique « Variation par sous-type » de Snapshot, en jours : [30, 90, 365…] ; vide = défaut
    performance_days = models.JSONField(default=list, blank=True)
    # Date de départ de « Depuis une date » de Snapshot (AAAA-MM-JJ) ; vide = aucune. Gardée ici pour un compte connecté ;
    # un visiteur la garde dans son navigateur (lib/preferences.js)
    snapshot_since = models.CharField(max_length=10, blank=True, default="")
    # Cible de la page Plan > Allocation : {"year": 2040, "basis": "types" ou "classes", "types": {type: %},
    # "classes": {classe: %}, "monthly": versement mensuel, "monthlyEnd": dernière année des versements, "rate": intérêt
    # composé moyen en % par an, "withdrawal": retrait par an, "withdrawalStart": première année des retraits,
    # "withdrawalGrowth": hausse des retraits en % par an} (chaque valeur peut être null) ; vide = rien de réglé.
    # Validée par _clean_target (views.py).
    model_target = models.JSONField(default=dict, blank=True)
    # Sous-types de patrimoine d'usage (résidence, voiture…) : ["Residence", "Vehicle"] (valeurs de la colonne Sub Asset,
    # sans tenir compte des majuscules). Mis à part du patrimoine financier sur Snapshot, et hors de l'écart à la cible
    # et de Plan > Allocation. null = pas encore choisis : le site prend sa liste par défaut (lib/usageWealth.js) ;
    # [] = aucun. Validés par _clean_usage (views.py).
    usage_subtypes = models.JSONField(null=True, blank=True, default=None)
    # Ton plan, un seul pour tout le site (bandeau « Ton plan » de Plan) : {"monthly": versement mensuel, "monthlyGrowth": sa hausse en % par an en plus de l'inflation (null = 0), "rate": rendement moyen en % par an,
    # "inflation": % par an (null = 2), "withdrawalRate": taux de retrait en % (d'autrefois, plus lu), "start": patrimoine de départ
    # (null = ton patrimoine financier net, lu dans la feuille), "source": portefeuille testé ("today", "target" ou
    # "model:<clé>"), "currency": devise des montants ; "amount", "date" et "solve" : objectif d'autrefois, plus lu} (chaque valeur peut manquer ou être null) ; vide = rien de réglé (frontend/src/lib/plan.js).
    # Validé par _clean_goal (views.py).
    goal = models.JSONField(default=dict, blank=True)
    # Tes décisions pour l'année suivante, notées sur la page Annual review : {"2025": "texte"} (une note par année du
    # bilan) ; vide = aucune. Validées par _clean_annual_notes (views.py).
    annual_notes = models.JSONField(default=dict, blank=True)
    # Réglages de Plan > FIRE : {"expenses": dépenses annuelles (null = celles de l'onglet budget), "withdrawalRate" et
    # "inflation" (anciens : désormais dans `goal`, lus en secours), "birthYear": année de naissance, "pensionAge":
    # âge de la retraite (null = 64), "partTime": revenu mensuel d'un temps partiel (Barista FIRE), "pension": pension
    # mensuelle estimée (pont jusqu'à la retraite), "pensions": {"64": montant mensuel} (retraite selon l'âge de
    # départ), "pensionStart": "AAAA-MM", "pensionYield": % par an, "pensionHorizon": âge de fin, "pensionHidden": âges
    # décochés sur le graphique} ; chaque valeur peut
    # manquer ou être null. Validé par _clean_fire (views.py).
    fire = models.JSONField(default=dict, blank=True)
    # Réglages de Plan > Estate (la transmission de ton patrimoine) : ta famille, et ce que chaque étape de la page
    # ajoute. Schéma et validation : estate.py (ESTATE_SCHEMA, le même que frontend/src/lib/estateSettings.js).
    estate = models.JSONField(default=dict, blank=True)
    # Hypothèses de marché de Plan > Your plan, seules les valeurs changées : {"assets": {type: {"mu"?, "fees"?}},
    # "subs": {type: {sous-type: {"mu"?, "fees"?}}}} en % par an ; vide = les valeurs proposées (frontend/src/lib/market.js).
    # Validées par _clean_market (views.py).
    market = models.JSONField(default=dict, blank=True)
    # Page Taxes : pays, revenus et situation par année (cases de la déclaration), baisses de quantité qui ne sont pas des
    # ventes. Schéma et validation : taxes.py (le même que frontend/src/lib/taxSettings.js).
    taxes = models.JSONField(default=dict, blank=True)
    # Bouton Privacy (montants masqués), dans le menu du compte : gardé ici pour un compte connecté ; un visiteur le
    # garde dans son navigateur (lib/preferences.js)
    privacy = models.BooleanField(default=False)
    # Langue du site (fr, en, th), dans le menu du compte ; vide = langue du navigateur. Gardée ici pour un compte
    # connecté ; un visiteur la garde dans son navigateur (lib/preferences.js)
    language = models.CharField(max_length=5, blank=True, default="")
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "profil"
        verbose_name_plural = "profils"

    def __str__(self):
        return f"Profil de {self.user}" if self.user_id else "Profil sans compte (ancienne installation)"
