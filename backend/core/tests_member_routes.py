"""
Contrat des droits (core/member_routes.json) : chaque route que les pages ouvertes aux membres (rubrique GoogleSheet,
abonnement) peuvent appeler est bien ouverte à un compte connecté sans abonnement, et les lectures réservées restent
fermées. Le frontend vérifie l'autre moitié (frontend/tests/memberPages.test.js) : ces pages n'appellent rien d'autre.
Sans ce contrat, une page GoogleSheet qui lit une route réservée envoie le membre sur la page d'abonnement (#168).
"""
import json
from pathlib import Path

from django.test import TestCase, override_settings

from core.tests_access import account

ROUTES = json.loads((Path(__file__).with_name("member_routes.json")).read_text(encoding="utf-8"))
# Réponses qui veulent dire « pas pour toi » : le reste (200, 400 réglage manquant, 404 onglet absent, 503 service non
# configuré…) montre que la vue a bien été atteinte
REFUSED = {"login_required", "subscription_required", "email_not_allowed", "account_blocked", "owner_required"}


def address(route):
    if "example" in route:
        return route["example"]
    assert "<" not in route["path"], f"exemple manquant pour {route['path']}"
    return route["path"]


@override_settings(API_LOGIN_REQUIRED=True, ACCESS_EVERYONE_FOR_TESTS=False)
class MemberRoutesTests(TestCase):
    def setUp(self):
        self.member = account("membre@gmail.com")

    def call(self, route):
        self.client.force_login(self.member)  # à chaque appel : la route de déconnexion ferme la session
        method = route["method"].lower()
        body = route.get("body")
        kwargs = {"data": json.dumps(body), "content_type": "application/json"} if body is not None else {}
        return getattr(self.client, method)(address(route), **kwargs)

    def code_of(self, response):
        try:
            return response.json().get("code", "")
        except (ValueError, AttributeError):
            return ""

    def test_every_member_route_is_open_to_a_member(self):
        for route in ROUTES["member"]:
            with self.subTest(route=f"{route['method']} {address(route)}"):
                response = self.call(route)
                self.assertNotIn(response.status_code, (401, 402), response.content[:200])
                self.assertNotIn(self.code_of(response), REFUSED)

    def test_full_only_reads_stay_closed_to_a_member(self):
        for route in ROUTES["full_only"]:
            with self.subTest(route=f"{route['method']} {address(route)}"):
                response = self.call(route)
                self.assertEqual(response.status_code, 402)
                self.assertEqual(self.code_of(response), "subscription_required")

    def test_visitor_routes_are_the_only_ones_open_without_a_session(self):
        opened = {(route["method"], route["path"]) for route in ROUTES["visitor"]}
        for route in ROUTES["visitor"]:
            with self.subTest(route=f"{route['method']} {address(route)}"):
                response = getattr(self.client, route["method"].lower())(address(route))
                self.assertNotIn(self.code_of(response), REFUSED)
        for route in ROUTES["member"] + ROUTES["full_only"]:
            if (route["method"], route["path"]) in opened or route["path"] == "/api/auth/logout/":
                continue
            with self.subTest(route=f"{route['method']} {address(route)}"):
                response = getattr(self.client, route["method"].lower())(address(route))
                self.assertEqual((response.status_code, self.code_of(response)), (401, "login_required"))
