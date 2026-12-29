import os
from pathlib import Path
from dotenv import load_dotenv

# Build paths inside the project like this: BASE_DIR / 'subdir'.
BASE_DIR = Path(__file__).resolve().parent.parent

load_dotenv()

# SECURITY WARNING: keep the secret key used in production secret!
SECRET_KEY = os.getenv('SECRET_KEY')

# Vérification de sécurité
if not SECRET_KEY:
    raise ValueError("SECRET_KEY not found in environment variables")

# Anciennes SECRET_KEY, séparées par des virgules, gardées le temps d'un changement : Django les accepte encore pour
# les sessions et les signatures, et core/crypto.py pour déchiffrer les secrets en base (voir README, « Chiffrement »)
SECRET_KEY_FALLBACKS = [key.strip() for key in os.getenv('SECRET_KEY_FALLBACKS', '').split(',') if key.strip()]

# SECURITY WARNING: don't run with debug turned on in production!
# Lu dans le .env, désactivé si absent : une page d'erreur de debug montre des valeurs internes.
# DEBUG=True seulement sur ton PC ; docker-compose.prod.yml le force à False.
DEBUG = os.getenv('DEBUG', 'False').strip().lower() in ('1', 'true', 'yes', 'on')

# Admin Django (/admin/) : coupé sauf ADMIN_ENABLED=True. En ligne, le laisser coupé : il a sa propre connexion
# par mot de passe, en dehors de la connexion Google et des droits (core/access.py).
ADMIN_ENABLED = os.getenv('ADMIN_ENABLED', 'False').strip().lower() in ('1', 'true', 'yes', 'on')

# Stripe (billing/config.py) : une clé réelle (sk_live_…) avec DEBUG=True est refusée dès le démarrage
from billing.config import unsafe_mode_message  # noqa: E402 (module sans dépendance à Django)

if unsafe_mode_message(DEBUG):
    from django.core.exceptions import ImproperlyConfigured

    raise ImproperlyConfigured(unsafe_mode_message(DEBUG))

USE_X_FORWARDED_HOST = True
# nginx transmet X-Forwarded-Proto : derrière HTTPS, Django sait que la requête est sécurisée
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
# Noms et adresses acceptés, séparés par des virgules (.env). Pour ouvrir le site depuis un téléphone du même
# réseau, ajouter l'adresse IP locale du PC, par exemple : ALLOWED_HOSTS=localhost,127.0.0.1,192.168.1.20
ALLOWED_HOSTS = [h.strip() for h in os.getenv("ALLOWED_HOSTS", "localhost,127.0.0.1").split(",") if h.strip()]

# Surveillance (docker-compose.monitoring.yml, voir README « Surveillance ») : METRICS_ENABLED=True ouvre /metrics à
# Prometheus, qui le lit sur backend:8000 dans le réseau Docker (nom d'hôte « backend » accepté seulement dans ce cas).
# Les chiffres sont comptés dans tous les cas (django-prometheus, core/metrics.py) ; sans cette variable, /metrics
# répond 404.
METRICS_ENABLED = os.getenv('METRICS_ENABLED', 'False').strip().lower() in ('1', 'true', 'yes', 'on')
if METRICS_ENABLED and 'backend' not in ALLOWED_HOSTS:
    ALLOWED_HOSTS.append('backend')
# Requêtes classées par nom de vue, jamais par adresse ; seuils des temps de réponse (secondes), 2 s compris pour
# l'alerte sur /api/data/<onglet>/ (monitoring/prometheus/alerts.yml)
PROMETHEUS_LATENCY_BUCKETS = (0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 2.0, 3.0, 5.0, 10.0, 30.0, float('inf'))
PROMETHEUS_EXPORT_MIGRATIONS = False


# Application definition

INSTALLED_APPS = [
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',
    'rest_framework',
    'django_prometheus',  # métriques de l'API et de la base (core/metrics.py)
    'core',
    'googlesheet',
    'wealth',
    'profiles',
    'accounts',
    'fx',
    'benchmarks',  # cours des ETF de comparaison de la page Performance (Yahoo Finance)
    'funds',  # composition des ETF indiciels (pays, secteurs) de la page Strategy (iShares)
    'legends',  # investisseurs légendaires (Explore > Allocation > Legends) : déclarations publiques à la SEC
    'macro',  # indicateurs macroéconomiques publics de la rubrique Macro (OCDE, BRI)
    'billing',
    'ownerpanel',
    'demo',  # feuilles de démo : profils types aux données fictives (page GoogleSheet > Demo)
    'corsheaders',
]

MIDDLEWARE = [
    # Premier et dernier : temps de toute la requête et réponses par vue (django-prometheus, core/metrics.py)
    'django_prometheus.middleware.PrometheusBeforeMiddleware',
    'core.metrics.BusyWorkerMiddleware',  # workers gunicorn occupés
    # En tête, comme le demande django-cors-headers : les réponses produites plus bas (CommonMiddleware…) ont aussi leurs en-têtes CORS
    'corsheaders.middleware.CorsMiddleware',
    'django.middleware.security.SecurityMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'accounts.middleware.LastSeenMiddleware',  # dernière activité du compte, au plus une écriture par minute
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
    'django_prometheus.middleware.PrometheusAfterMiddleware',
]

ROOT_URLCONF = 'overfolio.urls'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]


WSGI_APPLICATION = 'overfolio.wsgi.application'


DATABASES = {
    'default': {
        'ENGINE': 'django_prometheus.db.backends.postgresql',  # PostgreSQL, avec le compte des requêtes et des erreurs
        'NAME': os.environ.get('POSTGRES_DB', 'overfoliodb'),
        'USER': os.environ.get('POSTGRES_USER', 'overfoliouser'),
        'PASSWORD': os.environ.get('POSTGRES_PASSWORD', 'overfoliopwd'),
        'HOST': os.environ.get('DB_HOST', 'db'),
        'PORT': os.environ.get('DB_PORT', '5432'),
    }
}

AUTH_PASSWORD_VALIDATORS = [
    {
        'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator',
    },
]

# CORS Configuration
CORS_ALLOWED_ORIGINS = os.getenv('CORS_ALLOWED_ORIGINS', 'http://localhost:5173,http://127.0.0.1:5173').split(',')

CORS_ALLOW_CREDENTIALS = True

CORS_ALLOW_HEADERS = [
    'accept',
    'accept-encoding',
    'authorization',
    'content-type',
    'dnt',
    'origin',
    'user-agent',
    'x-csrftoken',
    'x-requested-with',
]

# REST Framework (une seule définition : une seconde écrasait la première)
REST_FRAMEWORK = {
    'DEFAULT_RENDERER_CLASSES': [
        'rest_framework.renderers.JSONRenderer',
    ],
    # Lecteurs (parsers) par défaut de DRF : JSON, formulaire, multipart (comportement inchangé)
    # Toute l'API exige un compte connecté avec un accès complet (core/access.py), sauf les vues ouvertes aux membres
    # (SignedIn : page GoogleSheet) et les routes de
    # connexion qui le disent elles-mêmes (accounts/views.py)
    'DEFAULT_PERMISSION_CLASSES': [
        'core.access.FullAccess',  # membres : seulement les vues marquées SignedIn (page GoogleSheet)
    ],
    'EXCEPTION_HANDLER': 'core.errors.api_exception_handler',
    # Session Django (connexion avec Google) : avec une session ouverte, les requêtes qui modifient
    # exigent le jeton CSRF (en-tête X-CSRFToken, envoyé par frontend/src/lib/api.js)
    'DEFAULT_AUTHENTICATION_CLASSES': [
        'rest_framework.authentication.SessionAuthentication',
    ],
}

# Tous les comptes connectés ont un accès complet (sauf bloqués) : tests seulement, jamais lu dans le .env
# (core/test_runner.py). Les tests des droits (core/tests_access.py) le coupent.
ACCESS_EVERYONE_FOR_TESTS = False
TEST_RUNNER = 'core.test_runner.Runner'

# Session et CSRF (connexion avec Google)
# COOKIE_SECURE=True en production (site servi en HTTPS) : cookies envoyés seulement en HTTPS
COOKIE_SECURE = os.getenv('COOKIE_SECURE', 'False').strip().lower() in ('1', 'true', 'yes', 'on')
SESSION_COOKIE_SECURE = COOKIE_SECURE
CSRF_COOKIE_SECURE = COOKIE_SECURE
SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = 'Lax'  # Lax : le cookie suit le retour de Google (navigation de premier niveau)
CSRF_COOKIE_SAMESITE = 'Lax'
SESSION_COOKIE_AGE = 60 * 60 * 24 * 30  # 30 jours
# Origines acceptées pour les requêtes qui modifient (le proxy de Vite change l'hôte : son origine doit y être)
CSRF_TRUSTED_ORIGINS = [
    origin.strip()
    for origin in os.getenv('CSRF_TRUSTED_ORIGINS', ','.join(CORS_ALLOWED_ORIGINS)).split(',')
    if origin.strip()
]

# Internationalization
# https://docs.djangoproject.com/en/5.2/topics/i18n/

LANGUAGE_CODE = 'en-us'

TIME_ZONE = 'UTC'

USE_I18N = True

USE_TZ = True


STATIC_URL = '/static/'
STATIC_ROOT = BASE_DIR / 'staticfiles'

# Optionnel : dossiers statiques supplémentaires
STATICFILES_DIRS = [
    BASE_DIR / 'static',
] if (BASE_DIR / 'static').exists() else []

DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'

# Cache partagé par les processus de gunicorn (verrou de synchronisation, limites de requêtes, contrôle des taux
# BCE) : table django_cache, créée au démarrage par `manage.py createcachetable` (docker-compose.yml).
CACHES = {
    'default': {
        'BACKEND': 'django.core.cache.backends.db.DatabaseCache',
        'LOCATION': 'django_cache',
    }
}

# Limites de requêtes de l'API (core/throttles.py) ; au-delà, 429 `throttled`
REST_FRAMEWORK['DEFAULT_THROTTLE_CLASSES'] = [
    'rest_framework.throttling.AnonRateThrottle',
    'rest_framework.throttling.UserRateThrottle',
]
REST_FRAMEWORK['DEFAULT_THROTTLE_RATES'] = {
    'anon': os.getenv('THROTTLE_ANON', '60/min'),
    'open': os.getenv('THROTTLE_OPEN', '300/min'),
    'user': os.getenv('THROTTLE_USER', '600/min'),
    'sync': os.getenv('THROTTLE_SYNC', '30/hour'),
    'billing': os.getenv('THROTTLE_BILLING', '20/hour'),
}
# Proxys devant Django (nginx) : l'adresse du client est la dernière ajoutée par le proxy dans X-Forwarded-For,
# jamais une valeur envoyée par le client lui-même
REST_FRAMEWORK['NUM_PROXIES'] = int(os.getenv('TRUSTED_PROXIES', '1'))


# Cours des ETF de comparaison (benchmarks/yahoo.py) : téléchargés à la demande. False : jamais (tests)
BENCHMARKS_FETCH = os.getenv('BENCHMARKS_FETCH', 'True').strip().lower() in ('1', 'true', 'yes', 'on')
# Composition des ETF indiciels (funds/ishares.py) : lue à la demande (bouton de la page Strategy, update_funds). False : jamais (tests)
FUNDS_FETCH = os.getenv('FUNDS_FETCH', 'True').strip().lower() in ('1', 'true', 'yes', 'on')
# Indicateurs de la rubrique Macro (macro/update.py) : relus à la demande, au plus une fois par jour. False : jamais (tests)
MACRO_FETCH = os.getenv('MACRO_FETCH', 'True').strip().lower() in ('1', 'true', 'yes', 'on')
# Investisseurs légendaires (legends/update.py) : déclarations relues à la SEC au plus une fois par jour. False : jamais (tests)
LEGENDS_FETCH = os.getenv('LEGENDS_FETCH', 'True').strip().lower() in ('1', 'true', 'yes', 'on')
# Adresse e-mail que la SEC demande à chaque programme qui la lit (envoyée à la SEC seulement). Vide : aucune lecture
SEC_CONTACT = os.getenv('SEC_CONTACT', '').strip()
