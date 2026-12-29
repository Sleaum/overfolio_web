from django.conf import settings
from django.contrib import admin
from django.urls import path, include

from core.metrics import metrics_view
from googlesheet.data_views import excel_upload, sheet_config, sheet_tabs
from wealth.price_ranges import price_ranges

urlpatterns = [
    path('api/sheet-config/', sheet_config),
    path('api/sheet-config/tabs/', sheet_tabs),
    path('api/sheet-config/excel/', excel_upload),  # mode 3 : fichier Excel importé depuis l'ordinateur
    path('api/data/', include('googlesheet.data_urls')),  # liste et synchronisation des onglets
    path('api/data/', include('wealth.urls')),  # lignes d'un onglet, avec devises et mois prochain
    path('api/price-ranges/', price_ranges),  # plus bas et plus haut cours d'une période (page Taxes)
    path('api/profile/', include('profiles.urls')),
    path('api/fx/', include('fx.urls')),
    path('api/benchmarks/', include('benchmarks.urls')),  # ETF de comparaison de la page Performance
    path('api/funds/', include('funds.urls')),  # composition des ETF indiciels de la page Strategy
    path('api/legends/', include('legends.urls')),  # investisseurs légendaires de Explore > Allocation
    path('api/macro/', include('macro.urls')),  # indicateurs macroéconomiques de la rubrique Macro
    path('api/auth/', include('accounts.urls')),
    path('api/billing/', include('billing.urls')),  # abonnement Stripe : checkout, portal, webhook
    path('api/owner/', include('ownerpanel.urls')),  # page Admin du propriétaire : lecture seule
    path('api/demo/', include('demo.urls')),  # feuilles de démo : profils, puis leurs onglets (lecture seule)
    # Prometheus seulement, dans le réseau Docker (METRICS_ENABLED) : nginx ne transmet jamais /metrics
    path('metrics', metrics_view),
]

# Admin Django seulement avec ADMIN_ENABLED=True (.env) : sinon /admin/ répond 404
if settings.ADMIN_ENABLED:
    urlpatterns.insert(0, path('admin/', admin.site.urls))
