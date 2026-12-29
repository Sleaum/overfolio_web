"""
Lanceur des tests (settings.TEST_RUNNER).

- ACCESS_EVERYONE_FOR_TESTS est mis : tout compte de test connecté a un accès complet (sauf bloqué), sans
  accès gratuit à créer. Les tests des droits (core/tests_access.py) le coupent.
- BENCHMARKS_FETCH, FUNDS_FETCH, LEGENDS_FETCH et MACRO_FETCH sont coupés : aucun test ne télécharge les cours des ETF chez Yahoo,
  ni leur composition chez iShares, ni les déclarations à la SEC, ni les indicateurs de la rubrique Macro.
- OWNER_EMAILS, ALLOWED_EMAILS, CONTACT_EMAIL et LEGAL_* sont vidés : le .env de la machine ne change pas les résultats.
- L'API exige une connexion, en test comme en ligne : un test qui l'appelle se connecte d'abord
  (core/testing.py : SignedInTestCase).
"""
import os

from django.test.runner import DiscoverRunner
from django.test.utils import override_settings

from core.access import LEGAL_VARIABLES


class Runner(DiscoverRunner):
    def setup_test_environment(self, **kwargs):
        super().setup_test_environment(**kwargs)
        self._saved_env = {name: os.environ.pop(name, None) for name in ("OWNER_EMAILS", "ALLOWED_EMAILS", "CONTACT_EMAIL", *LEGAL_VARIABLES.values())}
        self._everyone = override_settings(ACCESS_EVERYONE_FOR_TESTS=True, BENCHMARKS_FETCH=False, FUNDS_FETCH=False, LEGENDS_FETCH=False, MACRO_FETCH=False)
        self._everyone.enable()

    def teardown_test_environment(self, **kwargs):
        self._everyone.disable()
        for name, value in self._saved_env.items():
            if value is not None:
                os.environ[name] = value
        super().teardown_test_environment(**kwargs)
