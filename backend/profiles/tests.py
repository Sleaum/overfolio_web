import json

from django.contrib.auth import get_user_model
from core.testing import SignedInTestCase

from .models import Profile
from .services import current_profile


class ProfileAssetColorsTests(SignedInTestCase):
    """Couleurs des types d'actifs : PUT /api/profile/ {"asset_colors": {type: couleur}}."""

    url = "/api/profile/"

    def put(self, data):
        return self.client.put(self.url, json.dumps(data), content_type="application/json")

    def test_empty_profile_is_created(self):
        body = self.client.get(self.url).json()
        self.assertEqual(body["asset_colors"], {})
        self.assertEqual(Profile.objects.count(), 1)

    def test_colors_are_saved_and_normalised(self):
        response = self.put({"asset_colors": {"Crypto": "#F9AB00", " fiat ": "#1e8e3e"}})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["asset_colors"], {"crypto": "#f9ab00", "fiat": "#1e8e3e"})
        self.assertEqual(self.client.get(self.url).json()["asset_colors"], {"crypto": "#f9ab00", "fiat": "#1e8e3e"})
        self.assertEqual(Profile.objects.count(), 1)

    def test_empty_object_resets(self):
        self.put({"asset_colors": {"crypto": "#f9ab00"}})
        self.assertEqual(self.put({"asset_colors": {}}).json()["asset_colors"], {})

    def test_invalid_colors_are_refused(self):
        for payload in (
            {"asset_colors": {"crypto": "red"}},
            {"asset_colors": {"crypto": "#f9ab0"}},
            {"asset_colors": {"": "#f9ab00"}},
            {"asset_colors": ["#f9ab00"]},
            {"asset_colors": {"x" * 101: "#f9ab00"}},
            {"asset_colors": None},
        ):
            response = self.put(payload)
            self.assertEqual(response.status_code, 400, payload)
            self.assertEqual(response.json()["code"], "invalid_asset_colors")

    def test_each_user_has_own_profile(self):
        """Chaque compte connecté a son propre profil, créé au premier appel."""
        alice = get_user_model().objects.create_user("alice")
        request = type("Request", (), {"user": alice})()
        mine = current_profile(request)
        self.assertEqual(mine.user, alice)
        self.assertEqual(current_profile(request).pk, mine.pk)
        self.assertNotEqual(current_profile(type("Request", (), {"user": self.user})()).pk, mine.pk)

    def test_without_session_the_profile_is_refused(self):
        self.client.logout()
        response = self.client.get(self.url)
        self.assertEqual((response.status_code, response.json()["code"]), (401, "login_required"))

    def test_colors_leave_other_settings_alone(self):
        self.client.put(self.url, json.dumps({"theme": "dark", "chart_currencies": ["THB"]}), content_type="application/json")
        body = self.put({"asset_colors": {"crypto": "#f9ab00"}}).json()
        self.assertEqual((body["theme"], body["chart_currencies"]), ("dark", ["THB"]))
        both = self.put({"asset_colors": {}, "display_currency": "USD"}).json()
        self.assertEqual((both["asset_colors"], both["display_currency"], both["theme"]), ({}, "USD", "dark"))

    def test_empty_body_is_still_a_theme_change(self):
        response = self.put({})
        self.assertEqual((response.status_code, response.json()["code"]), (400, "invalid_theme"))

class ChartCurrenciesTests(SignedInTestCase):
    url = "/api/profile/"

    def put(self, data):
        return self.client.put(self.url, json.dumps(data), content_type="application/json")

    def test_currencies_are_saved_without_touching_theme(self):
        self.put({"theme": "dark"})
        response = self.put({"chart_currencies": ["eur", "THB", "EUR", " usd "]})
        self.assertEqual(response.status_code, 200, response.content)
        body = response.json()
        self.assertEqual(body["chart_currencies"], ["EUR", "THB", "USD"])
        self.assertEqual(body["theme"], "dark")
        self.assertEqual(self.client.get(self.url).json()["chart_currencies"], ["EUR", "THB", "USD"])
        self.assertEqual(self.put({"chart_currencies": []}).json()["chart_currencies"], [])

    def test_invalid_currencies(self):
        for value in ("EUR", ["EURO"], [1], ["E1R"], ["EUR"] * 0 + [f"A{chr(65 + i % 26)}{chr(65 + i // 26)}" for i in range(41)]):
            response = self.put({"chart_currencies": value})
            self.assertEqual((response.status_code, response.json()["code"]), (400, "invalid_currencies"), value)


class ChartAssetsTests(SignedInTestCase):
    """Actifs de « Patrimoine par devise » : PUT /api/profile/ {"chart_assets": ["gold"]}."""

    url = "/api/profile/"

    def put(self, data):
        return self.client.put(self.url, json.dumps(data), content_type="application/json")

    def test_choice_none_and_default(self):
        self.put({"theme": "dark"})
        self.assertIsNone(self.client.get(self.url).json()["chart_assets"])  # ceux du site par défaut
        body = self.put({"chart_assets": ["gold", "corn", "gold"]}).json()
        self.assertEqual((body["chart_assets"], body["theme"]), (["gold", "corn"], "dark"))
        self.assertEqual(self.put({"chart_assets": []}).json()["chart_assets"], [])  # aucun
        self.assertIsNone(self.put({"chart_assets": None}).json()["chart_assets"])

    def test_invalid_assets(self):
        for value in ("gold", [1], ["Or fin"], [f"a{i}" for i in range(21)]):
            response = self.put({"chart_assets": value})
            self.assertEqual((response.status_code, response.json()["code"]), (400, "invalid_chart_assets"), value)


class DisplayCurrencyTests(SignedInTestCase):
    def put(self, body):
        return self.client.put("/api/profile/", json.dumps(body), content_type="application/json")

    def test_display_currency(self):
        self.assertEqual(self.client.get("/api/profile/").json()["display_currency"], "")
        self.put({"theme": "dark"})
        response = self.put({"display_currency": "thb"})
        self.assertEqual(response.status_code, 200)
        self.assertEqual((response.json()["display_currency"], response.json()["theme"]), ("THB", "dark"))  # le mode ne change pas
        self.assertEqual(self.put({"display_currency": ""}).json()["display_currency"], "")  # retour à l'euro
        for value in ("XYZ", "EURO", 12, None):
            response = self.put({"display_currency": value})
            self.assertEqual((response.status_code, response.json()["code"]), (400, "invalid_currency"))


class VolatilityMonthsTests(SignedInTestCase):
    def put(self, body):
        return self.client.put("/api/profile/", json.dumps(body), content_type="application/json")

    def test_volatility_months(self):
        self.assertEqual(self.client.get("/api/profile/").json()["volatility_months"], [])
        self.put({"theme": "dark", "display_currency": "THB"})
        response = self.put({"volatility_months": [12, 1, 6, 6]})
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual((body["volatility_months"], body["theme"], body["display_currency"]), ([1, 6, 12], "dark", "THB"))
        self.assertEqual(self.put({"volatility_months": []}).json()["volatility_months"], [])  # retour aux périodes par défaut
        for value in ([0], [241], ["3"], [1.5], [True], "1,3", list(range(1, 14))):
            response = self.put({"volatility_months": value})
            self.assertEqual((response.status_code, response.json()["code"]), (400, "invalid_volatility_months"), value)

    def test_performance_days(self):
        self.put({"volatility_months": [6]})
        body = self.put({"performance_days": [365, 30, 7]}).json()
        self.assertEqual((body["performance_days"], body["volatility_months"]), ([7, 30, 365], [6]))
        for value in ([0], [3651], list(range(1, 10)), ["30"]):
            response = self.put({"performance_days": value})
            self.assertEqual((response.status_code, response.json()["code"]), (400, "invalid_performance_days"), value)


class ModelTargetTests(SignedInTestCase):
    """Cible de Plan > Allocation, gardée sur le profil."""

    def put(self, body):
        return self.client.put("/api/profile/", json.dumps(body), content_type="application/json")

    def test_target_is_saved_and_cleared(self):
        self.assertEqual(self.client.get("/api/profile/").json()["model_target"], {})
        self.put({"theme": "dark"})
        target = {"year": 2040, "basis": "types", "types": {"public equity": 60, " fiat ": 40.123}, "classes": {}, "monthly": 500}
        body = self.put({"model_target": target}).json()
        self.assertEqual(body["model_target"], {"year": 2040, "basis": "types", "types": {"public equity": 60.0, "fiat": 40.12}, "classes": {}, "monthly": 500, "rate": None, "monthlyEnd": None, "withdrawal": None, "withdrawalStart": None, "withdrawalGrowth": None, "usageTargets": {}, "usageInflation": None, "usageYear": None, "split": {}, "lastAge": None})
        # Parts des versements par actif et âge à tenir
        saved = self.put({"model_target": {**target, "split": {"fiat": 30}, "lastAge": 90}}).json()["model_target"]
        self.assertEqual((saved["split"], saved["lastAge"]), ({"fiat": 30.0}, 90))
        for wrong in [{"split": {"fiat": 500}}, {"lastAge": 20}, {"lastAge": 90.5}]:
            self.assertEqual(self.put({"model_target": {**target, **wrong}}).status_code, 400, wrong)
        # Patrimoine d'usage visé : un montant d'aujourd'hui par type d'actif, inflation et année cible
        usage = {"usageTargets": {"real estate": 400000, "depreciating": 25000}, "usageInflation": 2, "usageYear": 2035}
        saved = self.put({"model_target": {**target, **usage}}).json()["model_target"]
        self.assertEqual((saved["usageTargets"], saved["usageInflation"], saved["usageYear"]), ({"real estate": 400000.0, "depreciating": 25000.0}, 2, 2035))
        # Ancienne forme (pourcentages, montant visé) : oubliée
        self.assertNotIn("usage", self.put({"model_target": {**target, "usage": {"real estate": 100}}}).json()["model_target"])
        # Rendement annuel moyen (intérêts composés)
        self.assertEqual(self.put({"model_target": {**target, "rate": 4.5}}).json()["model_target"]["rate"], 4.5)
        # Fin des versements et retraits
        flows = {"monthlyEnd": 2035, "withdrawal": 12000, "withdrawalStart": 2036, "withdrawalGrowth": 3}
        saved = self.put({"model_target": {**target, **flows}}).json()["model_target"]
        self.assertEqual({key: saved[key] for key in flows}, flows)
        self.assertEqual(body["theme"], "dark")  # le reste ne change pas
        self.assertEqual(self.put({"model_target": {}}).json()["model_target"], {})

    def test_invalid_target(self):
        good = {"year": 2040, "basis": "classes", "types": {}, "classes": {"equity": 50}, "monthly": None}
        self.assertEqual(self.put({"model_target": good}).status_code, 200)
        for bad in (
            [],
            {**good, "year": 1990},
            {**good, "year": "2040"},
            {**good, "basis": "other"},
            {**good, "classes": {"equity": 120}},
            {**good, "classes": {"equity": True}},
            {**good, "types": {"": 10}},
            {**good, "monthly": -5},
            {**good, "rate": 80},
            {**good, "rate": "5"},
            {**good, "rate": True},
            {**good, "monthlyEnd": 1990},
            {**good, "monthlyEnd": 2035.5},
            {**good, "withdrawal": -100},
            {**good, "withdrawalStart": "2040"},
            {**good, "withdrawalGrowth": 30},
            {**good, "usageTargets": {"real estate": -1}},
            {**good, "usageTargets": {"real estate": 2e11}},
            {**good, "usageTargets": []},
            {**good, "usageInflation": 30},
            {**good, "usageInflation": "2"},
            {**good, "usageYear": 1990},
            {**good, "usageYear": 2035.5},
        ):
            response = self.put({"model_target": bad})
            self.assertEqual((response.status_code, response.json()["code"]), (400, "invalid_model_target"), bad)


class PrivacyTests(SignedInTestCase):
    """Bouton Privacy du menu du compte : PUT /api/profile/ {"privacy": true}."""

    url = "/api/profile/"

    def put(self, body):
        return self.client.put(self.url, json.dumps(body), content_type="application/json")

    def test_privacy_is_saved_without_touching_theme(self):
        self.assertIs(self.client.get(self.url).json()["privacy"], False)
        self.put({"theme": "dark"})
        body = self.put({"privacy": True}).json()
        self.assertEqual((body["privacy"], body["theme"]), (True, "dark"))
        self.assertIs(self.put({"privacy": False}).json()["privacy"], False)

    def test_invalid_privacy(self):
        for value in ("on", 1, None):
            response = self.put({"privacy": value})
            self.assertEqual((response.status_code, response.json()["code"]), (400, "invalid_privacy"), value)


class LanguageTests(SignedInTestCase):
    """Langue du menu du compte : PUT /api/profile/ {"language": "en"}."""

    url = "/api/profile/"

    def put(self, body):
        return self.client.put(self.url, json.dumps(body), content_type="application/json")

    def test_language_is_saved_without_touching_theme(self):
        self.assertEqual(self.client.get(self.url).json()["language"], "")
        self.put({"theme": "dark"})
        body = self.put({"language": "th"}).json()
        self.assertEqual((body["language"], body["theme"]), ("th", "dark"))
        self.assertEqual(self.put({"language": ""}).json()["language"], "")

    def test_invalid_language(self):
        for value in ("de", "FR", None, 1):
            response = self.put({"language": value})
            self.assertEqual((response.status_code, response.json()["code"]), (400, "invalid_language"), value)


class SnapshotSinceTests(SignedInTestCase):
    """Date de « Depuis une date » de Snapshot : PUT /api/profile/ {"snapshot_since": "2026-03-01"}."""

    url = "/api/profile/"

    def put(self, body):
        return self.client.put(self.url, json.dumps(body), content_type="application/json")

    def test_date_is_saved_without_touching_theme(self):
        self.assertEqual(self.client.get(self.url).json()["snapshot_since"], "")
        self.put({"theme": "dark"})
        body = self.put({"snapshot_since": "2026-03-01"}).json()
        self.assertEqual((body["snapshot_since"], body["theme"]), ("2026-03-01", "dark"))
        self.assertEqual(self.put({"snapshot_since": ""}).json()["snapshot_since"], "")

    def test_invalid_date(self):
        for value in ("2026-02-30", "01/03/2026", "1800-01-01", None, 20260301):
            response = self.put({"snapshot_since": value})
            self.assertEqual((response.status_code, response.json()["code"]), (400, "invalid_snapshot_since"), value)


class UsageSubtypesTests(SignedInTestCase):
    """Sous-types de patrimoine d'usage : PUT /api/profile/ {"usage_subtypes": ["Residence", "Vehicle"]}."""

    url = "/api/profile/"

    def put(self, body):
        return self.client.put(self.url, json.dumps(body), content_type="application/json")

    def test_list_is_saved_cleaned_without_touching_theme(self):
        self.assertIsNone(self.client.get(self.url).json()["usage_subtypes"])  # liste par défaut du site
        self.put({"theme": "dark"})
        body = self.put({"usage_subtypes": [" Residence ", "Vehicle", "residence"]}).json()
        self.assertEqual((body["usage_subtypes"], body["theme"]), (["Residence", "Vehicle"], "dark"))
        self.assertEqual(self.put({"usage_subtypes": []}).json()["usage_subtypes"], [])  # aucun
        self.assertIsNone(self.put({"usage_subtypes": None}).json()["usage_subtypes"])  # retour au défaut

    def test_invalid_list(self):
        for value in ("Residence", [""], [3], ["x" * 101], ["a"] * 51, {"Residence": True}):
            response = self.put({"usage_subtypes": value})
            self.assertEqual((response.status_code, response.json()["code"]), (400, "invalid_usage_subtypes"), value)


class GoalTests(SignedInTestCase):
    """Plan : PUT /api/profile/ {"goal": {"amount": 500000, "date": "2040-01-01", "monthly": 800, "rate": 5}}."""

    url = "/api/profile/"

    def put(self, body):
        return self.client.put(self.url, json.dumps(body), content_type="application/json")

    def test_goal_is_saved_without_touching_theme(self):
        self.assertEqual(self.client.get(self.url).json()["goal"], {})
        self.put({"theme": "dark"})
        goal = {"amount": 500000, "date": "2040-01-01", "monthly": 800, "rate": 5, "currency": "eur"}
        body = self.put({"goal": goal}).json()
        self.assertEqual(body["goal"], {**goal, "currency": "EUR"})
        self.assertEqual(body["theme"], "dark")
        self.assertEqual(self.put({"goal": {"amount": None, "date": "2041-06-30"}}).json()["goal"], {"amount": None, "date": "2041-06-30"})
        self.assertEqual(self.put({"goal": {}}).json()["goal"], {})

    def test_whole_plan_is_saved(self):
        plan = {"monthly": 800, "monthlyGrowth": 1.5, "rate": 5, "inflation": 2.5, "withdrawalRate": 3.5, "start": 100000,
                "source": "model:sixtyForty", "solve": "date", "currency": "EUR"}
        self.assertEqual(self.put({"goal": plan}).json()["goal"], plan)
        self.assertEqual(self.put({"goal": {"solve": None, "source": "target"}}).json()["goal"], {"solve": None, "source": "target"})

    def test_annual_notes_are_saved_and_replaced(self):
        self.assertEqual(self.client.get(self.url).json()["annual_notes"], {})
        self.put({"theme": "dark"})
        body = self.put({"annual_notes": {"2025": "Renforcer le PEA", "2024": "  "}}).json()
        self.assertEqual(body["annual_notes"], {"2025": "Renforcer le PEA"})  # une note vide est retirée
        self.assertEqual(body["theme"], "dark")
        self.assertEqual(self.put({"annual_notes": {"2026": "Rembourser le prêt"}}).json()["annual_notes"], {"2026": "Rembourser le prêt"})
        self.assertEqual(self.put({"annual_notes": {}}).json()["annual_notes"], {})

    def test_invalid_annual_notes(self):
        for value in ([], None, {"25": "x"}, {"abcd": "x"}, {"2025": 3}, {"3000": "x"}, {"2025": "x" * 5001}):
            response = self.put({"annual_notes": value})
            self.assertEqual((response.status_code, response.json()["code"]), (400, "invalid_annual_notes"), value)

    def test_invalid_goal(self):
        for value in ([], {"amount": -1}, {"amount": "500000"}, {"date": "2040-02-30"}, {"rate": 80}, {"monthly": True},
                      {"currency": "XXX"}, {"inflation": 40}, {"monthlyGrowth": 40}, {"withdrawalRate": 0}, {"start": -1}, {"source": "autre"},
                      {"source": "today\n"}, {"solve": "rate"}, {"solve": []}, {"other": 1}, None):
            response = self.put({"goal": value})
            self.assertEqual((response.status_code, response.json()["code"]), (400, "invalid_goal"), value)



class FireTests(SignedInTestCase):
    """Réglages de Plan > FIRE : PUT /api/profile/ {"fire": {...}}."""

    url = "/api/profile/"

    def put(self, body):
        return self.client.put(self.url, json.dumps(body), content_type="application/json")

    def test_taxes_are_saved_and_cleared(self):
        self.assertEqual(self.client.get("/api/profile/").json()["taxes"], {})
        sent = {"country": "FR", "years": {"2026": {"situation": "couple", "parts": 2.5, "salary1": 30000, "pension1": None}, "2025": {}}, "ignored": ["a", "a"]}
        saved = self.put({"taxes": sent}).json()["taxes"]
        self.assertEqual(saved, {"country": "FR", "years": {"2026": {"situation": "couple", "parts": 2.5, "salary1": 30000}}, "ignored": ["a"]})
        self.assertEqual(self.put({"taxes": {}}).json()["taxes"], {})

    def test_invalid_taxes(self):
        year = lambda entry: {"years": {"2026": entry}}  # noqa: E731
        for taxes in [[], {"country": "XX"}, {"country": []}, {"other": 1}, {"years": {"26": {}}}, year({"salary1": -1}), year({"salary1": True}), year({"parts": 1.3}), year({"parts": 0.5}), year({"situation": []}), year({"name": "x"}), {"ignored": [1]}, {"ignored": ["x"] * 501}]:
            response = self.put({"taxes": taxes})
            self.assertEqual((response.status_code, response.json()["code"]), (400, "invalid_taxes"), taxes)

    def test_market_is_saved_and_cleared(self):
        self.assertEqual(self.client.get("/api/profile/").json()["market"], {})
        sent = {"assets": {"fiat": {"mu": 3, "fees": None}, "crypto": {}}, "subs": {"public equity": {"etf": {"fees": 0.2}}}}
        saved = self.put({"market": sent}).json()["market"]
        self.assertEqual(saved, {"assets": {"fiat": {"mu": 3}}, "subs": {"public equity": {"etf": {"fees": 0.2}}}})
        self.assertEqual(self.put({"market": {}}).json()["market"], {})

    def test_invalid_market(self):
        for market in [[], {"other": {}}, {"assets": {"fiat": {"mu": 90}}}, {"assets": {"fiat": {"fees": -1}}}, {"assets": {"fiat": {"risk": 1}}}, {"subs": {"fiat": []}}]:
            response = self.put({"market": market})
            self.assertEqual(response.status_code, 400, market)
            self.assertEqual(response.json()["code"], "invalid_market")

    def test_fire_is_saved_and_cleared(self):
        self.assertEqual(self.client.get(self.url).json()["fire"], {})
        fire = {
            "expenses": 30000,
            "withdrawalRate": 3.5,
            "inflation": 2,
            "birthYear": 1985,
            "pensionAge": 64,
            "partTime": 1200,
            "pension": 1500,
            "pensions": {"64": 1400, "67": 1800},
            "pensionStart": "2049-05",
            "pensionYield": 3,
            "pensionHorizon": 90,
            "pensionHidden": [67],
        }
        self.assertEqual(self.put({"fire": fire}).json()["fire"], fire)
        self.assertEqual(self.put({"fire": {"expenses": None}}).json()["fire"], {"expenses": None})
        self.assertEqual(self.put({"fire": {}}).json()["fire"], {})

    def test_invalid_fire(self):
        for bad in (
            [],
            {"other": 1},
            {"expenses": -1},
            {"expenses": "30000"},
            {"withdrawalRate": 0.5},
            {"withdrawalRate": True},
            {"inflation": 30},
            {"birthYear": 1985.5},
            {"birthYear": 1800},
            {"pensionAge": 90},
            {"partTime": -5},
            {"pension": -1},
            {"pension": "1500"},
            {"pensions": {"30": 1000}},
            {"pensions": {"sixty": 1000}},
            {"pensions": {"64": -1}},
            {"pensions": []},
            {"pensionStart": "2049-13"},
            {"pensionStart": 2049},
            {"pensionYield": 40},
            {"pensionHorizon": 150},
            {"pensionHidden": [30]},
            {"pensionHidden": ["65"]},
            {"pensionHidden": [True]},
            {"pensionHidden": 65},
        ):
            response = self.put({"fire": bad})
            self.assertEqual((response.status_code, response.json()["code"]), (400, "invalid_fire"), bad)


class EstateTests(SignedInTestCase):
    """Réglages de Plan > Estate : PUT /api/profile/ {"estate": {...}} (schéma : estate.py)."""

    url = "/api/profile/"

    def put(self, body):
        return self.client.put(self.url, json.dumps(body), content_type="application/json")

    def test_estate_is_saved_and_cleared(self):
        self.assertEqual(self.client.get(self.url).json()["estate"], {})
        # Famille fictive
        estate = {
            "status": "married",
            "share": 50,
            "spouseBirthYear": 1980,
            "spouseOption": "usufruct",
            "lastSurvivor": False,
            "children": [{"birthYear": 2010, "common": True}, {"birthYear": 2014, "common": False, "disabled": True}],
            "assetRegimes": {"Holding|Société A": "dutreil", "Compte joint|Livret": "notMine"},
            "insurance": {"Assurance vie Alpha": {"after70": 20000, "after70Value": 26000, "beneficiaries": "half"}},
            "grandchildren": [{"birthYear": 2040}],
            "gifts": [{"date": "2025-03-01", "to": "child-0", "amount": 50000, "kind": "allowance"}],
            "horizonAge": 90,
            "checks": {"will": {"done": True, "reviewed": "2026-01-15"}},
            "proposed": True,
            "contacts": [{"role": "notary", "name": "Maître Exemple", "contact": "01 23 45 67 89"}],
            "documents": "Coffre de la banque",
            "cryptoWhere": "Enveloppe scellée chez le notaire",
            "countries": {"me": "FR", "child-0": "TH"},
            "structures": {"sci": {"amount": 300000, "cost": 2000}},
            "lifestyle": 40000,
            "governance": {"charter": True},
        }
        self.assertEqual(self.put({"estate": estate}).json()["estate"], estate)
        # Une valeur null est retirée ; {} efface tout
        self.assertEqual(self.put({"estate": {"status": "single", "share": None}}).json()["estate"], {"status": "single"})
        self.assertEqual(self.put({"estate": {}}).json()["estate"], {})

    def test_invalid_estate(self):
        for bad in (
            [],
            {"other": 1},
            {"status": "divorced"},
            {"status": 1},
            {"share": 120},
            {"share": True},
            {"spouseBirthYear": 1980.5},
            {"spouseOption": "all"},
            {"lastSurvivor": "yes"},
            {"children": {}},
            {"children": [{"birthYear": 1800}]},
            {"children": [{"name": "A"}]},
            {"children": [{"common": 1}]},
            {"children": [{} for _ in range(11)]},
            {"assetRegimes": {"A|B": "trust"}},
            {"assetRegimes": {"": "estate"}},
            {"assetRegimes": {"x" * 201: "estate"}},
            {"assetRegimes": []},
            {"insurance": {"Contrat": {"after70": -1}}},
            {"insurance": {"Contrat": {"after70Value": "beaucoup"}}},
            {"insurance": {"Contrat": {"beneficiaries": "friends"}}},
            {"insurance": {"Contrat": {"other": 1}}},
            {"grandchildren": [{} for _ in range(31)]},
            {"gifts": [{"date": "2025-13-01"}]},
            {"gifts": [{"kind": "trust"}]},
            {"gifts": [{"amount": -5}]},
            {"gifts": [{"to": "x" * 21}]},
            {"horizonAge": 120},
            {"checks": {"will": {"done": "yes"}}},
            {"checks": {"will": {"reviewed": "15/01/2026"}}},
            {"checks": {str(i): {} for i in range(11)}},
            {"proposed": 1},
            {"contacts": [{"role": "lawyer"}]},
            {"documents": "x" * 2001},
            # Jamais de secret dans le dossier : phrase de récupération inventée, clé fictive
            {"cryptoWhere": "pomme table vert soleil maison chemin livre route chaise fleur nuage piano"},
            {"contacts": [{"contact": "a" * 40}]},
            {"countries": {"me": "US"}},
            {"countries": {str(i): "FR" for i in range(13)}},
            {"structures": {"sci": {"cost": -1}}},
            {"structures": {"sci": {"fees": 1}}},
            {"lifestyle": -1},
            {"governance": {"charter": "oui"}},
        ):
            response = self.put({"estate": bad})
            self.assertEqual((response.status_code, response.json()["code"]), (400, "invalid_estate"), bad)
