# Overfolio

Suivi de patrimoine : frontend Vue.js, API Django, PostgreSQL, orchestrés avec Docker Compose et servis par nginx. Les données viennent d'un Google Sheet, recopié en base.

## Structure du projet

```
overfolio/
├── backend/
│   ├── Dockerfile
│   ├── requirements.txt
│   ├── gunicorn.conf.py            # réglages de gunicorn : métriques des 3 workers additionnées (surveillance)
│   ├── overfolio/                  # projet Django : configuration
│   │   ├── settings.py
│   │   └── urls.py                 # routage principal
│   ├── core/                       # code partagé par les apps (app Django sans modèle)
│   │   ├── access.py               # droits : niveau d'un compte (aucun, membre, complet : propriétaire, accès gratuit, abonnement payé, ou tout compte connecté si SUBSCRIPTION_REQUIRED=False), permissions FullAccess et SignedIn
│   │   ├── checks.py               # contrôles au démarrage : ALLOWED_EMAILS n'est plus lu
│   │   ├── errors.py               # forme commune des erreurs de l'API (message, code, params), y compris celles de DRF
│   │   ├── test_runner.py          # lanceur des tests : accès complet pour tout compte de test (connexion : core/testing.py)
│   │   ├── testing.py              # tests : SignedInTestCase, un compte connecté (et sa feuille) avant chaque test
│   │   ├── crypto.py               # chiffrement des secrets en base : FIELD_ENCRYPTION_KEY, sinon clé dérivée de SECRET_KEY
│   │   ├── throttles.py            # limites de requêtes de l'API (THROTTLE_*), dont celle des synchronisations
│   │   ├── metrics.py              # surveillance : /metrics pour Prometheus (METRICS_ENABLED), workers gunicorn occupés
│   │   ├── tests.py, tests_access.py, tests_throttles.py, tests_production.py, tests_error_codes.py, tests_metrics.py
│   │   └── management/commands/
│   │       ├── rotate_encryption_key.py   # rechiffre les secrets avec la première clé
│   │       └── delete_site_data.py        # supprime les données du site sans compte (une fois, à la mise en ligne)
│   ├── googlesheet/                # app : lecture et copie du Google Sheet
│   │   ├── services.py             # connexion Google, lecture des onglets ; google_errors() traduit les erreurs de Google
│   │   ├── data_views.py           # /api/data/ (liste, synchronisation) et /api/sheet-config/ ; with_owner : compte connecté qui fait la requête
│   │   ├── data_urls.py
│   │   ├── models.py               # SheetTable, SheetRow, SheetConfig, SheetWorkbook (fichier Excel importé), par propriétaire (voir « Base de données »)
│   │   ├── config.py               # paramètres d'accès : page GoogleSheet, sinon .env ; load_settings() -> SheetSettings, lu une fois par requête
│   │   ├── sync.py                 # copie des onglets vers la base, puis signal tables_synced
│   │   ├── signals.py              # tables_synced : les autres apps recalculent après une synchronisation
│   │   ├── schema.py               # colonnes connues de chaque onglet : nom canonique, autres noms acceptés, type ; lecture des cellules
│   │   ├── admin.py, tests.py, tests_history.py, tests_queries.py, tests_schema.py, tests_services.py, tests_sync.py, tests_commands.py
│   │   ├── migrations/
│   │   └── management/commands/sync_sheets.py
│   ├── wealth/                     # app : calculs sur la copie de la feuille (voir « Apps du backend »)
│   │   ├── currencies.py           # devises calculées avec les taux BCE (history, portfolio dans une autre devise), devise d'affichage
│   │   ├── projection.py           # mois prochain de history pour Flow : positions de portfolio, datées du 1er du mois suivant
│   │   ├── daily.py                # total et prix de chaque ligne de portfolio gardés chaque jour : variation « 24h » de Snapshot, départ des périodes courtes (price_days)
│   │   ├── day_changes.py          # variation du jour Yahoo Finance de chaque ligne de portfolio (Ticker ou colonne Yahoo) : « 1 jour » de Snapshot
│   │   ├── trends.py               # dernier cours de chaque ligne de portfolio et sa moyenne sur 290 jours (Yahoo Finance) : « Au-dessus ou en dessous de la tendance » de Volatility
│   │   ├── models.py               # PortfolioDay (table googlesheet_portfolioday, nom gardé)
│   │   ├── signals.py              # after_sync : devises et total du jour recalculés à chaque synchronisation
│   │   ├── views.py, urls.py       # GET /api/data/<onglet>/ : lignes de l'onglet et ce que le site en calcule
│   │   ├── admin.py, tests_currencies.py, tests_daily.py, tests_trends.py, tests_migrations.py
│   │   ├── migrations/
│   │   └── management/commands/update_fx_rates.py   # taux BCE manquants ; --recompute : devises de toutes les tables
│   ├── accounts/                   # app : connexion avec Google (session Django)
│   │   ├── google.py               # OAuth 2.0 (code + PKCE), vérification du jeton d'identité
│   │   ├── drive.py                # mode compte Google : accès aux feuilles choisies (drive.file), jeton chiffré, jeton court du Picker
│   │   ├── models.py               # GoogleAccount (sub Google, e-mail, nom, photo, accès Drive chiffré, dernière activité) ; Access (accès gratuit, blocage) ; AccessLog (historique des droits)
│   │   ├── middleware.py           # LastSeenMiddleware : dernière activité du compte (last_seen), au plus une écriture par minute
│   │   ├── services.py             # compte retrouvé par `sub` ou créé (avec son profil)
│   │   ├── views.py, urls.py       # /api/auth/ (start, callback, me, logout, drive/start, picker-token, drive/revoke)
│   │   ├── admin.py, tests.py, tests_drive.py
│   │   ├── migrations/             # 0003_droits : tables des droits, et ALLOWED_EMAILS converti en accès gratuits ; 0004 : last_seen
│   │   └── management/commands/access.py   # droits des comptes : list, grant, revoke, block, unblock, log, delete
│   ├── profiles/                   # app : profil gardé en base (couleurs des actifs, mode, devises), un par compte
│   │   ├── models.py               # Profile (utilisateur facultatif, asset_colors, theme, chart_currencies, chart_assets, display_currency…)
│   │   ├── services.py             # current_profile : profil du compte connecté
│   │   ├── views.py, urls.py       # /api/profile/
│   │   ├── estate.py               # réglages de Plan > Estate : schéma (ESTATE_SCHEMA) et validation ; refuse un texte qui ressemble à un secret
│   │   ├── admin.py, tests.py
│   │   └── migrations/
│   ├── billing/                    # app : abonnement annuel payé avec Stripe (voir « Abonnement Stripe »)
│   │   ├── config.py               # clés et prix Stripe (STRIPE_*), essai, SITE_URL ; refus d'une clé réelle avec DEBUG
│   │   ├── stripe_api.py           # seuls appels à Stripe : client, session de paiement, portail, abonnement relu, client supprimé
│   │   ├── models.py               # Subscription (client et abonnement Stripe d'un compte) ; StripeEvent (événements déjà traités)
│   │   ├── webhooks.py             # événements Stripe : abonnement relu chez Stripe puis recopié en base
│   │   ├── views.py, urls.py       # /api/billing/ (checkout, portal, webhook)
│   │   ├── checks.py               # contrôles au démarrage : réglages Stripe incomplets, OPEN_SIGNUP sans Stripe (sauf SUBSCRIPTION_REQUIRED=False)
│   │   ├── admin.py, tests.py
│   │   ├── migrations/
│   │   └── management/commands/billing_check.py   # vérifie chez Stripe : clé, prix annuel, webhook, portail client
│   ├── ownerpanel/                 # app : page Admin du propriétaire, lecture seule, et graphiques masqués (voir « Page Admin »)
│   │   ├── views.py, urls.py       # /api/owner/summary/ (comptes par accès, abonnements, sessions, activité), /api/owner/accounts/ (liste paginée), /api/owner/charts/ (graphiques masqués)
│   │   ├── models.py               # SiteSetting : réglages de tout le site (hidden_charts : graphiques de Charts masqués pour tous)
│   │   └── tests.py
│   ├── demo/                       # app : feuilles de démo, profils types aux données FICTIVES (voir « Feuilles de démo »)
│   │   ├── profiles.py             # les six profils (placements, dettes, budget) ; build_tables : onglets portfolio, history, inout, budget
│   │   ├── services.py             # tables écrites en base pour le compte inactif du profil (demo-<profil>), refaites chaque mois
│   │   ├── views.py, urls.py       # /api/demo/ (profils), /api/demo/<profil>/data/<onglet>/ (comme /api/data/<onglet>/)
│   │   └── tests.py
│   ├── fx/                         # app : taux de change de l'euro publiés par la BCE (voir « Devises et taux de change »)
│   │   ├── ecb.py                  # téléchargement : historique complet (zip) ou 90 derniers jours (XML)
│   │   ├── rates.py                # taux d'une devise à une date (dernier jour de cotation), devises connues
│   │   ├── models.py               # ExchangeRate (date, devise, taux)
│   │   ├── views.py, urls.py       # GET /api/fx/currencies/ (devises proposées dans l'en-tête, dernier taux)
│   │   ├── admin.py, tests.py
│   │   └── migrations/
│   ├── funds/                      # app : composition des ETF indiciels, par pays et par secteur (voir « Strategy »)
│   │   ├── catalog.py              # indices connus (MSCI World, S&P 500, ACWI, Emerging Markets, Europe, CAC 40) : ETF iShares lu, noms et tickers
│   │   ├── ishares.py              # lecture du fichier des positions iShares (latest-holdings.csv), parts par pays et par secteur
│   │   ├── models.py               # Fund (indice, date de la composition), FundExposure (pays ou secteur, part)
│   │   ├── views.py, urls.py       # GET /api/funds/, POST /api/funds/refresh/ (bouton « Mettre à jour les ETF »)
│   │   ├── management/commands/update_funds.py   # relit toutes les compositions (cron facultatif)
│   │   ├── tests.py
│   │   └── migrations/
│   ├── legends/                    # app : investisseurs légendaires, d'après leurs déclarations à la SEC (voir « Les investisseurs légendaires »)
│   │   ├── investors.py            # les huit investisseurs suivis et leur identifiant à la SEC
│   │   ├── sec.py                  # lecture d'une déclaration 13F : positions par titre, montants en milliers reconnus, rectificatives, noms et symboles
│   │   ├── update.py               # relecture des déclarations au plus une fois par jour (une fois par heure après un échec)
│   │   ├── board.py                # positions par société, mouvements depuis le trimestre précédent, divisions d'action écartées
│   │   ├── seed.json               # positions livrées avec le site (données publiques), servies tant que la SEC n'a pas été lue
│   │   ├── models.py               # LegendReport (investisseur, trimestre, positions), LegendCheck (dernière vérification)
│   │   ├── views.py, urls.py       # GET /api/legends/
│   │   ├── management/commands/update_legends.py   # relit toutes les déclarations (cron facultatif)
│   │   ├── tests.py
│   │   └── migrations/
│   ├── macro/                      # app : indicateurs macroéconomiques publics de la rubrique Macro (voir « La rubrique Macro »)
│   │   ├── sources.py              # requêtes aux sources (JOBS : OCDE, BRI, Eurostat, Banque mondiale, FMI), séries qu'elles donnent, lecture SDMX-CSV par nom de colonne, JSON de la Banque mondiale et du FMI
│   │   ├── update.py               # relecture d'une source au plus une fois par jour (une fois par heure après un échec), valeurs révisées remplacées
│   │   ├── models.py               # MacroPoint (série, zone, période, valeur), MacroFetch (dernière lecture de chaque requête)
│   │   ├── markets.py              # page Markets : indices, VIX, or, pétrole, dollar chez Yahoo (mécanique de benchmarks/yahoo.py), cours quotidiens récents et hebdomadaires
│   │   ├── views.py, urls.py       # GET /api/macro/?series=… (valeurs par zone, sources, erreur), GET /api/macro/markets/
│   │   ├── management/commands/update_macro.py   # relit toutes les sources et les cours de Markets (cron facultatif)
│   │   ├── tests.py
│   │   └── migrations/
│   ├── benchmarks/                 # app : cours des ETF de comparaison de Performance et des actifs de « Patrimoine par devise »
│   │   ├── yahoo.py                # ETF proposés (BENCHMARKS), téléchargement chez Yahoo Finance : tout l'historique ou 3 derniers mois ; dernier cours et clôture de la veille par lots de 20 symboles (fetch_quotes, parse_quote : variation du jour) ; pause d'une heure de tous les appels après un 429 ou un 403
│   │   ├── assets.py               # actifs de « Patrimoine par devise » (ASSETS : bitcoin, or, maïs, Big Mac, Brent) : prix d'une unité dans la devise demandée
│   │   ├── bigmac.py               # prix du Big Mac par devise, indice de The Economist (fichier public, deux éditions par an)
│   │   ├── models.py               # BenchmarkPrice (symbole, jour, cours ajusté, devise)
│   │   ├── views.py, urls.py       # GET /api/benchmarks/ et /api/benchmarks/assets/ (cours convertis dans la devise d'affichage avec les taux BCE)
│   │   ├── management/commands/update_benchmarks.py   # cours manquants de tous les ETF et actifs (cron facultatif)
│   │   ├── tests.py
│   │   └── migrations/
├── frontend/
│   ├── Dockerfile                  # stage "build" (Node 24, npm ci, Vite)
│   ├── index.html                  # page HTML ; pose le mode sombre avant l'affichage
│   ├── vite.config.ts              # build ; plugins « theme » (index.html, contrôle des couleurs), « langues » (contrôle des traductions) et « installable » (manifeste, page hors ligne)
│   ├── tailwind.config.js          # classes de couleur et variables CSS générées depuis lib/theme.js, typographie, ombres
│   ├── vitest.config.js            # tests (npm test) : sous Node, sans les plugins du build
│   ├── tsconfig.json, tsconfig.app.json, tsconfig.node.json, tsconfig.lib.json   # vérification des types par vue-tsc (voir « Types »)
│   ├── tests/                      # tests Vitest des calculs de src/lib/ ; fixtures/ : tables inventées, lues par le serveur
│   ├── scripts/redirects.js        # npm run redirects : redirections 301 des anciennes adresses dans la configuration nginx
│   ├── scripts/pwa.js              # manifeste et page « hors ligne » du site installé sur téléphone, écrits au build
│   ├── public/                     # logo, icônes du site installé (icons/), sw.js (page « hors ligne »), captures du Tutorial
│   └── src/
│       ├── App.vue                 # en-tête, page affichée, pied de page, barre du bas des téléphones, bandeau de l'export PDF
│       ├── router/index.ts         # routes (pages chargées à la demande) ; une ancre (#section) attend sa section, le temps que la page charge ses données
│       ├── router/legacyPaths.js   # anciennes adresses -> nouvelles (voir « Pages »)
│       ├── assets/tailwind.css     # base : focus clavier, animations réduites, colonne de contenu (aucune couleur)
│       ├── views/                  # une page par route
│       │   ├── HeroSection.vue     #   /                   présentation et vente
│       │   ├── SheetLayout.vue     #   /googlesheet        rubrique GoogleSheet : menu à gauche (Connection, Monthly copy, Demo, Tutorial), couleurs des actifs, page choisie à droite
│       │   ├── SourcePage.vue      #   /googlesheet        Connection : brancher la feuille, onglets de la base, bouton Tout actualiser
│       │   ├── SheetTutorialPage.vue # /googlesheet/tutorial Tutorial : créer et remplir la feuille (onglets, colonnes, exemples), la brancher
│       │   ├── SheetMonthlyCopyPage.vue # /googlesheet/monthly-copy Monthly copy : recopier portfolio à la fin de history dans la feuille Google (aperçu, puis un bouton)
│       │   ├── SheetDemoPage.vue   #   /googlesheet/demo   Demo : choisir une feuille de démo (profils types), son aperçu, puis Charts en mode démo
│       │   ├── GraphiquesLayout.vue #  /charts             bouton Brut / Net, menu à gauche (8 entrées) et dessous le choix du patrimoine d'usage, page choisie à droite ; bandeau et profil du mode démo
│       │   ├── GraphiquePage.vue   #   /charts/<nom>       un graphique
│       │   ├── PortfolioFlowPage.vue #  /charts/flow       l'historique mois par mois
│       │   ├── SnapshotPage.vue    #   /charts/snapshot    le patrimoine d'aujourd'hui (montants convertis en euros signalés)
│       │   ├── PerformancePage.vue #   /charts/performance ce que tes placements ont rapporté, versements mis à part (TWR, IRR, risque)
│       │   ├── MonthReviewPage.vue #  /charts/month-review le bilan d'un mois : ce qui a changé, financier et usage, par sous-type puis par ticker, ce qui a aidé ou pesé, achats et ventes, performance du mois
│       │   ├── AnnualReviewPage.vue #  /charts/annual-review le bilan d'une année civile : patrimoine d'une fin d'année à l'autre, pont, revenus, frais, performance face à l'ETF
│       │   ├── TaxesPage.vue       #   /charts/taxes    impôt français estimé : revenus saisis, ventes repérées, fourchette, si tu vendais aujourd'hui
│       │   ├── StrategyPage.vue    #   /charts/strategy    les actions : carte du monde, puis anneaux à deux niveaux
│       │   ├── EnvelopesPage.vue   #   /charts/envelopes   les enveloppes de placement (CTO, PEA, PER, PEE)
│       │   ├── VolatilityPage.vue  #   /charts/volatility  variation du prix de chaque placement
│       │   ├── PlanInputsPage.vue  # /plan/your-plan  Your plan : la saisie, puis ta cible et sa comparaison avec aujourd'hui
│       │   ├── PlanLayout.vue      #   /plan               rubrique Plan : menu à gauche (Your plan, Projection, Risk, FIRE, Estate) et dessous la synthèse du plan ; à droite la question de la page, les onglets des méthodes, puis la méthode choisie
│       │   ├── AllocationClassicPage.vue # /explore/classic  Allocation : portefeuilles modèles (lazy portfolios)
│       │   ├── AllocationComparePage.vue # /explore/compare  Allocation : ton patrimoine face aux modèles et aux investisseurs légendaires
│       │   ├── AllocationLegendsPage.vue # /explore/legends  Allocation : positions de grands investisseurs, mouvements du trimestre, ce que tu as en commun
│       │   ├── ProjectionMonteCarloPage.vue # /plan/projection  Monte Carlo : simulation du patrimoine financier net et chance d'atteindre l'objectif
│       │   ├── ProjectionScenariosPage.vue # /plan/projection/scenarios  Scenarios : projections pessimiste, centrale et optimiste jusqu'à ton objectif, rendements fixes par classe d'actifs
│       │   ├── ProjectionBootstrapPage.vue # /plan/projection/bootstrap  Bootstrap : trajectoires faites de vraies années tirées par blocs, éventail et chance d'atteindre l'objectif
│       │   ├── ProjectionRegimesPage.vue # /plan/projection/regimes  Regimes : expansion et crise (chaîne de Markov estimée), trajectoires et effet du temps passé en crise
│       │   ├── ProjectionMacroPage.vue # /plan/projection/macro-factors  Macro factors : inflation, croissance et taux simulés ensemble, sensibilités, situations
│       │   ├── RiskStressPage.vue # /plan/risk  Stress testing : les grandes crises (1929 à 2022) et un choc sur mesure rejoués sur une répartition, en % et en montant
│       │   ├── RiskBacktestPage.vue # /plan/risk/backtesting  Backtesting : une répartition rejouée sur les rendements historiques depuis 1928, comparée au 100 % actions et au 60/40
│       │   ├── RiskParametricPage.vue # /plan/risk/parametric  Parametric : Value-at-Risk et CVaR, frontière efficiente de Markowitz, paramètres historiques
│       │   ├── FirePage.vue # /plan/fire  FIRE : ce que veut dire FIRE, la règle des 4 %, ses formes, ses limites (du texte seul)
│       │   ├── EstatePage.vue # /plan/estate  Estate : page à venir, un paragraphe dit son but, une phrase donne l'année du décès et le patrimoine prévu alors
│       │   ├── ExploreLayout.vue   #   /explore            pages d'Explore hors Macro et Resources : Allocation, en trois onglets (Classic, Legends, Compare)
│       │   ├── MacroLayout.vue     #   /macro              rubrique Macro : menu à gauche (Overview, Rates, Inflation, Labor, Leading, Markets, Megatrends, Calendar), page choisie à droite
│       │   ├── MacroOverviewPage.vue # /macro/overview  Overview : horloge du cycle, chiffres clés et voyant de chaque zone, ce qui a changé récemment
│       │   ├── MacroRatesPage.vue  #   /macro/rates        Rates : taux directeurs, taux de marché à 3 mois et à 10 ans, pente de la courbe
│       │   ├── MacroInflationPage.vue # /macro/inflation  Inflation : inflation, inflation sous-jacente, taux directeurs réels, ce qu'elle coûte à tes liquidités
│       │   ├── MacroLaborPage.vue  #   /macro/labor        Labor : chômage, règle de Sahm, croissance du PIB, mois de dépenses que couvrent tes liquidités
│       │   ├── MacroLeadingPage.vue #  /macro/leading      Leading : baromètre de récession, indicateur avancé de l'OCDE et phase du cycle, confiance
│       │   ├── MacroMarketsPage.vue #  /macro/markets      Markets : indices boursiers, VIX, or, pétrole, dollar (tendance, écart au plus haut)
│       │   ├── MacroMegatrendsPage.vue # /macro/megatrends Megatrends : démographie, poids dans l'économie mondiale, dette publique, tes actions face au PIB mondial
│       │   ├── MacroCalendarPage.vue # /macro/calendar  Calendar : prochaines décisions de la BCE, de la Fed et de la Banque de Thaïlande, toutes les dates
│       │   ├── NotFoundPage.vue    #   toute autre adresse
│       │   ├── SubscriptionPage.vue #  /abonnement         abonnement : s'abonner (page Stripe), état de l'abonnement, portail client
│       │   ├── LegalPage.vue       #   /legal, /privacy, /terms   pages légales, ouvertes sans compte
│       │   ├── OwnerPage.vue       #   /owner              page Admin du propriétaire : synthèse, comptes, liens de surveillance
│       │   ├── VisibilityLayout.vue #  /visibility         rubrique Visibility du propriétaire : menu à gauche (Charts, Plan, Macro, Resources), page choisie à droite
│       │   ├── OwnerChartsPage.vue #   /visibility/charts  chaque graphique de Charts affiché ou masqué pour tous
│       │   ├── OwnerVisibilityPage.vue # /visibility/plan, /macro, /resources  graphiques de Plan et de Macro, rubriques de Resources
│       │   ├── ResourcesLayout.vue, ResourcesPage.vue   # /resources/…  rubrique Resources : livres, vidéos, plateformes, logiciels et sites, par actif
│       │   └── NewPage.vue         #   /newpage            connexion avec Google
│       ├── components/
│       │   ├── BottomBar.vue          # barre du bas des téléphones (moins de 640 px) : Sheet, Charts, Plan, Explore et Compte, qui ouvre le menu du compte au-dessus d'elle
│       │   ├── MenuIcon.vue           # icône d'une entrée de menu (barre du bas, en-tête, menu burger, menus de gauche)
│       │   ├── Header.vue, Footer.vue   # en-tête : titre, date des positions (et bouton « Actualiser » si elle date d'avant aujourd'hui), menus, bouton du compte tout à droite (Connexion ou photo) ; pied de page : nom et numéro de version, accroche et trois garanties (la feuille lue, écrite seulement sur demande avec Monthly copy, taux de la BCE, connexion Google sans mot de passe), colonnes Produit (rubriques), Démarrer (Tutorial, Connection, Demo) et Compte (se connecter ; ou mon abonnement, « Résilier mon abonnement » tant qu'un abonnement court, Admin et Visibility pour le propriétaire, se déconnecter), et Contact (« Signaler un bug », prérempli avec l'adresse de la page, et « Nous contacter » : e-mails à `CONTACT_EMAIL`, sinon au propriétaire ; cachée sans adresse), puis copyright, avertissement et « Haut de page »
│       │   ├── ConversionNote.vue  # phrase « montants convertis de … en … » sous le titre d'une page
│       │   ├── BudgetSavings.vue   # Budget : taux d'épargne, dépenses du mois et mois de dépenses couverts par tes liquidités, au-dessus du diagramme de flux
│       │   ├── CreditDetails.vue   # Flow, sous « Tes crédits » : taux, mensualité, date de fin et intérêts restants de chaque prêt (colonnes Rate, Payment, End Date)
│       │   ├── UnrealizedGains.vue # Envelopes : plus-values latentes par enveloppe et par ligne (colonne Invested de portfolio)
│       │   ├── EnvelopeAccounts.vue # Envelopes : plafonds et dates clés de chaque enveloppe (onglet facultatif envelopes)
│       │   ├── AnnualIncome.vue    # Annual review : revenus de tes placements dans l'année (onglet facultatif income)
│       │   ├── taxes/              # page Taxes : TaxForm et TaxField (saisie et cases), TaxCode, TaxSales (ventes repérées), TaxLatent, TaxLink (ligne d'Annual review)
│       │   ├── PageTabs.vue        # onglets des pages réunies sous une entrée du menu de Charts ou d'Explore (Month review | Annual review | Performance | Volatility, Strategy | Envelopes ; Macro ; Resources) ; sur téléphone, la barre défile jusqu'à l'onglet ouvert
│       │   ├── AnnualFees.vue      # Annual review : frais de tes placements dans l'année (colonne facultative Fees)
│       │   ├── KeyFigures.vue      # rangée de chiffres clés en tête de page, la même partout (Flow, Envelopes, Strategy, Volatility) : 2 × 2 sur téléphone, 4 sur grand écran
│       │   ├── FlowSummary.vue     # Flow : chiffres clés de la période (début, fin, versements nets, gain et performance), en net
│       │   ├── DemoBanner.vue      # bandeau du mode démo en haut de Charts : profil affiché, rubriques fermées pendant la démo, Quitter la démo
│       │   ├── PageState.vue       # états d'une page ou d'un graphique : chargement, table illisible, données inadaptées, rien à afficher
│       │   ├── SectionLayout.vue   # rubriques à menu (Charts, Plan, Macro, GoogleSheet…) : menu à gauche, onglets défilants sur mobile
│       │   ├── AmountModeToggle.vue # bouton Brut / Net et sa phrase d'aide, en haut du menu de Charts ; sur une page qu'il ne change pas, une phrase à sa place
│       │   ├── AssetColorSettings.vue # « Couleurs des actifs », sous le menu de GoogleSheet : une teinte par type d'actif, pour tous les graphiques
│       │   ├── AccountMenu.vue     # bouton du compte (Connexion, ou photo) et son menu : e-mail, réglages, Mon abonnement, Admin et Visibility (propriétaire), Se connecter / Se déconnecter
│       │   ├── AccountSettings.vue # réglages du menu du compte : devise, langue, mode sombre, Privacy, PDF de tout le site
│       │   ├── PdfProgress.vue     # bandeau de progression de l'export PDF (absent du PDF)
│       │   ├── SettingErrors.vue   # mode clair / sombre, devise ou Privacy refusé par le serveur : message en bas à gauche
│       │   ├── AssetRing.vue       # ta répartition d'aujourd'hui, montrée de la même façon partout : l'anneau (lib/charts/assetDonut.js) et la liste des montants ; Snapshot, Explore > Allocation (liste dessous) et Plan > Your plan (aujourd'hui et ta cible, sans liste)
│       │   ├── macro/MacroPage.vue # rubrique Macro : cadre commun (en-tête, période affichée, chargement, sources et limites)
│       │   ├── macro/MacroChartCard.vue # rubrique Macro : carte d'un indicateur, une courbe par zone, et sa version tableau
│       │   ├── TriangleCard.vue    # Snapshot : triangle rendement, sécurité, liquidité de ce que tu détiens (lib/charts/triangle.js)
│       │   ├── UsageMenuSettings.vue # « Financier ou usage », sous le menu de Charts : deux boutons par type d'actif et par sous-type
│       │   ├── UsageSplit.vue      # Snapshot : un anneau pour le patrimoine financier et un pour le patrimoine d'usage
│       │   ├── UsageSummary.vue    # Snapshot, en tête de « Ton patrimoine » : financier et usage, montants, parts du total, barre
│       │   ├── WealthSides.vue     # Your plan, sous chaque anneau de ta cible : patrimoine financier, d'usage (hors cible) et total
│       │   ├── MonthBridge.vue     # Snapshot, Annual review et Month review : d'où vient la variation, en cascade (versements, retraits et impôts, gain de tes placements)
│       │   ├── PeriodWealth.vue    # Annual review et Month review : patrimoine net, financier, d'usage et brut, du départ à l'arrivée
│       │   ├── MonthVariations.vue # Month review : ce qui a changé, par sous-type, dépliable par ticker (effet des prix, autres mouvements)
│       │   ├── MonthHighlights.vue # Month review : ce qui a aidé, ce qui a pesé, achats et ventes du mois
│       │   ├── AlertList.vue       # liste d'alertes d'un bilan (Annual review, Month review) : en-tête fix:, warn:, info:, phrase, lien facultatif
│       │   ├── MonthReviewAlerts.vue # Month review : alertes du mois choisi (et de tes positions sur le mois le plus récent, avec « Vu »), et ce qui est vérifié
│       │   ├── YearAlerts.vue      # Annual review : alertes de l'année choisie
│       │   ├── PeriodPicker.vue    # choix de la période (année, mois de début et de fin) de Flow et Performance
│       │   ├── ConnectionSteps.vue # suivi des étapes sous le menu de gauche de /googlesheet : mode, feuille ou fichier, onglets, actualisation
│       │   ├── StepCard.vue        # carte d'une étape de /googlesheet : rond numéroté, titre et état comme le suivi, puis le contenu
│       │   ├── SheetSettings.vue   # formulaire « Connexion à ta feuille » de la page /googlesheet : lien, Drive ou fichier Excel
│       │   ├── SyncTabs.vue        # « Onglets à synchroniser » et onglets du document à cocher (carte 3 de /googlesheet)
│       │   ├── ui/                 # AppButton, AppSelect (liste déroulante commune à tous les formulaires : cadre, flèche, focus, tailles sm, md, lg), SegmentedControl, NumberField (nombre avec son unité et sa phrase d'aide), LanguageSelect (langue), CurrencySelect (devise d'affichage), SideSwitch et SideIcon (financier ou usage : courbe, maison) : lignes du menu du compte, MonthRangeSlider (mois de début et de fin)
│       │   ├── landing/            # sections de la page de présentation : HeroPreview, BenefitsSection, ProcedureSection (les 4 étapes, en texte, avec ce qui s'essaie sans abonnement et le lien vers Demo), FaqSection
│       │   ├── models/             # Explore > Allocation : MiniPie (petit camembert SVG des modèles proches), PortfolioIcon (dessin de chaque portefeuille), DiversifierFrontier (sous la frontière efficiente de Risk > Parametric, autrefois en bas de Charts > Volatility : frontière avec un actif diversifiant, onglets, curseurs, levier, graphique)
│       │   ├── plan/               # rubrique Plan : PlanForm (page « Your plan » : la saisie), PlanUndo (« Enregistré · Annuler », en bas de l'écran), PlanSummary (synthèse sous le menu), PlanUnitToggle (valeur d'aujourd'hui ou courante, en haut du menu), PlanLink (bouton qui renvoie à la saisie), PlanPrint (résumé dans le PDF), ProjectionCompare (les cinq méthodes de Projection côte à côte), MethodTabs (onglets des méthodes d'une page), LifePlan et PlanMarkers (Your plan : chiffres clés, graphiques sur toute la vie, repères ①②③), MarkerBadge et ChartJump (pastille d'un repère, lien du champ vers le graphique), MarketBox (hypothèses de marché), ContributionSplit (part de chaque actif dans le versement), NeedTable (besoin, pension, retrait), PensionTable (pension par âge de départ), PensionCurves (ce que tu toucherais au total, mois après mois), PortfolioUnavailable (chargement, portefeuille impossible à tester)
│       │   └── charts/             # CurrencyPicker (devises de « Patrimoine par devise » : dans son cadre sur Flow, au-dessus du graphique sur sa page), AssetPicker (ses actifs, dessous ; demande leurs prix), ChartRecap (sous le graphique : du premier au dernier mois, une ligne par série), WindowsPicker (pastilles de périodes : Volatility, Snapshot), BaseChart, ChartView, ChartCard, ChartGroup, ChartPanel (carte d'un graphique déjà calculé par sa page : Performance ; réglages facultatifs au-dessus), BenchmarkPicker (ETF de comparaison de Performance, même allure que CurrencyPicker), DataTableView, TableSyncLabel (pied d'un graphique : date de synchronisation, cellules illisibles), ShareBars, StrategyCard, WorldMapCard, ChartHeader (en-tête des cadres Graphique / Tableau, bouton en haut à droite)
│       ├── i18n/                   # langues : index.js (liste, langue de départ), fr.json, en.json, th.json (textes),
│       │                           #   menu.js (noms des menus, toujours en anglais)
│       ├── composables/            # usePeriod (période d'une page dans l'adresse : ?annee=, ?de=, ?a=), useTable (charge une table ; la feuille de démo dans Charts en mode démo), usePageModel (tables d'une page, modèle et état), useBenchmarkReturn (ETF choisi, sur la période d'un bilan), useTheme (clair / sombre), useLocale (langue), useReducedMotion, usePlan (ton plan : valeurs en vigueur, changements ; donné par PlanLayout), useTestedPortfolio (portefeuille testé du plan : répartition, montant), useProjection (départ, durée, versement et objectif du plan, pour les méthodes qui projettent), usePlanFlows (versements, retraits, pension et dates du plan, pour la projection à rendement fixe de Your plan), useMonteCarlo (réglages et calcul de Monte Carlo dans un Web Worker, pour Projection et FIRE)
│       └── lib/
│           ├── api.js              # appels /api/… (jeton CSRF ajouté aux requêtes qui modifient)
│           ├── auth.js             # état de la connexion (session, niveau d'accès), se connecter, se déconnecter
│           ├── access.js           # pages selon le niveau d'accès (publiques, membres, accès complet, propriétaire ; rubriques fermées pendant la démo) : garde du routeur
│           ├── hiddenCharts.js     # éléments masqués pour tous (session.hiddenCharts) : identifiant d'un graphique ou d'une rubrique de Resources, isChartVisible, visibleSpecs
│           ├── chartCatalog.js     # éléments masquables page par page, avec leur identifiant : Charts, Plan, Resources
│           ├── demo.js             # mode démo de Charts : profil choisi (navigateur), DEMO_KEY fourni par Charts et lu par useTable
│           ├── subscription.js     # page /abonnement : situation de l'abonnement, adresses de Stripe, attente de l'activation
│           ├── googlePicker.js     # sélecteur de fichiers de Google (mode compte Google de la page GoogleSheet)
│           ├── profile.js          # profil en base au démarrage et après connexion : SETTINGS, la liste des réglages appliqués
│           ├── profileSetting.js   # createProfileSetting : un réglage du profil (affiché tout de suite, enregistré, annulé si refusé)
│           ├── chartAssets.js      # actifs de « Patrimoine par devise » (bitcoin, or, maïs, Big Mac, Brent) : choix gardé sur le profil, quantités achetées mois par mois
│           ├── assetPrices.js      # leurs prix (GET /api/benchmarks/assets/), gardés le temps de la visite
│           ├── currencies.js       # devises de « Patrimoine par devise » : proposées, cochées, ajoutées, enregistrées sur le profil
│           ├── currencyAxis.js     # « Patrimoine par devise » : axe des montants depuis 0 ou depuis le minimum (choix gardé par le navigateur)
│           ├── trendMode.js        # Volatility, « Au-dessus ou en dessous de la tendance » : écart à la moyenne ou à la droite de régression (choix gardé par le navigateur)
│           ├── assetLines.js       # « Évolution par type d'actif » : types et sous-types à tracer (choix gardé par le navigateur)
│           ├── windows.js          # choix de périodes (navigateur, profil), ajout, retrait : createWindows()
│           ├── volatilityWindows.js, performanceWindows.js   # périodes de Volatility (mois) et de Snapshot (jours)
│           ├── displayCurrency.js  # devise d'affichage de Charts et Plan : liste, choix (navigateur, profil), conversion des réglages
│           ├── aggregate.js, dates.js, format.js   # calculs ; nombres, dates et noms de pays dans la langue active
│           ├── types.js            # types partagés en JSDoc (Table, Row, TooltipRow), vérifiés au build, sans code
│           ├── theme.js            # SOURCE UNIQUE des couleurs (clair et sombre)
│           ├── funds.js            # ETF de Strategy et d'Envelopes : reconnaître l'indice suivi, noms des secteurs (GICS) et des pays dans la langue du site
│           ├── knownFunds.js       # composition des indices (GET /api/funds/), lue une fois et partagée par Strategy et Envelopes
│           ├── countries.js        # pays de la carte du monde (Strategy) : écritures de la colonne Area, centres
│           ├── preferences.js      # préférences gardées par le navigateur : thème, langue, devise, périodes de Volatility et de Snapshot, réglages de la simulation et de ses méthodes, frontière avec un actif diversifiant (Volatility), brut / net, taux sans risque, ETF de comparaison et actifs pris en compte de Performance, Privacy
│           ├── amounts.js          # bouton Brut / Net de Charts : montants bruts, nets ou dettes seules
│           ├── pdfExport.js        # bouton PDF : tout le site en un PDF, une page web = une page PDF
│           ├── language.js         # langue choisie : navigateur, et profil d'un compte connecté (vue-i18n la suit)
│           ├── staleBuild.js       # onglet ouvert pendant une mise en ligne : recharge la page au lieu d'une page qui ne se charge plus
│           ├── privacy.js          # bouton Privacy : montants masqués (réglage du profil et du navigateur ; le masquage est dans format.js)
│           ├── portfolioDate.js    # date des positions (table portfolio) affichée dans l'en-tête, à droite du titre ; portfolioStale : plus ancienne que le jour (local) ; refreshSheet : bouton Actualiser de l'en-tête (relecture de la feuille, puis dataVersion recharge les tables)
│           ├── palette.js, chartTheme.js, echartsSetup.js   # couleurs et briques communes des graphiques
│           ├── serviceWorker.js    # active public/sw.js, en ligne seulement
│           ├── mainMenu.js         # les quatre rubriques (nom, adresse, icône), pour l'en-tête et la barre du bas
│           ├── menuIcons.js        # icônes des menus de gauche, par clé d'entrée
│           ├── phoneLayout.js      # graphiques sur téléphone (moins de 560 px) : légende dessous, petits graphiques empilés, barres couchées, triangle et flux resserrés
│           ├── echartsThemes.js    # thèmes ECharts clair et sombre, faits de theme.js
│           ├── simulation.js, simulation.worker.js         # calculs de Projection > Monte Carlo
│           ├── withdrawals.js      # Monte Carlo après l'objectif : retrait fixe, part du capital, garde-fous, taux sûr, risque de séquence
│           ├── monteCarloSettings.js  # réglages avancés de Monte Carlo (proposés, retenus, paramètres faits du plan), partagés avec Annual review : la même chance sur les deux pages
│           ├── backtest.js         # calculs de Risk > Backtesting : portefeuille testé (aujourd'hui, cible, modèle), rendements, repères
│           ├── backtestData.js     # rendements annuels historiques 1928-2025 (Damodaran, NYU Stern) : actions, petites capitalisations, monétaire, obligations, immobilier, or
│           ├── bootstrap.js        # calculs de Projection > Bootstrap : blocs d'années circulaires, comparaison avec une loi normale
│           ├── legends.js          # page Legends : lignes en commun (ticker ou nom), mouvements, sociétés les plus partagées, prochaine échéance
│           ├── macro.js            # calculs de Projection > Macro factors : sensibilités (moindres carrés), VAR(1) des variables, situations, trajectoires
│           ├── macroData.js        # inflation (CPI-U), croissance du PIB réel et taux à 10 ans de décembre, 1929-2025
│           ├── macroCalendar.js    # Macro > Calendar : dates des décisions des banques centrales (recopiées des calendriers officiels, date de vérification), prochaines décisions, mois par mois
│           ├── macroExposure.js    # Macro > Megatrends : tes actions par zone (ETF répartis selon leur indice), poids de chaque zone dans le PIB mondial, population d'une année
│           ├── macroBoard.js       # rubrique Macro : zones (couleur, tracé), séries de GET /api/macro/ gardées pour la visite, période affichée, dernière valeur, variation sur un an, écart entre deux séries
│           ├── parametric.js       # calculs de Risk > Parametric : moyennes, volatilités et corrélations, VaR et CVaR, frontière efficiente exacte
│           ├── bitcoinData.js      # rendements annuels du bitcoin depuis 2014 (ChartRow), pour la frontière avec un actif diversifiant (Parametric) sur 10 ans
│           ├── connectionSteps.js  # état des étapes de la connexion (page /googlesheet) : fait, en cours, à venir ; actualisation du jour
│           ├── diversifier.js      # Risk > Parametric, sous la frontière efficiente : les actifs de ton portefeuille et un actif ajouté ; nuage, frontières avec et sans l'actif, portefeuille tangent, droite de levier
│           ├── projection.js       # projections mois par mois jusqu'à un objectif (Scenarios et méthodes suivantes) : trajectoires, centiles, chance d'atteindre l'objectif
│           ├── regimes.js          # calculs de Projection > Regimes : modèle de Hamilton (Baum-Welch) sur les actions, séries par régime, trajectoires
│           ├── scenarios.js        # calculs de Projection > Scenarios : rendements proposés par classe et pour le portefeuille entier (historique), trois scénarios
│           ├── stress.js           # calculs de Risk > Stress testing : crises (dates et cours du S&P 500), chocs par série et par classe, choc sur mesure
│           ├── planMenu.js         # rubrique Plan : ses quatre pages et leurs méthodes (adresses, titres) ; seule source du menu, des onglets, des routes, du PDF et de Visibility
│           ├── resources.js        # rubrique Resources : actifs du menu, formats, liste des ressources, sections et filtres
│           ├── snapshot.js         # calculs de la page Snapshot
│           ├── usageWealth.js      # patrimoine d'usage : sous-types (profil usage_subtypes), lignes qui suivent le bien (usageTest), patrimoine financier et d'usage, portfolio sans l'usage
│           ├── lifePlan.js         # Your plan : années clés, pension, épuisement, dépense tenable, marchés mauvais
│           ├── market.js           # hypothèses de marché (profil market) : rendement et frais par type d'actif et sous-type, rendement moyen net
│           ├── goal.js             # ce que tu as réglé dans ton plan (profil goal) : champs, bornes, devise, enregistrement
│           ├── plan.js             # ton plan complet : tes valeurs, sinon ta feuille, sinon les valeurs par défaut ; objectif (début de la phase Consommation) ; monnaie d'aujourd'hui ou courante
│           ├── planSheet.js        # ce que la feuille apporte au plan : patrimoine financier net, versement moyen, rendements
│           ├── accountPlan.js      # ton plan lu dans tes tables et ton profil : le même pour Plan, Annual review et Flow
│           ├── planGoal.js         # l'objectif du plan tracé sur « Patrimoine et tendance » (Flow)
│           ├── expenses.js         # tes dépenses par an : ta valeur, sinon l'onglet budget
│           ├── planHistory.js      # changements du plan à annuler (barre « Enregistré · Annuler »)
│           ├── planLegacy.js       # anciens réglages d'une seule page (FIRE, Target), lus en secours ; inflation du plan pour les autres rubriques
│           ├── fire.js             # briques de calcul du plan : rendement réel, mois pour atteindre un montant, valeurs par défaut
│           ├── fireSettings.js     # dépenses, année de naissance, âge de départ et pensions, gardés sur le profil (fire)
│           ├── firePensions.js     # Your plan, carte Retraite : cumul des pensions par âge de départ, placé à un rendement, âge de rattrapage
│           ├── estate.js           # Plan > Estate : qui reçoit quoi (réserve, options du conjoint), droits par héritier, usufruit, résidence principale
│           ├── estateRules.js      # Plan > Estate : règles de transmission datées (montants, barèmes, sources, en vigueur ou en discussion)
│           ├── estateAssets.js     # Plan > Estate : régime de transmission de chaque ligne (succession, résidence, assurance vie, Dutreil, pas à toi), totaux, droits par ligne
│           ├── estateGifts.js      # Plan > Estate : donations (abattements rechargés tous les 15 ans, don familial, logement), calendrier, comparaison
│           ├── estateRisks.js      # Plan > Estate : voyants des risques de ta transmission, état des démarches (à revoir tous les 3 ans)
│           ├── estate/countries/   # Plan > Estate : un module par pays (fr.js, th.js : impôt de chaque héritier), index.js (COUNTRIES, whoTaxes)
│           ├── estateStructures.js # Plan > Estate : donation de la nue-propriété des parts d'une société, droits économisés, années que l'économie paie
│           ├── estateDurability.js # Plan > Estate : deux générations, rendement réel nécessaire, simulation (lib/withdrawals.js) pour chaque enfant
│           ├── estateSettings.js   # réglages de Plan > Estate gardés sur le profil (estate), même schéma que backend/profiles/estate.py
│           ├── lineKeys.js         # une ligne de placement d'un relevé à l'autre (instrument, enveloppe, courtier, ticker), même clé que backend/wealth/daily.py
│           ├── splits.js           # divisions et regroupements de titres : ni un achat, ni une chute du prix (Performance, Volatility, corrélations, Snapshot)
│           ├── monthBridge.js      # Snapshot : pont du mois, en net (départ de « Ce mois-ci », versements de inout lus comme sur Performance, gain)
│           ├── usageRings.js       # Snapshot : financier et usage côte à côte, montants, parts et un anneau par type d'actif ou par sous-type pour chacun
│           ├── usageTable.js       # choix du patrimoine d'usage (menu de Charts) : types d'actifs puis sous-types (chacun sa ligne), montants, bien suivi, remarque sur un choix inhabituel
│           ├── monthAlerts.js      # Month review : alertes de tes positions, leurs seuils (ALERT_LIMITS) et leurs en-têtes (ALERT_TAGS)
│           ├── monthReviewAlerts.js # Month review : alertes du mois choisi (relevé manquant, ligne suspecte, versement oublié, prix figé, mouvement inhabituel, plus haut, pire et meilleur mois, palier)
│           ├── yearAlerts.js       # Annual review : alertes de l'année (relevés manquants, baisses, retraits, impôts)
│           ├── priceMoves.js       # alertes : mouvements inhabituels d'un sous-type, baisses depuis le plus haut de l'année
│           ├── recordCompare.js    # alertes et Month review : positions (ou un relevé) face au relevé d'avant, ligne par ligne (argent mis, gain), lignes suspectes
│           ├── alertsSeen.js       # alertes marquées « Vu », gardées par le navigateur
│           ├── benchmarks.js       # ETF de comparaison de Performance : liste, choix gardé par le navigateur, performance aux dates des relevés
│           ├── credits.js          # détail des prêts : taux (en % ou en fraction), mensualité constante, remboursement mois par mois, intérêts restants
│           ├── unrealized.js       # plus-values latentes : valeur de chaque ligne face au montant investi (colonne Invested), par enveloppe et au total
│           ├── fees.js             # frais de l'année : taux de la colonne Fees (history, portfolio, stock) × chaque relevé, au prorata du temps
│           ├── freedomMonths.js    # Annual review : mois de liberté gagnés (hausse du financier en mois de dépenses)
│           ├── income.js           # revenus de tes placements (onglet income) : type lu dans la colonne Type, total de l'année, par type, mois, source, rendement
│           ├── envelopeAccounts.js # plafonds et dates clés des enveloppes (onglet envelopes) : règles françaises connues (PEA, livrets, assurance vie…), reste à verser
│           ├── monthReview.js      # Month review : bilan d'un mois (financier et usage, sous-types, tickers, prix et mouvements, rang du mois)
│           ├── flowWealth.js       # Colonne « Patrimoine » de inout : lignes financières ou d'usage (Performance, versement de Plan)
│           ├── inoutScope.js       # « Entrées, sorties et impôts » de Flow : tout, financier ou usage (préférence du navigateur)
│           ├── annualReview.js     # Annual review : bilan d'une année, et d'une période quelconque pour Month review (départ, arrivée, relevés de la période, net, brut, financier, versements, retraits, impôts, gain, performance)
│           ├── taxes/              # page Taxes : rules.js (barème et taux par année), sales.js (ventes repérées et fourchettes), estimate.js (impôt de l'année et latent), text.js
│           ├── taxSettings.js      # page Taxes : revenus et situation par année, cases de la déclaration (profil)
│           ├── returns.js          # calculs de la page Performance : patrimoine net, versements, TWR, IRR, perte maximale, volatilité, Sharpe
│           ├── budgetSavings.js    # Budget : revenus, épargne (blocs Savings ou Épargne), dépenses, liquidités de portfolio, mois couverts
│           ├── flowSummary.js      # Flow : chiffres clés de la période, avec les calculs de Performance (lib/returns.js)
│           ├── strategy.js         # calculs de la page Strategy
│           ├── models.js           # Explore > Allocation : portefeuilles, répartitions, couleurs, comparaison avec ton patrimoine
│           ├── target.js           # Ta cible (Plan > Your plan) : catégories (libellés, couleurs), répartition actuelle, écart d'aujourd'hui (aussi sur Snapshot), projection à rendement constant et montants visés
│           ├── modelTarget.js      # Plan > Your plan : ta cible, chargée et enregistrée sur le profil
│           ├── sample.js           # données FICTIVES de la page de présentation
│           └── charts/             # une spécification par graphique, index.js (liste et cartes) ; correlation.js : corrélation entre placements (bas de Volatility) ; trendGap.js : écart de chaque placement à son cours moyen (Volatility) ; aides : sunburst, worldMap, assetDonut, evolution ; triangle.js : triangle rendement, sécurité, liquidité de Snapshot ; returns.js : graphiques de Performance ; backtest.js : courbes du Backtesting ; stress.js : barres du Stress testing ; scenarios.js : courbes des Scenarios ; parametric.js : frontière efficiente ; diversifier.js : frontière avec un actif diversifiant ; regimes.js : années classées par régime ; macro.js : éventail d'une variable macroéconomique ; macroBoard.js : un indicateur de la rubrique Macro, une courbe par zone, et son tableau ; income.js : revenus de l'année mois par mois (Annual review) ; firePensions.js : cumul des pensions par âge de départ (Your plan)
├── backup/
│   └── backup.sh                   # sauvegarde quotidienne de la base (service backup), 14 jours gardés
├── backups/                        # sauvegardes (créé par le service backup), NE PAS COMMITER
├── caddy/
│   ├── Caddyfile                   # HTTPS : domaine (DOMAIN), certificat Let's Encrypt automatique, HSTS
│   └── monitoring.caddy            # surveillance avec HTTPS : Grafana (GRAFANA_DOMAIN), métriques de Caddy (port 2020 interne)
├── nginx/
│   ├── default.conf
│   ├── behind-caddy.conf           # derrière Caddy : adresse réelle du client (real_ip)
│   └── stub-status.conf            # surveillance : compteurs de nginx, port 8080 réservé au réseau Docker
├── monitoring/                     # surveillance (voir « Surveillance »)
│   ├── prometheus/                 # prometheus.yml (cibles), alerts.yml (alertes), alerts.test.yml (leurs tests), entrypoint.sh
│   ├── alertmanager/               # entrypoint.sh (configuration écrite depuis le .env : mail, Telegram), templates/ (texte des notifications)
│   ├── grafana/                    # provisioning/ (source de données, dossiers), dashboards/vue-d-ensemble.json, fetch-dashboards.sh (tableaux de grafana.com)
│   ├── postgres/setup.sh           # utilisateur PostgreSQL en lecture seule pour postgres_exporter, pg_stat_statements
│   └── blackbox/blackbox.yml       # sonde HTTPS : réponse et expiration des certificats
├── .env                            # secrets, NE PAS COMMITER
├── .env.example                    # modèle du .env, avec les variables de la surveillance
├── .github/workflows/deploy.yml    # déploiement automatique à chaque merge sur main (voir « Déploiement automatique »)
├── .gitignore                      # exclut .env, backups/, clés SSH et fichiers de compte de service
├── docker-compose.yml              # les services (développement et base de la production)
├── docker-compose.prod.yml         # production : code de l'image, DEBUG et admin coupés, redémarrage automatique
├── docker-compose.https.yml        # en ligne : Caddy (HTTPS) devant nginx, DuckDNS (voir « Mise en ligne »)
├── docker-compose.monitoring.yml   # surveillance : Prometheus, Grafana, Alertmanager et collecteurs (voir « Surveillance »)
├── docker-compose.monitoring-https.yml  # surveillance en ligne : Grafana derrière Caddy, métriques de Caddy, certificats
├── init.sh
├── version.sh                      # numéro de la dernière PR mergée, affiché dans le pied de page (voir « Numéro de version »)
├── CLAUDE.md                       # consignes pour Claude : façon de travailler, couleurs, langues, droits d'accès, sécurité
└── README.md
```

## Prérequis

- Docker et Docker Compose v2 (`docker compose`)
- Un fichier `.env` à la racine (voir ci-dessous)
- Un Google Sheet partagé « Tous les utilisateurs disposant du lien », **ou** un compte Google pour lire ta feuille privée (voir « Google Sheets »)

## Configuration : fichier `.env`

Exemple minimal :

```env
# Django
SECRET_KEY=une_cle_longue_et_aleatoire
DEBUG=True
ALLOWED_HOSTS=localhost,127.0.0.1

# PostgreSQL (lu par le conteneur db ET par settings.py)
POSTGRES_DB=overfoliodb
POSTGRES_USER=overfoliouser
POSTGRES_PASSWORD=overfoliopwd

# Connexion avec Google (obligatoire : le site est réservé aux comptes connectés)
OWNER_EMAILS=toi@gmail.com       # propriétaire : accès complet ; les autres accès se donnent avec `manage.py access`
GOOGLE_OAUTH_CLIENT_ID=...apps.googleusercontent.com
GOOGLE_OAUTH_CLIENT_SECRET=...
GOOGLE_OAUTH_REDIRECT_URI=http://localhost/api/auth/google/callback/

# Mode « Compte Google » de la page GoogleSheet (facultatif, en plus des trois lignes ci-dessus)
GOOGLE_PICKER_API_KEY=...                 # clé API limitée à l'API Google Picker
GOOGLE_CLOUD_PROJECT_NUMBER=123456789012  # numéro (pas l'ID) du projet Google Cloud ; inutile si GOOGLE_OAUTH_CLIENT_ID commence par ce numéro
FIELD_ENCRYPTION_KEY=...                  # clé Fernet : chiffre les jetons du mode compte Google en base (obligatoire pour ce mode)
```

Générer une `SECRET_KEY` :

```bash
python3 -c "import secrets; print(secrets.token_urlsafe(50))"
```

### Variables optionnelles

| Variable | Défaut | Rôle |
|---|---|---|
| `DEBUG` | `False` | `True` seulement sur ton PC : pages d'erreur détaillées. Absente : désactivé. `docker-compose.prod.yml` la force à `False` |
| `ADMIN_ENABLED` | `False` | `True` : ouvre l'admin Django (`/admin/`). Coupé par défaut, et toujours en production : sa connexion par mot de passe ne passe pas par Google ni par les droits (`core/access.py`) |
| `COMPOSE_FILE` | vide | Lu par Docker Compose. `docker-compose.yml:docker-compose.prod.yml` sur le serveur : chaque `docker compose …` et `./init.sh` prennent alors les réglages de production (voir « Production ») |
| `GOOGLE_SHEET_ID` | vide | **Ne sert plus** : feuille de l'ancien mode sans compte. Chaque compte enregistre sa feuille sur la page GoogleSheet. À retirer du `.env` |
| `SHEET_SYNC_TABS` | `portfolio,inout,stock,budget,history` | **Ne sert plus** (ancien mode sans compte) : un compte part de la liste par défaut, puis règle ses onglets sur la page GoogleSheet, au-dessus de Tout actualiser |
| `SYNC_COOLDOWN_SECONDS` | `10` | Délai minimal entre deux synchronisations d'une même table |
| `OWNER_EMAILS` | vide | Adresses Google du ou des propriétaires, séparées par des virgules (majuscules ignorées) : accès complet, jamais bloquées ni supprimables par `manage.py access`. Les autres accès sont en base (voir « Comptes et droits ») ; changer cette ligne demande de recréer le backend |
| `CONTACT_EMAIL` | vide | Adresse des liens « Signaler un bug » et « Nous contacter » du pied de page (e-mail à l'administrateur). Vide : la première adresse de `OWNER_EMAILS` ; aucune adresse valable : la colonne Contact est cachée. **Montrée à tous**, connexion ou non : mets une adresse dédiée si tu ne veux pas exposer celle du compte propriétaire. Demande de recréer le backend |
| `LEGAL_NAME`, `LEGAL_STATUS`, `LEGAL_ADDRESS`, `LEGAL_DIRECTOR`, `LEGAL_HOST`, `LEGAL_MEDIATOR` | vides | Pages légales (`/legal`, `/privacy`, `/terms`) : éditeur (nom, statut et SIRET, adresse), directeur de la publication (vide : l'éditeur), hébergeur (nom, adresse, téléphone), médiateur de la consommation. **Montrées à tous**, jamais dans le dépôt. Vide : la page affiche « à compléter ». Demande de recréer le backend |
| `SEC_CONTACT` | vide | Page Legends : adresse e-mail de contact que la SEC demande à chaque programme qui la lit (envoyée à la SEC seulement). Vide : la page garde les positions livrées avec le site, sans les mettre à jour. `LEGENDS_FETCH=False` coupe tout téléchargement |
| `OPEN_SIGNUP` | `False` | `True` : tout compte Google (adresse vérifiée, non bloqué) peut se connecter et devient **membre** (page GoogleSheet seulement). `False` : seuls le propriétaire et les comptes avec un accès accordé (ou en attente) se connectent. À passer à `True` quand l'abonnement est en place ; demande de recréer le backend |
| `SUBSCRIPTION_REQUIRED` | `True` | `True` : l'accès complet demande un abonnement payé (ou un accès gratuit), comme décrit dans « Droits d'accès ». `False` : **tout compte connecté et non bloqué a les droits d'un abonné**, sans payer ; le code Stripe reste en place (page `/abonnement`, webhook, Admin) et remettre `True` rétablit l'abonnement. Qui peut se connecter dépend toujours de `OPEN_SIGNUP`. Demande de recréer le backend |
| `ALLOWED_EMAILS` | — | **Ne sert plus.** À la mise à jour, la migration `accounts 0003` a fait de chacune de ses adresses un accès gratuit en base (`*` n'est pas repris). Tant que la ligne reste dans `.env`, `manage.py check` et le démarrage le signalent (`overfolio.W001`) : la retirer |
| `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET` | vide | Client OAuth « Application Web » de Google Cloud, pour la connexion avec Google (voir « Connexion avec Google »). Vides : bouton grisé, personne ne peut se connecter |
| `GOOGLE_OAUTH_REDIRECT_URI` | vide | Adresse de retour après Google, **identique** à celle déclarée dans Google Cloud : `http://localhost/api/auth/google/callback/` (Docker), `http://localhost:5173/api/auth/google/callback/` (Vite en développement), `https://ton-domaine/api/auth/google/callback/` (production) |
| `GOOGLE_PICKER_API_KEY`, `GOOGLE_CLOUD_PROJECT_NUMBER` | vide | Mode « Compte Google » de la page GoogleSheet : clé API du sélecteur de fichiers de Google et numéro du projet (voir « Mode compte Google »). Le numéro est pris au début de `GOOGLE_OAUTH_CLIENT_ID` (`123456789012-….apps.googleusercontent.com`) quand il y est : `GOOGLE_CLOUD_PROJECT_NUMBER` ne sert qu'à défaut, et un écart est signalé au démarrage (`overfolio.W005`). Clé API vide : mode indisponible |
| `FIELD_ENCRYPTION_KEY` | vide | Clé de chiffrement des jetons du mode compte Google gardés en base (voir « Chiffrement des secrets »). À générer une fois : `python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"`. Plusieurs clés séparées par des virgules pendant une rotation. Vide : le mode compte Google est indisponible. **Secret** ; la changer sans garder l'ancienne oblige à autoriser de nouveau l'accès |
| `DOMAIN` | vide | Nom du site en ligne (ex. `overfolio-toi.duckdns.org`), sans `https://`. Obligatoire avec `docker-compose.https.yml` : Caddy en tire le certificat, et le backend `ALLOWED_HOSTS`, `CSRF_TRUSTED_ORIGINS`, `GOOGLE_OAUTH_REDIRECT_URI` et `COOKIE_SECURE=True` (voir « HTTPS et nom de domaine ») |
| `COMPOSE_PROFILES` | vide | Lu par Docker Compose. `duckdns` : lance la mise à jour de l'adresse IP du domaine DuckDNS |
| `DUCKDNS_SUBDOMAIN`, `DUCKDNS_TOKEN` | vide | Sous-domaine DuckDNS (`overfolio-toi` pour `overfolio-toi.duckdns.org`) et jeton du compte DuckDNS. **Secret** (le jeton) |
| `SECRET_KEY_FALLBACKS` | vide | Anciennes `SECRET_KEY`, séparées par des virgules, le temps d'un changement de `SECRET_KEY` : sessions encore valables, secrets en base encore lisibles (voir « Chiffrement des secrets ») |
| `COOKIE_SECURE` | `False` | `True` en production (HTTPS) : cookies de session et CSRF envoyés seulement en HTTPS |
| `CSRF_TRUSTED_ORIGINS` | celles de `CORS_ALLOWED_ORIGINS` (`http://localhost:5173,http://127.0.0.1:5173`) | Origines acceptées pour les requêtes qui modifient quand l'hôte reçu par Django diffère (proxy de Vite). En production derrière HTTPS : `https://ton-domaine`. En Docker seul (sans Vite), `CSRF_TRUSTED_ORIGINS=http://localhost` évite de faire confiance au port 5173, où une autre application pourrait tourner |
| `ALLOWED_HOSTS` | `localhost,127.0.0.1` | Noms et adresses par lesquels on ouvre le site. Pour y accéder depuis un téléphone du même Wi-Fi, ajouter l'adresse IP locale du PC (`ipconfig` sous Windows), par exemple `localhost,127.0.0.1,192.168.1.20`, puis ouvrir `http://192.168.1.20` sur le téléphone |
| `THROTTLE_USER`, `THROTTLE_ANON`, `THROTTLE_OPEN`, `THROTTLE_SYNC`, `THROTTLE_BILLING` | `600/min`, `60/min`, `300/min`, `30/hour`, `20/hour` | Limites de requêtes de l'API (`core/throttles.py`) : par compte connecté, par adresse IP sans session, par adresse IP sans session sur les lectures ouvertes à tous (démo), synchronisations par compte, et ouvertures de la page de paiement ou du portail Stripe par compte. Au-delà : 429 `throttled`. Format `nombre/période` (`s`, `min`, `hour`, `day`) |
| `STRIPE_SECRET_KEY` | vide | Clé secrète Stripe (`sk_test_…` pour les essais, `sk_live_…` en ligne ; une clé restreinte `rk_…` marche aussi). Vide : abonnement indisponible (503 `billing_not_configured`). Une clé réelle avec `DEBUG=True` empêche le démarrage. **Secret** |
| `STRIPE_WEBHOOK_SECRET` | vide | Secret de signature de l'endpoint webhook (`whsec_…`), donné par Stripe à la création de l'endpoint (ou par `stripe listen` en local). Sans lui, aucun événement n'est accepté. **Secret** |
| `STRIPE_PRICE_ID` | vide | Prix annuel de l'abonnement (`price_…`), créé dans le tableau de bord Stripe. Seul prix accepté : celui envoyé par le navigateur est ignoré |
| `STRIPE_TRIAL_DAYS` | `30` | Jours d'essai gratuit au premier abonnement d'un compte (un seul essai par compte). `0` : pas d'essai |
| `SHEET_TEMPLATE_URL` | vide | Feuille modèle proposée par la page Tutorial (bouton « Copier le modèle », qui ouvre « Créer une copie » de Google Sheets) : son lien, ou son seul identifiant. La feuille doit être partagée « Tous les utilisateurs disposant du lien » en **lecture**. Vide ou illisible : le Tutorial explique comment créer une feuille vierge. Demande de recréer le backend |
| `SITE_URL` | vide | Adresse publique du site, pour les retours depuis Stripe (`/abonnement?checkout=success`). Mise d'office à `https://${DOMAIN}` par `docker-compose.https.yml`. Vide : l'adresse de la requête (développement) |
| `GRAFANA_ADMIN_PASSWORD`, `POSTGRES_MONITOR_PASSWORD` | — | **Obligatoires avec `docker-compose.monitoring.yml`** : mot de passe du compte `admin` de Grafana, et de l'utilisateur PostgreSQL `overfolio_monitor` (lecture seule) de postgres_exporter. **Secrets**. Voir « Surveillance » |
| `GRAFANA_ADMIN_USER`, `PROMETHEUS_RETENTION` | `admin`, `15d` | Surveillance : nom du compte administrateur de Grafana (au premier démarrage seulement) ; durée de l'historique de Prometheus (`15d`, `30d`…) |
| `GRAFANA_DOMAIN` | vide | Obligatoire avec `docker-compose.monitoring-https.yml` : sous-domaine de Grafana, servi par Caddy en HTTPS (DuckDNS : `grafana.overfolio-toi.duckdns.org`) |
| `ALERT_EMAIL_TO`, `ALERT_SMTP_HOST`, `ALERT_SMTP_FROM`, `ALERT_SMTP_USER`, `ALERT_SMTP_PASSWORD` | vide | Alertes de la surveillance par mail : destinataire, serveur `hôte:port` (`smtp.gmail.com:587`), expéditeur, identifiant et mot de passe d'application. **Secret** (le mot de passe) |
| `ALERT_TELEGRAM_BOT_TOKEN`, `ALERT_TELEGRAM_CHAT_ID` | vide | Alertes de la surveillance sur Telegram : jeton du bot (**secret**) et numéro de la conversation |
| `GRAFANA_GOOGLE_ENABLED`, `GRAFANA_GOOGLE_CLIENT_ID`, `GRAFANA_GOOGLE_CLIENT_SECRET`, `GRAFANA_GOOGLE_ROLE_PATH` | vide | Option : connexion à Grafana avec Google, réservée aux adresses de la règle (voir « Surveillance ») |
| `GRAFANA_URL` | vide | Adresse de Grafana (`https://…`), montrée par la page Admin (bouton « Ouvrir Grafana »). Vide ou autre schéma que `http(s)` : rien n'est montré. Demande de recréer le backend |
| `PROMETHEUS_URL` | vide | Adresse de Prometheus, montrée par la page Admin seulement si `GRAFANA_URL` est réglée (par exemple `http://localhost:9090` au bout d'un tunnel SSH) |
| `TRUSTED_PROXIES` | `1` | Nombre de proxys devant Django (nginx). L'adresse du client utilisée par les limites est celle ajoutée par le dernier proxy dans `X-Forwarded-For`, jamais une valeur envoyée par le client |

Règles à respecter :

- Pas d'espaces autour du `=`.
- Fins de ligne Unix (LF). Vérifier avec `grep -c $'\r' .env` : le résultat doit être `0`.
- Les noms doivent être exacts (`POSTGRES_USER`, pas `POSTGRE_USER`).
- Un changement dans `.env` n'est pris en compte qu'après recréation du conteneur : `docker compose up -d --force-recreate backend`.
- Ne jamais commiter `.env` : il doit figurer dans `.gitignore`.

## Lancement

### Première installation ou reconstruction

```bash
chmod +x init.sh
./init.sh
```

Le script :

1. vérifie `.env` (présence, variables obligatoires, absence de CRLF) et la validité du compose ;
2. arrête les services et reconstruit les images ;
3. lance la stack et attend que l'application réponde (`/api/auth/me/`, ouverte sans session) ;
4. contrôle que le build du frontend a réussi et que les migrations sont appliquées ;
5. avec `--sync`, copie les onglets du Google Sheet en base.

Options :

```bash
./init.sh                      # lancement normal (données conservées)
./init.sh --sync               # lancement + synchronisation Google Sheets -> base de chaque compte (sync_sheets --all)
./init.sh --reset              # supprime les volumes : repart d'une base vide
./init.sh --reset --sync       # base vide, puis re-remplie depuis Google Sheets
./init.sh --no-cache           # reconstruit les images sans cache
```

> `--reset` supprime la base de données. À n'utiliser que si les données sont sans importance.

Après une reconstruction, si `/api/...` répond `502`, redémarre nginx : `docker compose restart nginx` (voir « Dépannage »).

### Lancement manuel

```bash
docker compose up --build -d
```

### Production

`docker-compose.prod.yml` complète `docker-compose.yml` pour un serveur :

- le backend tourne sur le code de son **image**, sans le dossier `backend/` du PC monté dedans ; une mise à jour du code demande donc `docker compose up -d --build` ;
- `DEBUG=False` et `ADMIN_ENABLED=False` sont **forcés**, quel que soit le `.env` ;
- chaque service redémarre seul après un plantage ou un redémarrage de la machine (`restart: unless-stopped`).

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```

Plus simple : `COMPOSE_FILE=docker-compose.yml:docker-compose.prod.yml` dans le `.env` du serveur, puis `docker compose up -d --build` ou `./init.sh` comme d'habitude. Il faut Docker Compose 2.24 ou plus (`docker compose version`), pour `!override`.

nginx ajoute à chaque réponse les en-têtes de sécurité :
- `X-Content-Type-Options: nosniff` ;
- `X-Frame-Options: DENY` : le site ne peut pas être affiché dans le cadre d'un autre site ;
- `Referrer-Policy: strict-origin-when-cross-origin` : un autre site ne reçoit que l'origine, ce qui suffit à la clé du Picker ;
- `Permissions-Policy` : caméra, micro, position et paiement coupés.

HSTS (HTTPS obligatoire) est posé par Caddy (voir « HTTPS et nom de domaine »). Pour ouvrir le site sur Internet, suis « Mise en ligne ».

### Accès

| URL | Contenu |
|---|---|
| http://localhost | Page de présentation, page d'arrivée du site (logo Overfolio de l'en-tête) : promesse, avantages, comment ça marche (quatre étapes), questions. Ouverte sans connexion : données fictives seulement |
| http://localhost/googlesheet | GoogleSheet : les onglets de la base (menu déroulant, recherche, pagination, bouton Tout actualiser) |
| http://localhost/charts | Rubrique Charts. Menu à gauche : Snapshot, Flow, Performance (onglets Month review, qui s'ouvre d'abord, Annual review, Taxes, Performance et Volatility), Strategy (avec Envelopes en onglet) et Budget ; la page choisie s'affiche à droite (Snapshot par défaut : le bilan du jour) |
| http://localhost/plan | Rubrique Plan (lien de l'en-tête), qui s'ouvre sur Your plan (`/plan/your-plan`, la seule page où l'on saisit, ta cible comprise), puis quatre pages, une question chacune : Projection (`/plan/projection`, où tu vas arriver, par cinq méthodes en onglets : Monte Carlo, Scenarios, Bootstrap, Regimes, Macro factors), Risk (`/plan/risk`, ce que tu peux perdre : Stress testing, Backtesting, Parametric), FIRE (`/plan/fire`, une explication de l'indépendance financière) et Estate (`/plan/estate`, page à venir) |
| http://localhost/macro | Rubrique Macro (lien de l'en-tête), qui s'ouvre sur Overview. Menu à gauche : Overview (`/macro/overview` : la conjoncture en un coup d'œil, horloge du cycle), Rates (`/macro/rates` : taux directeurs, taux de marché, pente de la courbe) , Inflation (`/macro/inflation`) Labor (`/macro/labor` : chômage, règle de Sahm, croissance) , Leading (`/macro/leading` : baromètre de récession, indicateur avancé, confiance) , Markets (`/macro/markets` : indices boursiers, VIX, or, pétrole, dollar) , Megatrends (`/macro/megatrends` : démographie, poids dans l'économie mondiale, dette publique, tes actions face au PIB mondial) et Calendar (`/macro/calendar` : dates des décisions des banques centrales) |
| http://localhost/abonnement | Abonnement : s'abonner, état de l'abonnement, « Gérer mon abonnement ». Là où mènent Charts et Plan pour un compte sans accès complet |
| http://localhost/newpage | Connexion avec un compte Google (bouton « Connexion » tout à droite de l'en-tête, puis « Se connecter avec Google ») |
| http://localhost/admin/ | Admin Django, avec `ADMIN_ENABLED=True` dans `.env` seulement (sinon 404) |

Le port 8000 du backend n'est **pas** exposé sur l'hôte : tout passe par nginx.

### Utilisation

1. **Brancher le Google Sheet** : une fois connecté, page GoogleSheet (`/googlesheet`), bloc « Connexion à Google Sheets » (voir « Google Sheets »).
2. **Copier les données en base** : bouton **Tout actualiser** de la même page (ou `./init.sh --sync`). Les graphiques lisent la base, pas le Google Sheet : sans cette étape, ils restent vides. Recommencer après chaque mise à jour de la feuille, ou automatiser (« Synchronisation automatique »).
3. **Lire les graphiques** : rubrique **Charts**, menu à gauche (Snapshot, Flow, Performance avec les onglets Month review, Annual review, Performance et Volatility, Strategy avec l'onglet Envelopes, Budget) ; elle s'ouvre sur Snapshot, le bilan du jour. Chaque graphique a une vue Tableau et une page d'explication (source des chiffres).
4. **Brut ou net** : le bouton **Brut / Net** en haut du menu de Charts choisit les montants de Flow, Snapshot et Envelopes : tes actifs seuls, ou actifs moins dettes (voir « Brut ou net »).
5. **Planifier** : rubrique **Plan**. Remplis ton plan une fois (objectif, épargne, dépenses, hypothèses…), dans Plan > Your plan ; chaque changement est enregistré aussitôt et s'annule (barre en bas de l'écran). Au bas de Your plan : ta répartition cible, comparée à celle d'aujourd'hui (les grands portefeuilles modèles sont dans Explore > Allocation). **Projection** : ta chance d'atteindre l'objectif, par cinq méthodes. **Risk** : ce que tu perdrais si une grande crise revenait, ce qu'aurait donné ta répartition depuis 1928, ta perte possible en un mois ou un an. **FIRE** : ce qu'est l'indépendance financière. **Estate** : à venir.
6. **Exporter en PDF** : « Tout le site en PDF », dans le menu du compte (bouton tout à droite de l'en-tête). Tout le site, une page web par page PDF, avec tes réglages du moment (voir « Le PDF »).
7. **Mode clair / sombre** : le site suit le réglage du système ; l'interrupteur « Mode sombre » du menu du compte force l'un ou l'autre, et le choix est gardé par le navigateur (et sur ton compte si tu es connecté).
8. **Se connecter** (obligatoire) : sans session, seules la présentation et `/newpage` s'ouvrent ; toute autre page mène à `/newpage`, « Continuer avec Google », avec une adresse qui a accès (propriétaire, ou accès accordé : voir « Comptes et droits »). Tes couleurs, ton mode clair / sombre, ta devise, ta langue et Privacy sont enregistrés sur ton compte et retrouvés sur tous tes appareils (voir « Connexion avec Google »).
9. **Devise** : la ligne « Devise » du menu du compte choisit la devise des pages Charts et Plan : l'euro par défaut, ou une des devises de la BCE. Les montants sont convertis au taux du jour de chaque relevé ; la page GoogleSheet reste en euros. Le choix est gardé par le navigateur, et sur ton compte si tu es connecté (voir « Devise d'affichage »).
10. **Langue** : français, anglais ou thaï, avec la ligne « Langue » du menu du compte. Au premier passage, le site prend la langue du navigateur si elle est proposée, sinon le français ; le choix est gardé par le navigateur, et sur ton compte si tu es connecté. Tout le site suit la langue : textes, graphiques, messages d'erreur, nombres et dates (voir « Langues »).

### Créer un compte administrateur

L'admin Django (`/admin/`) est coupé par défaut. Pour t'en servir sur ton PC : `ADMIN_ENABLED=True` dans `.env`, `docker compose up -d --force-recreate backend`, puis :

```bash
docker compose exec backend python manage.py createsuperuser
```

En production, il reste coupé (`docker-compose.prod.yml`). Les droits des comptes se gèrent avec `manage.py access` (voir « Comptes et droits ») ; l'admin les montre en lecture seule.

## Google Sheets

La rubrique **GoogleSheet** a un menu à gauche : **Tutorial** (`/googlesheet/tutorial`) fait copier la feuille modèle (`SHEET_TEMPLATE_URL` : onglets, colonnes, exemples et listes déroulantes déjà en place ; le site n'ouvre qu'un lien `https://docs.google.com/spreadsheets/d/…/copy`, avec `authuser=<adresse du compte connecté>` : la copie arrive dans le Drive du compte Google connecté à Overfolio, même si un autre compte est ouvert dans le navigateur), puis explique comment la remplir, onglet par onglet et colonne par colonne (onglets, colonnes et exemples dans `frontend/src/lib/sheetTutorial.js`, à tenir à jour avec `backend/googlesheet/schema.py`) ; **Connection** (`/googlesheet`) la branche ; **Demo** (`/googlesheet/demo`) montre Charts avec une feuille de démo, avant de brancher la sienne (voir « Feuilles de démo »).

Sur la page **Connection**, le bloc « Connexion à ta feuille » est toujours déplié. Il commence par le **mode de connexion**, trois cartes à choix unique toujours visibles ; seuls les champs du mode choisi s'affichent. Les onglets à synchroniser ne sont pas dans ce formulaire (voir « Onglets » ci-dessous) :

| Carte | Champs affichés |
|---|---|
| **1. Lien vers ton Google Sheet** | lien du Google Sheet |
| **2. Sélectionner depuis ton Drive** | compte connecté seulement : un bouton, « Choisir ma feuille » (la première fois, Google demande d'abord l'accord, puis le sélecteur de fichiers de Google s'ouvre tout seul). Overfolio n'a accès qu'à cette feuille, qui reste privée (voir « Mode compte Google ») |
| **3. Sélectionner un fichier Excel sur ton ordinateur** | « Choisir un fichier » (.xlsx), puis « Importer » ; le fichier déjà importé, son nom et sa date ; « Effacer ces paramètres » (voir « Mode fichier Excel ») |

Côté serveur, le mode en vigueur se déduit des valeurs enregistrées (`_mode()` dans `backend/googlesheet/config.py`) :

| Mode | Quand | Ce qu'il faut | La feuille |
|---|---|---|---|
| **Lien public** (`public_link`) | un lien enregistré | seulement le **lien** du Google Sheet | partagée « Tous les utilisateurs disposant du lien » : **tout le monde peut la lire avec le lien** |
| **Compte Google** (`google`) | compte connecté, feuille choisie dans le sélecteur de Google | se connecter avec Google, autoriser l'accès, choisir la feuille | **privée**, lue avec ton compte ; Overfolio ne voit que ce fichier (scope `drive.file`) |
| **Fichier Excel** (`excel`) | `method` = `excel` et un fichier importé | un fichier `.xlsx` sur l'ordinateur | **rien à partager** : Overfolio en garde une copie (table `googlesheet_sheetworkbook`), à réimporter quand le fichier change |

```
lien seul ─────────────────► export Excel de toute la feuille ──┐
                              (docs.google.com/…/export?format=xlsx)│
fichier .xlsx importé ──────► copie gardée en base ──────────────────├─► mêmes lignes ─► base (sync)
compte Google + feuille choisie ──► API Google Sheets (gspread) ───┘
```

**Lien public** : colle le lien sur la page **GoogleSheet**, enregistre, puis Tout actualiser. Google exporte toute la feuille en un fichier Excel (tous les onglets, valeurs calculées) : les nombres arrivent en nombres, les dates en `AAAA-MM-JJ`, comme avec l'API. Si la feuille n'est pas partagée par lien, la synchronisation l'explique (`sheet_not_public`). À n'utiliser que si tu acceptes que quiconque a le lien voie la feuille, par exemple pour lire la feuille que quelqu'un t'a partagée par lien.

**Mode fichier Excel** : pour qui tient son patrimoine dans Excel (ou LibreOffice, Numbers : enregistrer au format Excel). Carte **3**, « Choisir un fichier », puis « Importer » : le fichier part au serveur (`POST /api/sheet-config/excel/`, champ `file`), qui le vérifie (classeur `.xlsx` ou `.xlsm` contenant `xl/workbook.xml`, 10 Mo au plus, 100 Mo une fois décompressé, au moins un onglet), le garde à la place du précédent, passe la configuration en mode Excel (`method` = `excel`, `doc_name` = nom du fichier) et lit aussitôt ses onglets, comme Tout actualiser. Un fichier refusé ne change rien (`excel_file_required`, `excel_too_big`, `excel_not_xlsx`, `excel_unreadable`, `no_tabs`). Ensuite, Tout actualiser et « Proposer les onglets du document » relisent la copie gardée ; quand le fichier change sur l'ordinateur, il faut l'importer de nouveau. Les onglets et colonnes sont ceux d'une feuille Google, lus par le même code que l'export du lien public (`services.WorkbookSpreadsheet`) : nombres en nombres, dates en `AAAA-MM-JJ`, formules à leur valeur enregistrée dans le fichier. Le document s'appelle toujours `excel` (`SheetTable.source`) : un nouvel import remplace le même document, comme une feuille Google mise à jour ; les tables d'une feuille Google lue avant sont retirées. Passer au lien ou au Drive, ou « Effacer ces paramètres », supprime le fichier gardé ; supprimer le compte aussi.

**Ancien mode « compte de service »** : il a été retiré. À la mise à jour, la migration `googlesheet 0010` efface de la base le compte de service enregistré (clé privée comprise). Une configuration qui avait aussi un lien est désormais lue par ce lien : si la feuille n'est pas partagée par lien, la synchronisation le dit ; passe alors au mode compte Google, qui la lit sans la rendre publique. Les variables `TYPE`, `PROJECT_ID`, `PRIVATE_KEY_ID`, `PRIVATE_KEY`, `CLIENT_EMAIL`, `CLIENT_ID`, `AUTH_URI`, `TOKEN_URI`, `AUTH_PROVIDER_X509_CERT_URL`, `CLIENT_X509_CERT_URL`, `UNIVERSE_DOMAIN` et `GOOGLE_SHEET_DOC_NAME` du `.env` ne servent plus : les retirer. Dans Google Cloud, le compte de service et ses clés peuvent être supprimés.

**Onglets** : ils se règlent sur la page **GoogleSheet**, juste au-dessus de **Tout actualiser**, à part du formulaire de connexion. Le champ « Onglets à synchroniser » (noms séparés par des virgules, bouton Enregistrer) et, juste en dessous, « Proposer les onglets du document », qui lit les onglets de la feuille enregistrée (dans les trois modes) et les présente en cases à cocher. Cocher ou décocher une case enregistre la liste aussitôt. La liste **suit le document** : dès que ses onglets sont lus, ceux qui n'y existent pas (ceux d'un ancien document) sont retirés de « Onglets à synchroniser », et s'il n'en reste aucun, tous les onglets du document sont pris ; c'est enregistré aussitôt. Quand tu enregistres un autre document dans la connexion, ses onglets sont lus tout de suite. Les tables de l'ancien document disparaissent de la base au prochain Tout actualiser.

### Par compte

Le site est réservé aux comptes connectés (voir « Connexion avec Google ») : chacun a **sa propre configuration et ses propres données** : sa ligne `googlesheet_sheetconfig`, ses tables `googlesheet_sheettable`, invisibles pour les autres comptes. Un compte part de zéro : le `.env` n'a aucune feuille à lui prêter, et les lignes sans compte d'une ancienne installation ne sont jamais lues (`delete_site_data` les supprime). Côté serveur, tout passe par le propriétaire de la requête (`config.request_owner(request)` : l'utilisateur connecté ; sans session, l'API répond 401 avant). Sa configuration est lue **une fois** par requête : `config.load_settings(owner)` renvoie un `SheetSettings` (valeurs enregistrées, `source` `page` ou `none`, `mode`, `sheet_id`, `tabs`, `credentials`, propriétaire), en lecture seule, que `data_views.py` passe tel quel à `services.open_spreadsheet()` et à `sync.sync_sheets()`. La commande `sync_sheets` travaille pour un compte (`--email`) ou pour tous (`--all`).

**Session finie pendant que la page est ouverte** : la modification suivante (enregistrer, effacer, onglets, Tout actualiser) reçoit 401 `login_required`, rien n'est écrit, et le site renvoie vers la page de connexion. Il n'y a plus de configuration du site où elle pourrait atterrir.

### Mode compte Google

1. Se connecter avec Google (bouton **Connexion** tout à droite de l'en-tête, puis « Se connecter avec Google »).
2. Page **GoogleSheet**, carte **2. Feuille choisie**, bouton **Choisir ma feuille**. Sans accès accordé, il mène d'abord chez Google (`/api/auth/google/drive/start/?next=/googlesheet?mode=google%26pick=1`) : Google demande l'accord pour « les fichiers Google Drive que tu utilises avec cette application » (scope `drive.file`). Overfolio garde un jeton de rafraîchissement **chiffré** (`FIELD_ENCRYPTION_KEY`), jamais renvoyé au navigateur.
3. Au retour (`?google=connected&pick=1`), ou d'un clic quand l'accès est déjà accordé, le sélecteur de fichiers de Google s'ouvre (`lib/googlePicker.js`, script `apis.google.com/js/api.js`) avec un jeton d'accès court donné par `GET /api/auth/google/picker-token/`. La feuille choisie est enregistrée (`PUT /api/sheet-config/` avec `method: "google"`) **seulement si elle s'ouvre** avec l'accès accordé (`services.verify_google_sheet`) : choisir un fichier dans le sélecteur donne à Overfolio l'accès à ce fichier, à condition que `GOOGLE_CLOUD_PROJECT_NUMBER` soit le numéro du projet du client OAuth. Sinon : 409 `google_sheet_not_granted`, rien n'est écrit (la feuille déjà enregistrée est gardée), et le log du serveur dit quoi vérifier. Google injoignable à ce moment : la feuille est enregistrée.
4. Choisir les onglets, puis **Tout actualiser** : les onglets sont lus avec ton compte Google (gspread).

**Retirer l'accès** le révoque chez Google et l'oublie en base ; si l'accès est retiré depuis le compte Google (réponse `invalid_grant`), la synchronisation le détecte (`google_access_revoked`) et la page repropose de l'autoriser. Dans ces cas (Retirer l'accès, accès retiré dans le compte Google, case Drive décochée, et feuille qui ne s'ouvre plus : `google_sheet_not_found`, fichier supprimé ou accès accordé de nouveau après un retrait fait dans le compte Google), Google oublie aussi les fichiers choisis : la feuille choisie est effacée de la configuration (`drive.drop_chosen_sheet` ; onglets à synchroniser et données en base gardés), et la page redemande de la choisir après la nouvelle autorisation, au lieu de « Feuille introuvable ou plus autorisée ». Sans feuille choisie, lire les onglets répond 409 `no_access_configured`. Quand une lecture (Proposer les onglets, Tout actualiser) tombe sur une feuille oubliée, l'étape 2 relit aussitôt la configuration et affiche « Choisir ma feuille » avec la raison (`SheetSettings.vue`, `sheetNoLongerReadable`). Enregistrer une feuille à l'étape 2, même la même, remet l'étape 3 à zéro et relit ses onglets. Sur la page, « Proposer les onglets du document » est alors grisé, avec « Choisis d'abord ta feuille, à l'étape 2 » (`SyncTabs.vue`, prop `hasDocument`). Une erreur passagère de Google garde l'accès (`google_unreachable`). Si `FIELD_ENCRYPTION_KEY` change, les accès gardés sont oubliés et la page repropose l'autorisation. L'admin Django n'affiche jamais le jeton chiffré.

À créer dans Google Cloud, en plus du client OAuth (voir « Connexion avec Google ») :
- **API et services → Bibliothèque** : activer **Google Picker API**, **Google Sheets API** et **Google Drive API**.
- **Écran de consentement OAuth → Accès aux données** : ajouter le scope `.../auth/drive.file` (non sensible : pas de validation Google demandée).
- **Identifiants → Créer des identifiants → Clé API** : la limiter à l'**API Google Picker** et aux sites `http://localhost/*`, `http://localhost:5173/*`, `https://ton-domaine/*` ; la copier dans `GOOGLE_PICKER_API_KEY`.
- **Numéro du projet** : celui du projet du **client OAuth**, le seul à qui le sélecteur accorde l'accès au fichier choisi. Overfolio le lit au début de `GOOGLE_OAUTH_CLIENT_ID` (`123456789012-abc….apps.googleusercontent.com`) ; `GOOGLE_CLOUD_PROJECT_NUMBER` (tableau de bord du projet, « Numéro du projet », que des chiffres) ne sert que si l'identifiant ne commence pas par un numéro, et un numéro différent de celui du client est signalé au démarrage (`overfolio.W005`). La clé API vient du même projet. L'ID du projet (`overfolio-123456`) désactive le mode et le démarrage le signale (`overfolio.W004`).
- Une feuille qui répond 403 est traitée comme introuvable (`google_sheet_not_found`, feuille oubliée), sauf si Google dit que l'**API Google Sheets** n'est pas activée dans le projet : 503 `google_sheets_api_disabled`, la feuille est gardée (avant, une erreur 500).
- Générer `FIELD_ENCRYPTION_KEY` (commande dans « Variables optionnelles »).

### Suivi des étapes de la connexion

Sous le menu de gauche de GoogleSheet, sur la page Connection (`components/ConnectionSteps.vue`, que `SourcePage.vue` envoie par `Teleport` dans l'emplacement `googlesheet-etapes` de `SheetLayout.vue`, au-dessus des couleurs des actifs ; collé en haut avec le menu tant que la colonne tient dans l'écran ; plus haute (couleurs des actifs déroulées), elle défile avec la page, sans barre de défilement à elle (`SectionLayout.vue`) ; sous les onglets sur mobile), un suivi dit où en est le chargement de la feuille dans la base :

| Étape | Faite quand… | Résumé quand elle est faite |
|---|---|---|
| 1. Mode de connexion | un mode est choisi dans les cartes (lien, Drive, fichier Excel), même pas encore enregistré, et il est utilisable sur ce serveur (Drive sans réglages Google : « choisis le lien ou un fichier Excel ») | le mode |
| 2. Feuille choisie (« Fichier importé » en mode Excel) | une feuille est enregistrée **dans ce mode** (choisir un autre mode la remet à faire) **et encore lisible** : Drive, compte connecté et accès accordé (sinon « Connecte-toi avec Google », « Autorise l'accès à ta feuille » ou, accès retiré après le choix, « Accès retiré : autorise de nouveau l'accès ») ; Excel, fichier encore gardé par le serveur (sinon « Fichier introuvable ») | le nom de la feuille ou du fichier |
| 3. Onglets | la liste des onglets à synchroniser n'est pas vide | le nombre d'onglets |
| 4. Actualisation | chaque onglet de la liste est en base **et lu dans le document configuré** (`current` de `GET /api/data/` ; onglets d'une autre feuille ou d'un autre fichier : « actualise ») **et chargé aujourd'hui** (jour du calendrier, à l'heure du navigateur) : un chargement d'un jour d'avant n'est plus à jour, l'étape redevient en cours, sans rond vert ni « Tout est prêt » (« Pas à jour : chargé le … Clique sur « Tout actualiser » », date du plus ancien onglet) ; page restée ouverte, l'heure est relue chaque minute ; réenregistrer la même feuille ou les mêmes onglets ne demande pas d'actualiser | date du dernier chargement et nombre d'onglets en base |

- **Il se replie** en cliquant sur son titre (« Ta feuille vers Overfolio »), sans cadre, comme les couleurs des actifs et « Financier ou usage ». Replié, le titre garde l'état en dessous : « Étape n sur 4 » ou « Tout est prêt ». Ouvert sur grand écran sauf si tu l'as replié (préférence `sheetSteps` du navigateur), replié sur petit écran.
- Une étape pas faite pour une raison précise l'affiche à la place du texte habituel (`info.reason`, textes `connectionSteps.reasons`).
- Une étape n'est faite que si celles d'avant le sont ; la première qui ne l'est pas est **en cours** (rond bleu), les suivantes **à venir** (gris), les faites ont un rond vert coché et leur résultat. En haut, « Étape n sur 4 » et une barre de progression ; en bas, un lien vers la prochaine étape, ou « Tes données sont en base ».
- La page suit le même ordre : **une carte par étape** (`components/StepCard.vue`), avec le même rond numéroté (coché quand l'étape est faite), le même titre et l'état (Fait, En cours, À venir) : 1. Mode de connexion (avec l'état des paramètres en vigueur) et 2. Feuille choisie ou Fichier importé (`SheetSettings.vue`), 3. Onglets (`SyncTabs.vue`), 4. Actualisation (Tout actualiser, onglet affiché, recherche, tableau).
- Chaque étape du suivi mène à sa carte (ancres `etape-mode`, `etape-fichier`, `etape-onglets`, `etape-actualisation`, id des cartes), qui prend le focus.
- Calcul : `connectionSteps()` de `lib/connectionSteps.js`, à partir de la configuration (`GET /api/sheet-config/`), du mode choisi dans le formulaire (événement `method` de `SheetSettings.vue`), de la liste des onglets et des onglets en base (`GET /api/data/`). Rien de nouveau côté serveur.

### Paramètres saisis sur la page GoogleSheet

Chaque compte règle sa feuille sur la page GoogleSheet ; le `.env` n'y est pour rien (`GOOGLE_SHEET_ID` et `SHEET_SYNC_TABS` ne servent plus) :

- Les champs sont préremplis avec les valeurs enregistrées ; un nouveau compte part de zéro.
- **Enregistrer** les écrit en base (table `googlesheet_sheetconfig`, une ligne par compte). Elles servent aussitôt à Tout actualiser et à la commande `sync_sheets`, sans redémarrer le backend.
- **Effacer ces paramètres** efface la ligne du compte.
- Le lien accepte l'adresse complète du Google Sheet ou son seul identifiant.
- Les **onglets à synchroniser** (`SHEET_SYNC_TABS`) ne font pas partie du formulaire de connexion : ils s'enregistrent seuls, au-dessus de Tout actualiser (`PUT /api/sheet-config/tabs/`). Le formulaire de connexion garde la liste enregistrée. Enregistrer les onglets alors que rien n'était enregistré crée la ligne du compte.

API : `GET /api/sheet-config/` (valeurs), `PUT /api/sheet-config/` (enregistre ; 400 avec `fields` si la saisie est incomplète), `DELETE /api/sheet-config/` (efface la ligne du compte). Toujours celles du compte connecté.

Sans session, cette route répond 401 comme toute l'API : la configuration d'un compte n'est accessible qu'à ce compte.

Onglets utilisés :

| Onglet | Contenu | Utilisé par |
|---|---|---|
| `portfolio` | Positions actuelles (en-tête en ligne 2, la ligne 1 est une synthèse) | Snapshot, Strategy (anneaux et carte du monde), Envelopes, départ de ton plan, mois prochain de Flow et Envelopes |
| `history` | Historique des relevés (et tes objectifs : lignes avec seulement une date et un montant). Les lignes du mois prochain, recopiées de `portfolio`, ne sont plus nécessaires : le site les tire de `portfolio` (voir « Le mois prochain dans Flow et Envelopes »). S'appelait `_history` avant : voir la note sous ce tableau | Flow, Envelopes, Volatility, variations de Snapshot, objectif proposé dans ton plan |
| `inout` | Entrées et sorties d'argent (colonnes date, in, out, tax et, facultative, `patrimoine` : financier ou usage) | Graphique Entrées, sorties et impôts de Flow, versement proposé dans ton plan |
| `budget` | Budget : de quelle source vers quelle destination (la destination de ton épargne s'appelle `Savings` ou `Épargne`) | Flux du budget, ton épargne du mois |
| `envelopes` | Facultatif : une ligne par enveloppe, avec sa date d'ouverture et ses versements cumulés (plafond et type au besoin) | Plafonds et dates clés d'Envelopes |
| `income` | Facultatif : une ligne par revenu reçu (date, type, montant ; instrument et enveloppe au besoin) | Revenus de tes placements d'Annual review |
| `stock` | Valeurs suivies | Strategy (secteur, moat, note…), page GoogleSheet |

> **Ancien nom `_history`** : l'onglet d'historique s'appelle désormais `history`. Renomme l'onglet `_history` en `history` dans ta feuille Google. À la mise à jour, la base suit seule (migration `googlesheet 0005`) : les tables `_history` déjà synchronisées deviennent `history`, et `_history` est remplacé par `history` dans les listes d'onglets à synchroniser enregistrées. Seule la feuille est à renommer. Si tu as `SHEET_SYNC_TABS` dans `.env`, remplace-y aussi `_history` par `history`.

La lecture détecte seule la ligne d'en-tête. Les nombres sont lus en valeurs brutes (pas de format régional ni de symbole monétaire). Les dates sont lues d'après leur valeur, pas leur affichage : `7/1/2026` dans une feuille américaine donne bien le 1er juillet, avec un compte Google (`_read_values` de `googlesheet/services.py`, deux lectures par onglet) comme par lien public.

### Relevé du mois (GoogleSheet > Monthly copy)

Chaque mois, le relevé de `history` se faisait à la main : copier les lignes de `portfolio` (sans la colonne A), puis les coller **en valeurs seulement** sous la dernière ligne de `history`. La page `/googlesheet/monthly-copy` (`views/SheetMonthlyCopyPage.vue`) le fait en un clic, dans la feuille Google elle-même (`backend/googlesheet/history_copy.py`, `GET` et `POST /api/data/history-copy/`).

- **Seulement avec une feuille lue avec le compte Google** (mode « compte Google » de Connection : droit `drive.file`, lecture et écriture du fichier choisi dans le sélecteur, déjà demandé). Avec un lien public ou un fichier Excel, le site ne peut pas écrire : la page le dit.
- **La copie** : les lignes de `portfolio` sous son en-tête, jusqu'à la dernière remplie, de la colonne B à la dernière colonne nommée ; collées à partir de la colonne A de `history`, sous sa dernière ligne remplie. Requête `copyPaste` de l'API Google Sheets en `PASTE_VALUES` : comme « Coller les valeurs seulement » (Ctrl+Maj+V), formats et formules de `history` ne bougent pas. `history` est agrandi s'il manque des lignes.
- **Aperçu d'abord** (à l'ouverture de la page, rien d'écrit) : nombre de lignes et de colonnes, plage copiée (`portfolio!B2:R40`), première ligne de destination, date des positions. Les **en-têtes** sont comparés colonne à colonne (B de `portfolio` avec A de `history`…), deux noms connus de la même colonne se valent (`Envelope` et `Enveloppe`) : un écart est listé, sans bloquer.
- **Pas de double relevé** : si `history` a déjà des lignes datées comme celles de `portfolio`, la copie est refusée (409 `history_copy_duplicate`) tant que la case « Copier quand même » n'est pas cochée. Si `portfolio` a changé de nombre de lignes depuis l'aperçu : 409 `history_copy_changed`. Deux copies rapprochées : 429 `history_copy_running`.
- **Ensuite** : `history` est actualisée sur le site si elle est dans la liste des onglets ; sinon la page propose Tout actualiser. Annuler : Ctrl+Z dans Google Sheets, ou supprimer les lignes ajoutées.
- C'est la seule écriture du site dans la feuille, et seulement sur ce clic : les textes de l'accueil et du pied de page le disent.

### Feuilles de démo

Page **GoogleSheet > Demo** (`/googlesheet/demo`) : pour voir ce que donne le site avant (ou sans) brancher sa feuille, on choisit un **profil type** et toute la rubrique **Charts** s'affiche avec sa feuille, comme avec l'abonnement. Les données sont **fictives** : aucune ne vient d'une vraie personne.

| Profil | Situation | Page conseillée |
|---|---|---|
| `starter` Premier salaire | Livret A, LEP, PEA avec un ETF Monde acheté chaque mois, un peu de Bitcoin ; 24 relevés | Flow |
| `young` Jeune actif | PEA, assurance vie, livret pour un apport, crypto ; 36 relevés | Performance |
| `family` Couple propriétaire | maison et crédit, prêt auto, PEE, PER, assurance vie ; 48 relevés | Envelopes (et Brut / Net) |
| `picker` Stock picker | une quinzaine d'actions dans le PEA et le CTO, avec Ticker, Sector, Moat, Rating, Business, Exchange ; 36 relevés | Strategy |
| `fire` Objectif FIRE | ETF, obligations, SCPI, appartement loué et son crédit, or, Bitcoin ; 60 relevés | Volatility |
| `retire` Proche de la retraite | fonds euros, fonds obligataire dans le PER, maison payée, ETF, or ; 60 relevés | Snapshot |

- **Frais** : la colonne `Fees` de `portfolio` donne les frais annuels des fonds (`FEE_RATES` : ETF de 0,07 à 0,2 %, fonds euros 0,6 %, fonds d'épargne salariale 0,9 %, fonds obligataire 0,8 %, or en ETC 0,12 %) ; actions en direct, livrets, immobilier et crypto n'en ont pas. `VERSION` passe à 7.
- **Revenus** : un onglet `income` (`Date`, `Type`, `Instrument`, `Envelope`, `Amount`) : loyer du logement loué chaque mois (5 % par an de sa valeur), distributions de la SCPI chaque trimestre (4,5 %), dividendes des actions du PEA en mai (2,5 %) et de celles du CTO chaque trimestre (1,6 % par an), intérêts des livrets et du fonds euros en décembre (`_income`). Les ETF des démos sont capitalisants : pas de dividende. `VERSION` passe à 6.
- **Enveloppes** : un onglet `envelopes` (`Envelope`, `Opened`, `Contributions`) donne pour chaque enveloppe de `portfolio` sa date d'ouverture (quelques années avant le premier relevé pour l'assurance vie, les livrets, le PEA… : `OPENED_YEARS_BEFORE`, une date clé passée et une à venir) et ses versements cumulés (le montant investi de ses lignes) ; `VERSION` passe à 5.
- **Prêts** : leur ligne de `portfolio` donne aussi `Rate`, `Payment` (capital du mois + intérêts du mois) et `End Date` (quand le capital est remboursé) ; `VERSION` passe à 3.
- **Montant investi** : l'onglet `portfolio` des démos a une colonne `Invested` (parts de départ et parts achetées, chacune au prix du jour de l'achat), pour montrer les plus-values latentes ; `VERSION` passe à 2 pour que les feuilles déjà écrites soient refaites.
- **Où sont les profils** : `backend/demo/profiles.py`, une ligne par placement (quantité, prix de départ, hausse moyenne par mois, à-coups, parts achetées chaque mois) ou par dette (montant dû, capital remboursé chaque mois), et le budget du mois. `build_tables` en tire les onglets `portfolio` (positions du dernier relevé, datées du jour), `history` (un relevé par mois, le 1er), `inout` (parts achetées et capital remboursé : la page Performance les met à part), `budget`, `envelopes` et `income`, avec les colonnes du tutoriel. Leurs textes (nom, situation, histoire) sont dans la rubrique `demo.profiles` des fichiers de langue ; les données de la feuille, elles, ne se traduisent pas.
- **Comme une vraie feuille** : chaque profil a son propriétaire, un compte Django inactif `demo-<profil>` (sans mot de passe utilisable ni compte Google : il ne peut pas se connecter et n'apparaît pas dans la page Admin). Ses tables sont écrites en base à la première demande du mois (`demo/services.py`, sous verrou), puis le signal `tables_synced` calcule les devises et le total du jour, comme après une synchronisation. `GET /api/demo/<profil>/data/<onglet>/` renvoie la même réponse que `/api/data/<onglet>/` : devise d'affichage, mois prochain de Flow, colonnes de « Patrimoine par devise »… Changer un profil : augmenter `VERSION` dans `profiles.py`, les tables sont refaites à la demande suivante.
- **Mode démo** (`frontend/src/lib/demo.js`) : « Explorer Charts » (page Demo) garde le profil choisi dans le navigateur (préférence `demo`) et ouvre sa page conseillée. `GraphiquesLayout.vue` fournit le profil à ses pages (`provide`), et `useTable` lit alors la feuille de démo. Seule la rubrique Charts passe en démo : la page GoogleSheet garde ta feuille. **Pendant la démo, Plan et Explore sont fermés** (`DEMO_LOCKED`, `demoLockedSection` de `lib/demo.js`) : dans l'en-tête (`Header.vue`), grisés et sans lien, avec la raison au survol et pour les lecteurs d'écran (dans le menu mobile, écrite sous le nom) ; par leur adresse, la garde du routeur (`guardTarget` de `lib/access.js`, Resources compris bien que publique, pour un compte connecté) mène à la page Demo (`?locked=plan`…), qui le dit (« Plan n'est pas accessible pendant la démo. Quitte la démo pour y revenir. ») ; l'export PDF de tout le site les saute (`sitePages` de `lib/pdfExport.js`). Un bandeau (`DemoBanner.vue`) rappelle le profil et ces rubriques fermées, avec un seul bouton : Quitter la démo (pour changer de profil, revenir sur la page Demo), qui les rouvre.
- **Accès** : la page Demo et `/api/demo/` sont ouvertes à tous, même sans compte (`Anyone` de `core/access.py`, limite `THROTTLE_OPEN` par adresse IP) ; un profil de démo choisi ouvre Charts aux membres et aux visiteurs (garde du routeur), mais le serveur ne leur donne que les feuilles de démo, jamais `/api/data/`. Un visiteur règle les graphiques pour la durée de sa visite (rien n'est envoyé au serveur), et le bandeau lui propose « Connexion ». En quittant la démo, un membre ou un visiteur revient sur la page Demo ; un compte avec accès complet retrouve sa feuille sur la même page.

## Connexion avec Google

La connexion est **obligatoire** : le site est réservé aux comptes Google qui ont un accès complet (voir « Comptes et droits »). Sans session, seules la page de présentation (`/`, données fictives, aucun appel à l'API) et `/newpage` s'ouvrent ; toute autre page renvoie vers `/newpage`, qui ramène ensuite sur la page demandée (garde du routeur, `frontend/src/router/index.ts`), et l'API répond 401 `login_required`. Chaque compte a son **profil en base** : couleurs des types d'actifs, mode clair / sombre et devise d'affichage, retrouvés sur tous ses appareils.

- **Droits** : vérifiés au retour de Google (une adresse sans accès revient sur `/newpage?error=email_not_allowed`, un compte bloqué sur `?error=account_blocked`, sans qu'aucun compte soit créé) puis à chaque requête (`core/access.py`, permission `SignedIn`, par défaut pour toute l'API). Retirer un accès ou bloquer un compte (`manage.py access`) le coupe à la requête suivante, sans redémarrer : l'API répond 403 `email_not_allowed` ou `account_blocked` et le site revient à `/newpage`.
- **Routes ouvertes sans session** : `GET /api/auth/me/`, `POST /api/auth/logout/`, `GET /api/auth/google/start/` et `/callback/`. Toute nouvelle route exige un compte sans rien ajouter.

### Ce qui se passe

```
En-tête « Connexion » ──► /newpage ──► « Continuer avec Google »
   ──► GET /api/auth/google/start/?next=/page      state + vérificateur PKCE gardés en session
   ──► accounts.google.com (choix du compte, accord)
   ──► GET /api/auth/google/callback/?state&code   state vérifié, code échangé (avec PKCE),
                                                   jeton d'identité vérifié (signature, destinataire, e-mail vérifié)
   ──► compte retrouvé par son identifiant Google (`sub`) ou créé ; session Django ouverte
   ──► retour sur /page                            en cas d'échec : /newpage?error=<code>, message traduit
```

- **Compte** : un utilisateur Django par compte Google, retrouvé par `sub` (jamais par l'e-mail, qui peut changer). Pas de mot de passe. E-mail, nom et photo sont remis à jour à chaque connexion (`accounts_googleaccount`).
- **Première connexion** : le nouveau profil reprend une fois les réglages de ce navigateur s'il en avait (mode clair / sombre, devise d'affichage, langue, Privacy). Ensuite, chaque profil vit sa vie.
- **Jetons Google** : la connexion ne demande que l'identité (`openid`, e-mail, profil), sans accès hors ligne ; aucun jeton n'est gardé. Seul le mode compte Google de la page GoogleSheet, s'il est autorisé, garde un jeton de rafraîchissement, chiffré (voir « Mode 3 : compte Google »).
- **Session** : cookie `sessionid` (HttpOnly, SameSite=Lax, 30 jours, `Secure` avec `COOKIE_SECURE=True`). Avec une session ouverte, toute requête qui modifie exige le jeton CSRF : le site le lit dans le cookie `csrftoken` (posé par `GET /api/auth/me/`) et l'envoie dans l'en-tête `X-CSRFToken` (`frontend/src/lib/api.js`).
- **Feuille et données** : chaque compte a sa configuration GoogleSheet et ses données synchronisées, invisibles pour les autres (voir « Par compte »).
- **Déconnexion** : la page est rechargée et revient à `/newpage`, pour qu'aucune donnée du compte ne reste affichée. Une session expirée fait de même au premier appel refusé (`lib/api.js`).
- **Administrateur** : une session ouverte sur `/admin/` vaut aussi pour le site (même domaine) : l'administrateur y voit son propre profil.
- **Menu du compte** : le bouton tout à droite de l'en-tête (« Connexion », ou ta photo) ouvre un menu, connecté ou non : ton nom et ton e-mail, puis les réglages (devise, langue, mode sombre, Privacy, Tout le site en PDF), une phrase qui dit où ils sont gardés, « Mon abonnement » (connecté, vers `/abonnement`), et « Se connecter avec Google » ou « Se déconnecter » (`AccountMenu.vue`, `AccountSettings.vue`).
- **Icônes du menu** : les mêmes devant chaque rubrique, dans l'en-tête, le menu burger et la barre du bas (`MenuIcon.vue`, tracés dans `lib/mainMenu.js`). Les menus de gauche (`SectionLayout.vue`) ont aussi une icône par entrée, du même dessin, trouvée par la clé de l'entrée dans `lib/menuIcons.js` : toute nouvelle entrée y ajoute la sienne (`menuIcons.test.js` le vérifie).
- **Petits écrans** : le menu (Sheet, Charts, Plan, Explore) est dans le menu burger entre 640 et 1024 px. Sous 640 px (téléphone), une **barre en bas de l'écran** (`BottomBar.vue`) remplace le burger : Sheet, Charts, Plan, Explore et « Compte » (« Connexion » pour un visiteur), qui ouvre le menu du compte et ses réglages dans un panneau au-dessus d'elle. Sa hauteur est la variable CSS `--bottom-bar` (`assets/tailwind.css`) : tout message posé en bas de l'écran la suit (`bottom-[calc(1rem+var(--bottom-bar))]`). Entre 1024 et 1280 px, le bouton Connexion ne garde que son icône ; la date des positions est cachée sous 400 px. Si elle est plus ancienne que le jour, un bouton « Actualiser » la suit : il relit tous les onglets du GoogleSheet en base (comme Tout actualiser), sur place, puis recharge la date et les tableaux et graphiques de la page ouverte (« Actualisation… » pendant ce temps, « Échec de l'actualisation » si un onglet ou la feuille n'a pas pu être lu).

### Comptes et droits

Les droits sont **calculés à chaque requête** (`backend/core/access.py`), à partir de la base, jamais gardés dans la session : une décision prend effet à la requête suivante, sans redémarrer, même pour une session ouverte.

| Niveau | Qui | Accès |
|---|---|---|
| Aucun | pas connecté, compte bloqué, ou désactivé | présentation, connexion, pages légales, Tutorial et Demo de la rubrique GoogleSheet, et Charts en mode démo (données fictives). « Sheet » lui ouvre Demo ; Connection, Monthly copy, Plan et Explore mènent à la connexion |
| Membre | connecté, sans accès accordé ni abonnement payé (avec `OPEN_SIGNUP=True`, accès gratuit échu ou abonnement arrêté) | rubrique GoogleSheet (Tutorial ; Connection : brancher sa feuille, Tout actualiser, vérifier ses onglets ; Demo, et les couleurs des actifs sous le menu, qui lisent la table brute `?values=raw`) et `/abonnement` ; Charts en mode démo seulement (voir « Feuilles de démo ») ; Resources aussi (liens vers des ressources publiques, aucun appel à l'API) ; sinon Charts et Plan mènent à `/abonnement`. Tout ce que la rubrique GoogleSheet demande au serveur doit être ouvert aux membres (`SignedIn`, ou la table brute) : une seule requête refusée (402) mène toute la page à l'abonnement |
| Complet | propriétaire (`OWNER_EMAILS` du `.env`), accès gratuit valable ou abonnement payé (voir « Abonnement Stripe ») ; avec `SUBSCRIPTION_REQUIRED=False`, tout compte connecté non bloqué (Admin : « accès gratuit ») | tout le site |

- **Identité** : le compte Google, retrouvé par `sub` ; une autre personne qui reprend une adresse n'hérite pas du compte.
- **Décisions** : table `accounts_access` (accès gratuit avec ou sans date de fin, ou blocage). Pour une adresse qui ne s'est jamais connectée, la décision attend sous son adresse et se rattache au compte à sa première connexion (adresse vérifiée par Google).
- **Historique** : table `accounts_accesslog`, une ligne par changement (accordé, retiré, bloqué, débloqué, rattaché, supprimé), avec son origine.
- **Pas d'administration en ligne** : les droits se changent seulement en ligne de commande sur le serveur. L'admin Django, coupé en production, les montre en lecture seule, comme la page Admin du propriétaire (voir ci-dessous).
- **Côté API** : la permission par défaut est `FullAccess` (accès complet) ; un membre reçoit 402 `subscription_required`. Seules les vues dont la page GoogleSheet a besoin sont ouvertes aux membres (`SignedIn`) : configuration, onglets et import d'un fichier Excel (`/api/sheet-config/`), liste et synchronisation des tables, table brute (`/api/data/<onglet>/?values=raw`, permission `SignedInForRawTable` ; les lignes calculées pour les graphiques restent réservées), sélecteur de Google (`picker-token`, `drive/start`, `drive/revoke`), profil et devises, et les feuilles de démo (`/api/demo/`, jamais la feuille du membre). Sans session, seules des lectures sans rien d'un compte répondent (`Anyone` : `/api/demo/`, `/api/benchmarks/`, `/api/funds/` ; liste `visitor` de `core/member_routes.json`). Ce qui n'est pas explicitement ouvert leur est donc fermé.
- **Côté site** : `frontend/src/lib/access.js` (garde du routeur ; un profil de démo choisi ouvre Charts à un membre) ; une réponse 402 renvoie vers `/abonnement?next=…` (`lib/api.js`). Pour un membre, ni la date des positions de l'en-tête ni « Tout le site en PDF ».
- **Ouvrir les inscriptions** : `OPEN_SIGNUP=True` dans `.env`, puis `docker compose up -d --force-recreate backend`. Un compte bloqué reste refusé.

```bash
docker compose exec backend python manage.py access list                     # comptes, niveau, origine, échéance ; en attente
docker compose exec backend python manage.py access grant ami@gmail.com --until 2027-06-30 --note "bêta"   # sans --until : sans fin
docker compose exec backend python manage.py access revoke ami@gmail.com      # retire l'accès gratuit
docker compose exec backend python manage.py access block x@gmail.com --note "abus"   # bloque et ferme ses sessions
docker compose exec backend python manage.py access unblock x@gmail.com
docker compose exec backend python manage.py access log [adresse]             # historique
docker compose exec backend python manage.py access delete x@gmail.com        # supprime le compte et toutes ses données (RGPD), après « oui »
```

`delete` supprime d'abord le client chez Stripe (ce qui arrête tout de suite son abonnement, sans remboursement automatique) ; si Stripe ne répond pas, rien n'est supprimé, il suffit de relancer. Il retire aussi l'accès Google Drive chez Google, ferme les sessions et efface l'adresse de l'historique (les dates restent). Le propriétaire ne peut être ni bloqué ni supprimé : le retirer d'abord de `OWNER_EMAILS`.

**Mise à jour depuis `ALLOWED_EMAILS`** : la migration `accounts 0003` fait de chaque adresse de l'ancienne liste un accès gratuit sans fin (`*` n'est pas repris). Ajoute ensuite `OWNER_EMAILS=ton@gmail.com` au `.env`, retire la ligne `ALLOWED_EMAILS`, puis recrée le backend.

### Page Admin

Page `/owner` (menu « Admin » du compte), réservée au **propriétaire** (`OWNER_EMAILS`), en **lecture seule** : rien ne s'y modifie, les droits se changent toujours avec `manage.py access`. L'adresse n'est pas `/admin`, que nginx envoie à l'admin Django.

- **Synthèse** (`GET /api/owner/summary/`) : nombre de comptes ; comptes par accès (propriétaire, accès gratuit, abonné, membre, bloqué, désactivé : mêmes règles que `core/access.py`) ; abonnements par statut Stripe (`active`, `trialing`, `past_due`…) ; sessions ouvertes par un compte connecté ; comptes actifs ces 5 dernières minutes et ces dernières 24 heures.
- **Comptes** (`GET /api/owner/accounts/`) : adresse, nom, accès (et date de fin d'un accès gratuit), statut et date de fin de l'abonnement, date de création, dernière activité. Recherche dans l'adresse, tri (adresse, dernière activité, comptes récents), 25 par page. Aucun identifiant Stripe.
- **Dernière activité** : `accounts_googleaccount.last_seen`, notée par `accounts/middleware.py` avant chaque vue, au plus une fois par minute et par compte (une requête dans la minute ne fait que lire la date déjà chargée avec le compte, sans écrire en base). `updated_at` du compte ne change pas.
- **Surveillance** : si `GRAFANA_URL` est réglée, un encadré renvoie vers Grafana (et vers Prometheus si `PROMETHEUS_URL` l'est aussi). Ces outils ne s'affichent pas dans le site (nginx interdit les cadres : `X-Frame-Options DENY`).
- **Droits** : permission `OwnerOnly` (`core/access.py`) : 401 `login_required` sans session, 403 `owner_required` pour tout autre compte, y compris abonné ou accès gratuit. Elle ne dépend pas du réglage des tests (`ACCESS_EVERYONE_FOR_TESTS`). Côté site, `/api/auth/me/` renvoie `owner`, qui montre le menu ; la garde du routeur renvoie les autres comptes vers l'accueil.

#### Visibility

Rubrique `/visibility`, réservée au propriétaire comme la page Admin : lien « Visibility » du menu du compte, entre « Admin » et « Se déconnecter » (aussi dans la colonne Compte du pied de page). Menu à gauche comme les autres rubriques (`views/VisibilityLayout.vue`, onglets sur mobile) : **Charts**, **Plan**, **Macro**, **Resources** ; `/visibility` ouvre Charts. Chaque page montre une carte par page du site (par méthode pour Plan) et un interrupteur « Affiché / Masqué » par élément (`components/VisibilityEditor.vue`, catalogues dans `lib/chartCatalog.js`), et un bouton « Tout afficher » qui ne rallume que les éléments de la page ouverte. Anciennes adresses `/owner/charts`, `/owner/resources`, `/visibility/simulation`, `/visibility/models`… : redirigées (`router/legacyPaths.js`).

- **Pour tout le site** : un élément masqué disparaît pour **tous les comptes**, propriétaire compris, et en mode démo. Rien n'est supprimé : le rallumer le remet tel quel.
- **Charts** (`/visibility/charts`) : chaque graphique, page par page (Snapshot, Flow, Annual review, Performance, Volatility, Envelopes, Strategy, Budget). Masqué, il disparaît de sa page, de sa page `/charts/<slug>` (message « pas affiché pour le moment »), des liens « précédent / suivant », du PDF de tout le site, et du menu de Charts pour Budget. Sur Snapshot, masquer l'anneau (`snapshot-donut`) ou les deux anneaux financier et usage (`snapshot-usage-rings`) garde les montants à côté. Sur Annual review, masquer les revenus mois par mois (`annual-review-income`) garde les chiffres clés et les tableaux.
- **Plan** (`/visibility/plan`) : une carte pour Your plan (patrimoine sur toute la vie, origine de l'argent, total des pensions, anneaux de ta cible), puis une par méthode, dans l'ordre du menu et des onglets (`PLAN_CATALOG`, d'après `lib/planMenu.js`). Projection : patrimoine simulé de Monte Carlo, courbes de Scenarios, éventails de Bootstrap, Regimes et Macro factors ; Risk : crises, courbes du Backtesting, frontière efficiente, frontière avec un actif diversifiant. FIRE et Estate n'ont que du texte. Masqué : toute sa carte disparaît ; les repères chiffrés, tableaux et réglages restent. Les camemberts d'Allocation (Explore) sont sur `/visibility/macro`, après les pages Macro. Les identifiants gardent leur nom d'origine (`simulation-…`, `models-…`) : un choix fait avant la réunion de Simulation et de Models reste.
- **Macro** (`/visibility/macro`) : les graphiques de chaque page (Overview : horloge du cycle ; Markets : indices boursiers, or, pétrole et dollar ; Megatrends : population, vieillissement, poids dans l'économie mondiale, dette publique ; Rates : taux directeurs, taux à 10 ans, pente de la courbe ; Inflation : inflation, inflation sous-jacente, taux directeurs réels ; Labor : chômage, règle de Sahm, croissance du PIB ; Leading : indicateur avancé, confiance des entreprises, confiance des ménages). Masqué : toute sa carte disparaît ; les tableaux et les phrases restent.
- **Resources** (`/visibility/resources`) : pour chaque actif, ses rubriques (livres, vidéos, plateformes, logiciels et portefeuilles, sites et guides). Une rubrique masquée disparaît de la page, du nombre de ressources et du filtre « Format », pour tous.
- **Identifiants** (`lib/hiddenCharts.js`) : Charts, le slug de la page `/charts/<slug>` quand le graphique en a une (`wealth-by-currency`, `budget`…), sinon `page-graphique` (`snapshot-donut`, `performance-wealth`, `strategy-sector`…), toutes les périodes de volatilité partageant `volatility` ; `simulation-<méthode>-<graphique>` (`simulation-monteCarlo-fan`) ; `models-<page>-<graphique>` (`models-classic-pies`) ; `macro-<page>-<graphique>` (`macro-rates-policy`) ; `resources-<actif>-<format>` (`resources-stocks-book`). Une seule liste pour tout, 200 identifiants au plus : le test `tests/chartCatalog.test.js` vérifie qu'ils tiennent et qu'ils sont uniques.
- **Enregistrement** : chaque clic envoie la liste complète (`PUT /api/owner/charts/`), gardée dans `ownerpanel_sitesetting` (clé `hidden_charts`) ; le site la lit avec la session (`GET /api/auth/me/`, `hidden_charts`). En cas d'échec, l'interrupteur revient à sa place et un message l'explique.

### Abonnement Stripe

Un abonnement annuel, payé sur la page de paiement hébergée par Stripe (Checkout), donne l'accès complet. Le premier abonnement d'un compte commence par un essai gratuit (`STRIPE_TRIAL_DAYS`, 30 jours). Overfolio ne voit jamais de carte : il garde seulement les identifiants Stripe du client et de l'abonnement (app `backend/billing`).

```mermaid
sequenceDiagram
  participant M as Membre (navigateur)
  participant O as Overfolio
  participant S as Stripe
  M->>O: POST /api/billing/checkout/
  O->>S: client (une fois) + session de paiement (prix du serveur, essai si jamais utilisé)
  O-->>M: { url }
  M->>S: paie sur la page Stripe
  S-->>M: retour sur /abonnement?checkout=success
  S->>O: webhook signé (checkout.session.completed…)
  O->>S: relit l'abonnement
  O->>O: billing_subscription mis à jour : accès complet
```

- **Seul le webhook écrit l'état** : le retour du navigateur (`?checkout=success`) n'ouvre rien. À chaque événement, l'abonnement est **relu chez Stripe** ; le contenu reçu ne sert qu'à savoir quoi relire.
- **Événements traités** : `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`, `invoice.payment_failed`. Les autres reçoivent 200 sans rien faire.
- **Webhook** (`POST /api/billing/webhook/`) : sans session ni jeton CSRF, la **signature** `Stripe-Signature` (secret `STRIPE_WEBHOOK_SECRET`, horodatage de moins de 5 minutes) les remplace ; sans elle, 400. Un événement déjà reçu (table `billing_stripeevent`) n'est appliqué qu'une fois. Si Stripe ne répond pas pendant le traitement, rien n'est gardé et la réponse 500 fait renvoyer l'événement par Stripe.
- **Compte** : retrouvé par le client Stripe créé à la première session de paiement ; `client_reference_id` (identifiant interne du compte) doit lui correspondre, sinon l'événement est ignoré. Un client Stripe inconnu est ignoré.
- **Statuts** : `active` et `trialing` donnent l'accès complet. `past_due` (renouvellement refusé, Stripe retente) le garde **14 jours** après le début de la période impayée, puis le compte redevient membre, même si Stripe n'a pas encore arrêté l'abonnement. Tout autre statut (`canceled`, `unpaid`, `incomplete`, `paused`…) : membre. Une résiliation (portail) laisse l'accès jusqu'à la fin de la période payée.
- **Portail client** (`POST /api/billing/portal/`) : page Stripe pour changer de carte, voir les factures ou résilier ; retour sur `/abonnement`.
- **Résiliation en ligne** (article L215-1-1 du code de la consommation) : tant qu'un abonnement court et n'est pas déjà résilié, `/abonnement` montre une section « Résilier mon abonnement » qui rappelle les conditions (jusqu'à quand l'accès reste, pas de nouveau paiement), et le pied de page de toutes les pages y mène. Le bouton ouvre directement l'écran de résiliation du portail Stripe (`{"flow": "cancel"}` : parcours `subscription_cancel`), où la personne confirme ; Stripe la renvoie ensuite sur `/abonnement?resiliation=ok`, qui attend que le webhook ait enregistré la résiliation. Ce sont les réglages du portail qui disent si elle prend effet à la fin de la période payée (conseillé) ou tout de suite.
- **Un seul prix** : `STRIPE_PRICE_ID` du serveur ; un prix ou un essai envoyés par le navigateur sont ignorés.
- **Prudence** : une clé réelle (`sk_live_…`) avec `DEBUG=True` empêche le démarrage. Les erreurs de Stripe ne remontent ni au navigateur ni aux journaux (seul le type d'erreur est noté) ; le journal du webhook ne note que le type d'événement et le résultat.
- **Suppression d'un compte** (`manage.py access delete`) : supprime d'abord le client chez Stripe, ce qui arrête son abonnement.
- **Pas de second abonnement** : avant d'ouvrir une page de paiement pour un compte déjà passé par Stripe, le serveur relit ses abonnements chez Stripe. Un abonnement encore ouvert (webhook pas encore arrivé, ou perdu) est recopié en base : 409 `already_subscribed`, ou 409 `payment_pending` si un renouvellement est impayé (la carte se change dans le portail, Stripe retente alors le paiement).
- **Page `/abonnement`** (`views/SubscriptionPage.vue`, `lib/subscription.js`), aussi dans le menu du compte (« Mon abonnement ») :

| Situation | Ce que montre la page |
|---|---|
| Membre, paiement configuré | Abonnement annuel : ce qu'il ouvre, l'essai (si le compte ne l'a pas déjà eu : `trial_days` de `/api/auth/me/`), bouton « Commencer l'essai gratuit » ou « S'abonner » vers la page Stripe. Le prix s'affiche sur la page Stripe |
| Membre, paiement non configuré | « L'abonnement en ligne arrive bientôt » |
| Essai, abonnement actif, résilié | Fin de l'essai, date du renouvellement ou fin de l'accès ; « Gérer mon abonnement » (portail) ; « Résilier mon abonnement » tant qu'il n'est pas déjà résilié |
| Renouvellement refusé | Accès gardé quelques jours (`past_due`), puis coupé : « Gérer mon abonnement » pour changer de carte, pas de bouton S'abonner |
| Accès complet sans abonnement | Propriétaire ou accès gratuit : rien à faire |

  Retour de Stripe : `?checkout=success` affiche « Activation de ton abonnement… » et relit `/api/auth/me/` toutes les 2 secondes, 30 secondes au plus, jusqu'à l'accès complet ; `?checkout=cancel` dit que rien n'a été débité. Le paramètre est ensuite retiré de l'adresse. Le site n'ouvre que des adresses de Stripe en `https` (`isStripeUrl`).

**Essayer en local, en mode test** (aucun paiement réel) :

1. Dans le tableau de bord Stripe, en **mode test** : un produit « Overfolio » avec un prix **annuel** récurrent (`price_…`), puis **Paramètres → Facturation → Portail client** activé (résiliation, moyen de paiement, factures).
2. Dans `.env` : `STRIPE_SECRET_KEY=sk_test_…`, `STRIPE_PRICE_ID=price_…`.
3. Faire suivre les événements au backend avec la [CLI Stripe](https://docs.stripe.com/stripe-cli) : `stripe listen --forward-to localhost/api/billing/webhook/`. Elle affiche un secret `whsec_…` à mettre dans `STRIPE_WEBHOOK_SECRET`, puis `docker compose up -d --force-recreate backend`.
4. Payer avec la carte de test `4242 4242 4242 4242` (date future, n'importe quel code).

**Vérifier la configuration** : `docker compose exec backend python manage.py billing_check` interroge Stripe en lecture seule et dit, point par point, ce qui manque : clé refusée, prix pas annuel ou d'un autre mode (test ou réel), endpoint webhook absent, désactivé ou sans l'un des 6 événements, portail client jamais enregistré ou sans résiliation, changement de carte et factures (et un avertissement si la résiliation y est immédiate). Elle n'affiche aucun secret et sort en erreur s'il reste un problème. Au démarrage, sans appeler Stripe, le backend signale aussi des réglages `STRIPE_*` incomplets (`overfolio.W003`) et `OPEN_SIGNUP=True` sans Stripe configuré (`overfolio.W002`) : les nouveaux comptes seraient membres sans pouvoir s'abonner.

La mise en ligne de l'abonnement (mode test sur le site, puis paiements réels) est dans « Mise en ligne », étapes 8 à 10.

### Créer le client OAuth dans Google Cloud

1. [console.cloud.google.com](https://console.cloud.google.com) : créer un projet.
2. **API et services → Écran de consentement OAuth** : type « Externe », nom de l'application (Overfolio), e-mail d'assistance. Scopes : `openid`, `.../auth/userinfo.email`, `.../auth/userinfo.profile` (pas de scope sensible). Tant que l'application est « En test », ajouter les adresses Gmail autorisées dans « Utilisateurs test ».
3. **Identifiants → Créer des identifiants → ID client OAuth → Application Web** :
   - Origines JavaScript autorisées : `http://localhost`, `http://localhost:5173` (développement), `https://ton-domaine` (production).
   - URI de redirection autorisés : `http://localhost/api/auth/google/callback/`, `http://localhost:5173/api/auth/google/callback/`, `https://ton-domaine/api/auth/google/callback/`.
4. Copier l'ID client et le code secret dans `.env` (`GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`), et l'URI de retour de l'environnement dans `GOOGLE_OAUTH_REDIRECT_URI`, puis `docker compose up -d --force-recreate backend`.

L'URI de retour doit être **exactement** la même dans Google Cloud et dans `.env` (protocole, port, barre finale), sinon Google affiche `redirect_uri_mismatch`.

## Mise en ligne

Le pas-à-pas pour ouvrir Overfolio sur Internet depuis ta machine, derrière ta box, puis l'abonnement payant (étapes 8 à 10). Les détails sont dans les sections citées. Ce que tu fais toi-même (box, DNS, Google Cloud, Stripe) est marqué 👤.

### 1. Avant de commencer

- **Machine** allumée en permanence, sans mise en veille. Docker Compose **2.24 ou plus** (`docker compose version`).
- **Windows avec WSL** :
  - **Docker Desktop** publie lui-même les ports 80 et 443 sur Windows. La box vise alors l'adresse locale du PC Windows (`ipconfig`), et le pare-feu Windows doit les laisser entrer.
  - **Docker installé dans WSL, sans Docker Desktop** : WSL est derrière une traduction d'adresses. Passe WSL en réseau « mirrored » (`networkingMode=mirrored` dans `%UserProfile%\.wslconfig`, Windows 11), ou relaie les ports de Windows vers WSL (`netsh interface portproxy`). WSL doit rester lancé.
- **Sauvegarde** de la base actuelle avant tout : `docker compose run --rm backup --once` (voir « Sauvegardes »).

### 2. 👤 Nom de domaine et box

1. Crée un sous-domaine gratuit sur duckdns.org (`overfolio-toi.duckdns.org`) et note le jeton du compte (voir « HTTPS et nom de domaine »).
2. Dans la box : adresse locale **fixe** (bail DHCP réservé) pour la machine, puis redirige les ports **TCP 80 et 443** (et UDP 443 pour HTTP/3) vers cette adresse. Le port 80 sert à Let's Encrypt et à la redirection vers https.

### 3. `.env` de production

Pars de ton `.env` actuel et ajoute ou change :

```env
COMPOSE_FILE=docker-compose.yml:docker-compose.prod.yml:docker-compose.https.yml
DOMAIN=overfolio-toi.duckdns.org
COMPOSE_PROFILES=duckdns
DUCKDNS_SUBDOMAIN=overfolio-toi
DUCKDNS_TOKEN=...
OWNER_EMAILS=toi@gmail.com              # toi ; les autres : manage.py access grant
```

- `DEBUG`, `ADMIN_ENABLED`, `ALLOWED_HOSTS`, `CSRF_TRUSTED_ORIGINS`, `COOKIE_SECURE` et `GOOGLE_OAUTH_REDIRECT_URI` sont réglés par les fichiers de production et HTTPS : inutile de les changer.
- Retire `GOOGLE_SHEET_ID` et `SHEET_SYNC_TABS`, qui ne servent plus.
- Garde une copie du `.env` en lieu sûr, hors de la machine.

### 4. 👤 Google Cloud

1. **Client OAuth** (Identifiants → ton client) : ajoute l'origine `https://<domaine>` et l'URI de redirection `https://<domaine>/api/auth/google/callback/`. Garde celles de `localhost` pour ton PC.
2. **Clé du Picker** : dans « Sites web », ajoute `https://<domaine>/*` et `https://docs.google.com/*`. Limite-la à **Google Picker API** (voir « HTTPS et nom de domaine »).
3. **Écran de consentement** (Audience) : passe l'application **en production**. En mode « Testing », Google coupe l'accès du mode compte Google au bout de 7 jours et n'accepte que les utilisateurs de test. Les scopes demandés (`openid`, e-mail, profil, `drive.file`) ne sont en principe pas classés sensibles par Google : pas de vérification à demander.

### 5. 👤 Secrets à régénérer

Tout secret déjà apparu ailleurs que dans le `.env` (capture d'écran, message, dépôt) est à changer :

| Secret | Comment |
|---|---|
| `SECRET_KEY` | En générer une nouvelle (voir « Configuration »). Les sessions ouvertes sont fermées ; sinon, voir « Chiffrement des secrets » pour la garder un temps dans `SECRET_KEY_FALLBACKS` |
| `GOOGLE_OAUTH_CLIENT_SECRET` | Google Cloud → ton client → « Add secret », nouveau secret dans le `.env`, backend recréé, puis désactiver l'ancien |
| `FIELD_ENCRYPTION_KEY` | Rotation en 4 étapes, avec `rotate_encryption_key` (voir « Chiffrement des secrets ») |
| `POSTGRES_PASSWORD` | Lu seulement à la création de la base : `docker compose exec db psql -U overfoliouser -d overfoliodb -c "ALTER USER overfoliouser WITH PASSWORD 'nouveau'"`, puis le même dans le `.env` et `docker compose up -d --force-recreate backend backup` |
| `DUCKDNS_TOKEN` | Page du compte DuckDNS, si le jeton a été montré |

### 6. Lancer

```bash
docker compose up -d --build                  # les trois fichiers, grâce à COMPOSE_FILE
docker compose logs -f caddy                  # attendre « certificate obtained successfully »
docker compose logs duckdns                   # « OK »
docker compose exec backend python manage.py delete_site_data   # une fois : données de l'ancien mode sans compte
```

Puis ouvre `https://<domaine>`, connecte-toi, enregistre ta feuille sur la page GoogleSheet (si ce n'est pas déjà fait sur ton compte) et clique sur **Tout actualiser**.

### 7. Vérifier

Depuis un téléphone **en 4G** (hors du Wi-Fi de la box) :

- `http://<domaine>` redirige vers `https://<domaine>`, avec un cadenas valable ;
- sans session, la page de présentation s'affiche, et toute autre page (Charts, GoogleSheet…) mène à `/newpage` ;
- `https://<domaine>/api/data/` répond 401 `login_required` ;
- connexion avec ton adresse : ça marche ; avec une autre adresse Google : « Cette adresse Google n'est pas autorisée » ;
- `https://<domaine>/admin/` répond 404 ;
- le lendemain, `ls backups/` montre la sauvegarde du jour.

### 8. 👤 Abonnement Stripe : d'abord en mode test, sur le site en ligne

Tout se règle d'abord en **mode test** (aucun paiement réel possible), sur le vrai domaine, avant de passer en réel. Les réglages du mode test et du mode réel sont séparés dans Stripe : il faudra tout refaire à l'étape 10.

1. **Produit et prix** : un produit « Overfolio » avec un prix **annuel** récurrent, en euros, TTC. Note son identifiant `price_…`.
2. **Portail client** (Paramètres → Facturation → Portail client) : autorise la résiliation (**à la fin de la période de facturation**, pour garder l'accès déjà payé), le changement de moyen de paiement et l'historique des factures, puis **Enregistrer**.
3. **Abonnements et e-mails** (Paramètres → Facturation → Abonnements et e-mails) :
   - paiements échoués : après la dernière tentative, **annuler l'abonnement**. Overfolio coupe de toute façon l'accès 14 jours après un renouvellement impayé ;
   - e-mails aux clients : rappel avant la fin de l'essai, renouvellements à venir (voir l'étape 9), carte qui expire, paiement échoué ;
   - confirmation de résiliation par e-mail (Facturation → Automatisations : Stripe propose un e-mail qui confirme la résiliation et sa date) : vérifier qu'il part dès la demande, pas seulement à la fin de l'abonnement (voir l'étape 9).
4. **Webhook** (Workbench → Webhooks → créer une destination) : événements de **ton compte**, contenu **snapshot** (pas « thin »), type webhook, adresse `https://<domaine>/api/billing/webhook/`, et ces 6 événements : `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`, `invoice.payment_failed`. Copie son **secret de signature** `whsec_…` (pas celui de `stripe listen`).
5. **`.env`** du serveur, puis `docker compose up -d --force-recreate backend` :

   ```env
   STRIPE_SECRET_KEY=sk_test_...
   STRIPE_WEBHOOK_SECRET=whsec_...     # celui de l'endpoint du domaine
   STRIPE_PRICE_ID=price_...
   ```

6. **Vérifier** : `docker compose exec backend python manage.py billing_check` doit finir par « Configuration Stripe prête. ».
7. **Parcours complet** avec un second compte Google : mets `OPEN_SIGNUP=True` le temps de l'essai (en mode test, personne ne peut payer pour de vrai), recrée le backend, connecte-toi avec ce compte, puis :
   - Charts mène à `/abonnement` ; « Commencer l'essai gratuit » ouvre la page Stripe ; paie avec `4242 4242 4242 4242` ;
   - au retour, « C'est fait » s'affiche en quelques secondes et Charts s'ouvre ;
   - dans Workbench → Webhooks → ton endpoint, les livraisons sont en **200** ; `docker compose logs backend | grep Webhook` montre `applied` ;
   - `docker compose exec backend python manage.py access list` montre l'abonnement ;
   - « Résilier mon abonnement » → confirmer chez Stripe : retour sur `/abonnement`, « Ta résiliation est enregistrée » et la date de fin d'accès ; le lien du pied de page disparaît ;
   - pour finir : `docker compose exec backend python manage.py access delete <adresse du compte de test>`, et `OPEN_SIGNUP=False` si l'étape 9 n'est pas terminée.

### 9. 👤 Points légaux avant d'encaisser

Rappels à vérifier avec un professionnel (comptable, juriste) avant le premier paiement réel : ce README n'est pas un avis juridique. Overfolio a trois pages, **à faire relire** : `/legal` (mentions légales), `/privacy` (confidentialité) et `/terms` (conditions d'utilisation et de vente) ; elles attendent les variables `LEGAL_*` et `CONTACT_EMAIL` du `.env` (voir « Pages légales »).

| Sujet | Ce qu'il faut prévoir |
|---|---|
| Statut | Une structure qui peut encaisser (micro-entreprise, société) : Stripe la demande, avec un SIRET et un compte bancaire, pour activer le mode réel |
| Mentions légales | Page obligatoire : éditeur, directeur de la publication, hébergeur. Le site tourne sur ta machine : c'est toi l'hébergeur, à indiquer (pense à ce que tu acceptes de publier comme adresse) |
| CGV | Prix TTC, durée d'un an, reconduction tacite, essai gratuit, résiliation, droit de rétractation, médiateur. Lien depuis `/abonnement` et depuis la page de paiement (Stripe peut afficher les liens vers tes conditions) |
| Rétractation | En ligne, un particulier a 14 jours pour se rétracter ; les CGV disent comment il s'exerce et ce qui se passe si le service a déjà commencé |
| Reconduction tacite | Avant chaque renouvellement annuel, le client doit être prévenu par écrit (e-mail possible) dans une fenêtre précise, avec la date limite pour refuser bien visible. Sinon, il peut arrêter à tout moment après le renouvellement. L'e-mail des renouvellements à venir de Stripe aide : vérifier que son délai et sa forme conviennent |
| Résiliation « en 3 clics » | Un abonnement pris en ligne doit pouvoir se résilier en ligne, par une fonction bien visible nommée clairement. C'est « Résilier mon abonnement » (page `/abonnement` et pied de page, voir « Abonnement Stripe »). Reste à prévoir : confirmer la résiliation par écrit (e-mail) avec sa date d'effet, par l'automatisation Stripe de l'étape 8 ou, à défaut, par Overfolio |
| Médiateur | Adhérer à un médiateur de la consommation référencé, et afficher ses coordonnées sur le site et dans les CGV |
| Données personnelles | Politique de confidentialité : données gardées (compte Google, copie de la feuille, identifiants Stripe), sous-traitants (Google, Stripe), durées, droits (suppression : `manage.py access delete`). Nécessaire dès que d'autres que toi se connectent |
| TVA | En franchise en base (micro-entreprise sous le seuil des prestations de services) : pas de TVA, mais une mention sur les factures. Ventes à des particuliers d'autres pays de l'UE : au-delà d'un seuil européen, TVA du pays du client (guichet unique OSS) |
| Factures | Stripe les envoie : y faire figurer tes mentions obligatoires (nom, SIRET, adresse, mention de TVA) dans les réglages de facturation |

### 10. 👤 Abonnement Stripe : passage en réel

1. **Activer le compte Stripe** pour les paiements réels (informations de l'entreprise, compte bancaire).
2. En **mode réel**, refaire l'étape 8, points 1 à 4 : produit et prix (Stripe peut copier un produit du mode test), portail client, abonnements et e-mails, webhook. Le prix et le secret `whsec_…` changent.
3. **`.env`** : `STRIPE_SECRET_KEY=sk_live_…` (ou une clé restreinte `rk_live_…`), le `whsec_…` et le `price_…` du mode réel, et `OPEN_SIGNUP=True`. Puis `docker compose up -d --force-recreate backend`. Une clé réelle avec `DEBUG=True` empêche le démarrage : c'est voulu.
4. `docker compose exec backend python manage.py billing_check` : « Mode : réel », puis « Configuration Stripe prête. ».
5. **Premier abonnement** avec ton second compte Google et ta propre carte : avec l'essai gratuit, rien n'est débité tout de suite. Vérifie l'accès, résilie, puis supprime ce compte (`access delete`).
6. Copie du `.env` à jour en lieu sûr, hors de la machine. Les clés `sk_live_…` et `whsec_…` sont des **secrets** : jamais dans un message, une capture ou le dépôt. En cas de fuite : Stripe → Workbench → clés API → faire tourner la clé, puis `.env` et backend recréé.

### 11. Ensuite

- **Mise à jour du code** : automatique à chaque merge sur `main` (voir « Déploiement automatique ») ; à la main, `git pull`, puis `. ./version.sh && docker compose up -d --build` (le backend tourne sur le code de son image).
- **Synchronisation automatique** : cron avec `sync_sheets --all` (voir « Synchronisation automatique »).
- **Sauvegardes** : copie régulière de `backups/` hors de la machine (voir « Sauvegardes »).
- **Surveillance** (facultatif) : Prometheus, Grafana et alertes par mail ou Telegram (voir « Surveillance »).
- **Failles connues** : `pip-audit` et `npm audit` de temps en temps (voir « Sécurité »).
- **Ajouter ou retirer quelqu'un** : `docker compose exec backend python manage.py access grant | revoke | block <adresse>` (voir « Comptes et droits »). Sans redémarrer ; un accès retiré ou un blocage prend effet à la requête suivante, même avec une session ouverte.
- **Abonnements** : `access list` montre qui est abonné et jusqu'à quand. Un webhook en échec (Workbench → Webhooks → livraisons) est renvoyé par Stripe pendant 3 jours ; après un changement de clés ou de domaine, relancer `billing_check`.

### Numéro de version

Le pied de page affiche en bas à droite de « overfolio », dans la même pastille que « Bêta », le numéro de la dernière PR mergée (`PR #123`). `version.sh` le lit dans l'historique git et le donne au build du frontend (`VITE_APP_PR`). `./init.sh` et le déploiement automatique le font seuls ; à la main : `. ./version.sh && docker compose up -d --build`. Sans lui (développement, `docker compose up` seul), rien n'est affiché.

### Déploiement automatique

À chaque merge sur `main`, GitHub Actions (`.github/workflows/deploy.yml`) se connecte au serveur en SSH et lance, dans `~/vibe_overfolio` : `git pull --ff-only`, `. ./version.sh`, `docker compose up -d --build`, puis `docker compose ps`. Le résultat se lit dans l'onglet **Actions** du dépôt, où **Run workflow** relance aussi un déploiement à la main.

À faire une fois, dans GitHub → Settings → Secrets and variables → Actions → **New repository secret** :

| Secret | Contenu |
|---|---|
| `DEPLOY_HOST` | Adresse IP ou nom du serveur |
| `DEPLOY_USER` | Utilisateur SSH |
| `DEPLOY_SSH_KEY` | La clé privée SSH, en entier, lignes `BEGIN` et `END` comprises. Sans phrase de passe |
| `DEPLOY_KNOWN_HOSTS` | L'empreinte du serveur : sur un PC qui s'y est déjà connecté, le résultat de `ssh-keygen -F <adresse>`, avec la même adresse que `DEPLOY_HOST` |

- Le port 22 du serveur doit accepter les connexions venant de GitHub, dont les adresses changent.
- Le dépôt est public : les journaux des déploiements le sont aussi (les secrets y sont masqués).
- La clé ouvre tout le serveur, et toute personne qui peut modifier `main` peut s'en servir.

### Espace disque

Relevé sur le serveur le **28 décembre 2026**, surveillance arrêtée (disque de 45 Go, 16 Go utilisés) :

| Élément | Taille |
|---|---|
| Site (pages) | 4,3 Mo |
| Base de données | 63 Mo |
| Volumes Docker, base comprise | 667 Mo |
| Images Docker | 3,4 Go |
| Cache de construction | 9 Go |

Pour refaire le relevé (lecture seule) :

```bash
df -h /
docker system df
docker exec nginx du -sh /usr/share/nginx/html
docker exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT pg_size_pretty(pg_database_size(current_database()))"'
```

Le cache et les images inutilisées grossissent à chaque déploiement : `docker builder prune` puis `docker image prune -a` les vident sans toucher aux données (le déploiement suivant est plus long). **Jamais `docker volume prune` ni `docker system prune --volumes`** : ils peuvent supprimer des données.

## HTTPS et nom de domaine

Pour ouvrir le site sur Internet, `docker-compose.https.yml` place **Caddy** devant nginx :

```
Internet ──► box (ports 80, 443) ──► caddy (HTTPS, certificat) ──► nginx ──► backend
```

- **Certificat** : Caddy le demande seul à Let's Encrypt pour `DOMAIN`, au premier démarrage, puis le renouvelle avant expiration. Il faut que le domaine pointe vers ton adresse IP publique, et que les ports **80 et 443** de la box arrivent sur la machine. Certificat et clés restent dans le volume `caddy_data`.
- **http → https** : Caddy redirige, et pose HSTS (un an) : le navigateur n'essaie plus http.
- **nginx** n'a plus de port ouvert : seul Caddy le joint. Il reprend l'adresse du client que Caddy lui transmet (`nginx/behind-caddy.conf`), pour les limites de requêtes et le journal ; Caddy ignore un `X-Forwarded-For` envoyé par le client. `X-Forwarded-Proto: https` arrive jusqu'à Django.
- **Sites en plus** : le `Caddyfile` importe `/etc/caddy/sites/*.caddy`, vide sauf avec la surveillance (`caddy/monitoring.caddy` : Grafana et métriques de Caddy). Sans fichier, Caddy l'écrit une fois dans son journal, sans conséquence.
- **Backend** : avec ce fichier, `ALLOWED_HOSTS`, `CSRF_TRUSTED_ORIGINS`, `CORS_ALLOWED_ORIGINS` et `GOOGLE_OAUTH_REDIRECT_URI` sont tirés de `DOMAIN`, et `COOKIE_SECURE=True` : rien d'autre à recopier dans le `.env`.

`.env` du serveur :

```env
COMPOSE_FILE=docker-compose.yml:docker-compose.prod.yml:docker-compose.https.yml
DOMAIN=overfolio-toi.duckdns.org
# DuckDNS (box à adresse IP changeante) :
COMPOSE_PROFILES=duckdns
DUCKDNS_SUBDOMAIN=overfolio-toi
DUCKDNS_TOKEN=...
```

Puis `docker compose up -d --build`, et `docker compose logs caddy` pour suivre l'obtention du certificat.

**Nom de domaine gratuit (DuckDNS)** : sur duckdns.org, connecte-toi, choisis un sous-domaine (`overfolio-toi.duckdns.org`) et copie le jeton du compte. Le service `duckdns` (profil `duckdns`) donne ton adresse IP publique à DuckDNS toutes les 5 minutes : le domaine suit la box si son adresse change. Il n'écrit dans son journal que `OK` ou `KO`, jamais le jeton (`docker compose logs duckdns`).

**Google Cloud**, une fois le domaine choisi :
- client OAuth : origine `https://<domaine>` et URI de redirection `https://<domaine>/api/auth/google/callback/` ;
- clé du Picker : sites `https://<domaine>/*` et `https://docs.google.com/*`. Le sélecteur de Google s'affiche dans un cadre venu de `docs.google.com`, d'où partent une partie de ses appels ; sans cette ligne : « The API developer key is invalid ».

## Architecture

### Les 4 services

| Service | Rôle | Port exposé |
|---|---|---|
| `caddy` | HTTPS, avec `docker-compose.https.yml` seulement : certificat automatique, puis nginx | 80, 443 (nginx n'est alors plus exposé) |
| `nginx` | Serveur web, reverse proxy | 80 |
| `frontend` | Build Vue.js/Vite (job one-shot, s'arrête après le build) | aucun |
| `backend` | API Django servie par gunicorn | aucun (8000 interne) |
| `db` | PostgreSQL 15 | aucun (5432 interne) |
| `backup` | Sauvegarde quotidienne de la base dans `./backups` (voir « Sauvegardes ») | aucun |

Avec `docker-compose.monitoring.yml`, d'autres services s'ajoutent, sans aucun port publié : voir « Surveillance ».

### Ordre de démarrage

```
db (healthy) ──► backend (migrate + createcachetable + collectstatic + gunicorn) ──┐
frontend (build, exit 0) ───────────────────────────────────────┴──► nginx
```

- `backend` attend que `db` soit **healthy** (`pg_isready`).
- `nginx` attend que le build `frontend` soit **terminé avec succès** et que `backend` soit démarré.
- Le conteneur `frontend` en statut `Exited (0)` est le comportement normal.
- Les tables de la base sont créées par `migrate`, lancé à chaque démarrage du backend.

### Communication interne (réseau Docker)

| Émetteur | Accède à | Pourquoi | Adresse |
|---|---|---|---|
| nginx | frontend (build) | Sert les fichiers `dist` | volume `frontend-dist` monté sur `/usr/share/nginx/html` |
| nginx | backend | Proxy `/api/` et `/admin/` | `http://backend:8000` |
| nginx | backend (statiques) | Sert `/static/` | volume `static_files` monté sur `/staticfiles` |
| backend | db | Accès PostgreSQL | `db:5432` |
| backend | Google Sheets | Lecture des onglets | HTTPS : API avec le compte Google de la personne, ou export Excel de la feuille partagée par lien |
| backend | BCE | Taux de change de l'euro (voir « Devises et taux de change ») | HTTPS : `www.ecb.europa.eu`, à la synchronisation, au plus une fois par heure |

### Schéma d'ensemble

```mermaid
flowchart TB
  subgraph N1["1 · Internet"]
    nav["Navigateur"]
    ext["Google (Sheets, OAuth)<br/>BCE (taux)"]
  end
  subgraph N2["2 · Entrée : ports 80 et 443"]
    caddy["caddy<br/>HTTPS, Let's Encrypt"]
    duckdns["duckdns<br/>IP toutes les 5 min"]
  end
  subgraph N3["3 · Web : nginx et ce qu'il sert"]
    nginx["nginx :80<br/>SPA, /api, /static"]
    frontend["frontend<br/>build Vite, puis s'arrête"]
    dist[("frontend-dist")]
    static[("static_files")]
  end
  subgraph N4["4 · Application"]
    backend["backend :8000<br/>gunicorn + Django"]
  end
  subgraph N5["5 · Données"]
    db[("db :5432<br/>PostgreSQL 15")]
    backup["backup<br/>pg_dump quotidien"]
    pgdata[("postgres_data")]
    backups[("./backups")]
  end

  nav -->|HTTPS| caddy -->|HTTP| nginx -->|/api/, /admin/| backend -->|SQL| db
  backend -->|HTTPS| ext
  duckdns -.->|HTTPS| ext
  frontend -.->|écrit| dist -.->|lu par| nginx
  backend -.->|collectstatic| static -.->|lu par| nginx
  db -.-> pgdata
  backup -->|pg_dump| db
  backup -.->|écrit| backups

  classDef service fill:#EEEDFE,stroke:#534AB7,color:#26215C
  classDef job fill:#F1EFE8,stroke:#5F5E5A,color:#2C2C2A
  classDef donnees fill:#E1F5EE,stroke:#0F6E56,color:#04342C
  classDef externe fill:#FFFFFF,stroke:#888780,color:#2C2C2A
  classDef https stroke-dasharray:5 4
  class nginx,backend,caddy,duckdns service
  class frontend,backup job
  class db,dist,static,pgdata,backups donnees
  class nav,ext externe
  class caddy,duckdns https
```

**Hauteur** : chaque étage est un cran plus loin du navigateur. Une requête descend d'un étage à l'autre sans en sauter : le navigateur ne parle qu'à l'entrée, seul le backend parle à la base. Un conteneur qui ne reçoit aucune requête est rangé à l'étage de celui qui utilise ce qu'il produit : `frontend` est à côté de nginx parce que son seul résultat, le build déposé dans `frontend-dist`, est servi par nginx ; `backup` est avec la base qu'il sauvegarde ; `duckdns` est à l'entrée parce qu'il fait pointer le domaine vers les ports 80 et 443.

| Légende | Signification |
|---|---|
| Violet | Service qui tourne en continu |
| Gris | Tâche : `frontend` s'arrête après le build, `backup` attend entre deux sauvegardes |
| Vert, cylindre | Données gardées : base et volumes Docker |
| Blanc | Hors Docker : navigateur, Google, BCE |
| Bord en pointillé | Seulement avec `docker-compose.https.yml` (et `COMPOSE_PROFILES=duckdns` pour duckdns) ; sans lui, le navigateur parle directement à nginx en HTTP |
| Flèche pleine | Requête réseau (HTTP, HTTPS, SQL), de celui qui demande vers celui qui répond |
| Flèche en pointillé | Fichiers échangés par un volume, ou mise à jour DNS |
| Bord épais | Seulement avec `docker-compose.monitoring.yml` (schéma de la section « Surveillance ») |

### Flux de messages

```mermaid
sequenceDiagram
  autonumber
  participant N as Navigateur
  participant C as caddy
  participant X as nginx
  participant D as Django
  participant P as PostgreSQL
  participant G as Google / BCE

  rect rgba(127,119,221,0.12)
  Note over N,P: Ouvrir une page
  N->>C: GET /charts (HTTPS)
  C->>X: HTTP + X-Forwarded-For / -Proto
  X-->>N: index.html, puis /assets/ (cache 1 an)
  N->>X: GET /api/… (via caddy, cookie de session)
  X->>D: proxy, limite 20 req/s par IP
  D->>P: lecture filtrée sur le propriétaire
  D-->>N: JSON
  end

  rect rgba(29,158,117,0.12)
  Note over N,G: Synchroniser la GoogleSheet
  N->>D: POST /api/data/sync/ + jeton CSRF (via caddy, nginx)
  D->>G: onglets (API Sheets ou export) et taux BCE
  D->>P: SheetTable, taux de change
  D-->>N: résultat
  end

  rect rgba(216,90,48,0.12)
  Note over N,G: Se connecter avec Google
  N->>D: GET /api/auth/google/ (limite 10/min)
  D-->>N: 302 vers accounts.google.com
  N->>G: consentement
  G-->>N: 302 vers /api/auth/google/callback/?code=…
  N->>D: callback (code jamais écrit dans les journaux)
  D->>G: échange du code, identifiant sub
  D->>P: compte et session
  D-->>N: cookie de session, retour sur le site
  end
```

**Hauteur** : le temps s'écoule de haut en bas ; chaque bloc de couleur est un cas d'usage, numéroté message par message. Flèche pleine : requête ; flèche en pointillé : réponse. Pour alléger, les blocs « Synchroniser » et « Se connecter » envoient les requêtes du navigateur directement à Django, mais elles passent par caddy et nginx comme dans le premier bloc.

### Apps du backend

| App | Rôle |
|---|---|
| `googlesheet` | Accès à la feuille (lien public, compte Google ou fichier Excel importé), configuration par propriétaire, copie brute des onglets en base, colonnes connues (`schema.py`). Liste et synchronisation des onglets (`/api/data/`, `/api/data/sync/`, `/api/data/<onglet>/sync/`), `/api/sheet-config/` |
| `wealth` | Ce que le site calcule à partir de cette copie : devises (taux BCE), devise d'affichage, mois prochain de `history`, total du jour de `portfolio`. Lecture d'un onglet (`GET /api/data/<onglet>/`) |
| `fx` | Taux de l'euro publiés par la BCE, sans rien savoir de la feuille |
| `funds` | Composition des indices suivis par les ETF (pays, secteurs), lue chez iShares (`/api/funds/`). Données publiques, communes à tous. Ne sait rien de la feuille |
| `legends` | Positions déclarées à la SEC par de grands investisseurs, relues au plus une fois par jour (`/api/legends/`). Publiques, communes à tous. Ne sait rien de la feuille : ce que tu as en commun est calculé dans le navigateur |
| `macro` | Indicateurs macroéconomiques publics de la rubrique Macro (OCDE, BRI, Eurostat, Banque mondiale, FMI), relus au plus une fois par jour (`/api/macro/`), et cours des marchés de sa page Markets (Yahoo Finance, gardés avec ceux de `benchmarks` : `/api/macro/markets/`). Communs à tous. Ne sait rien de la feuille |
| `benchmarks` | Cours des ETF de comparaison de la page Performance (Yahoo Finance) et prix des actifs de « Patrimoine par devise » (Yahoo Finance, The Economist), convertis avec les taux de `fx` (`/api/benchmarks/`, `/api/benchmarks/assets/`). Ne sait rien de la feuille |
| `billing` | Abonnement Stripe : session de paiement, portail client, webhook (`/api/billing/`). Lu par `core/access.py` pour le niveau d'un compte ; n'importe ni `googlesheet` ni `wealth` |
| `ownerpanel` | Page Admin du propriétaire (`/api/owner/`) : lit `accounts`, `billing` et les sessions sans rien y écrire ; garde les graphiques masqués pour tous (`SiteSetting`, rubrique Visibility) |
| `demo` | Feuilles de démo (`/api/demo/`) : profils types aux données fictives, écrits en base comme une feuille synchronisée (`googlesheet.sync.save_table`, puis signal `tables_synced`), lus par la même réponse que `/api/data/<onglet>/` (`wealth.views.table_response`). Voir « Feuilles de démo » |
| `profiles`, `accounts`, `core` | Profil, connexion avec Google (et dernière activité des comptes), code commun |

```
googlesheet ◄──── wealth ────► fx
     │  signal tables_synced   ▲
     └────────────────────────►┘ (receveur : wealth.signals.after_sync)
```

- **Un seul sens** : `wealth` lit les modèles de `googlesheet` ; `googlesheet` n'importe jamais `wealth`.
- **Après une synchronisation**, `sync_sheets` envoie le signal `tables_synced` (propriétaire, onglets enregistrés). `wealth` le reçoit, met les taux à jour, recalcule les devises et garde le total du jour. Ce qu'il renvoie (`fx`) part avec la réponse de la synchronisation.
- **Une seule adresse** : `/api/data/` est montée deux fois dans `overfolio/urls.py`, `googlesheet` d'abord, puis `wealth`.

### Chemins des données

```
Lecture de la base (rapide, à jour après synchronisation)
  Navigateur ──► /api/data/<onglet>/ ──► PostgreSQL
  utilisé par : la page GoogleSheet, les pages de Charts et de Plan

Profil (réglages gardés en base, pas dans le navigateur)
  Navigateur ◄──► /api/profile/ ◄──► PostgreSQL (table profiles_profile)
  utilisé par : les couleurs des actifs (sous le menu de GoogleSheet), les devises de « Patrimoine par devise » et, pour un compte connecté, le mode clair / sombre

Connexion avec Google (obligatoire, comptes avec un accès : core/access.py)
  Navigateur ──► /api/auth/google/start/ ──► Google ──► /api/auth/google/callback/ ──► session Django

Synchronisation Google Sheets ──► PostgreSQL, puis devises recalculées (taux BCE)
  - commande : python manage.py sync_sheets --email toi@gmail.com (ou --all : chaque compte)
  - bouton « Tout actualiser » de la page GoogleSheet (tous les onglets de la liste)
  - ./init.sh --sync
```

La base n'est **jamais mise à jour automatiquement**. Pour une mise à jour régulière, voir « Synchronisation automatique ».

## API

| Méthode | URL | Rôle |
|---|---|---|
| GET | `/api/data/` | Liste des tables en base (nom, nombre de lignes, date de synchronisation, `current` : vrai si la table vient du document configuré, feuille ou fichier ; source inconnue comptée comme à jour) : celles du compte connecté. Il en va de même pour toutes les routes `/api/data/` et `/api/sheet-config/` ; sans session : 401 `login_required` |
| GET | `/api/data/<onglet>/?currency=THB&projection=1` | Colonnes (dans l'ordre) et lignes d'une table, avec ce que le site calcule (voir « Devises et taux de change ») : montants dans la devise demandée (`currency`, EUR par défaut ; 400 `invalid_currency` si le code n'est pas une devise de la BCE), `display_currency` (devise des montants de la réponse), `currency` (devise des montants dans la feuille), `unconverted_rows` (lignes dont les montants sont vidés faute de taux), `computed_columns` (colonnes de devises ajoutées par le site), `currencies_available` (devises proposées par « Patrimoine par devise »), `rates_applied_at`, `previous_day` (pour `portfolio` : `{ date, assets, liabilities, prices }`, le total gardé le jour le plus récent avant celui de sa synchronisation et le prix de chaque ligne ce jour-là (`{ "instrument|enveloppe|courtier|ticker": prix }`, vide pour un relevé d'avant les prix gardés), dans la devise demandée au taux de ce jour-là ; `null` le premier jour ou sans taux ; voir « Snapshot »). `projection=1` (pour `history`, graphiques de Flow et Envelopes) : ajoute le mois prochain tiré de `portfolio` ; `projection` dans la réponse : `{ date, rows, unconverted, source_date }`, ou `null` si rien n'est ajouté (voir « Le mois prochain dans Flow et Envelopes ») ; `price_days` dans la réponse : prix gardés de chaque ligne de `portfolio`, jour par jour, sur les 62 derniers jours, dans la devise demandée au taux de chaque jour, `{ keys: ["instrument|enveloppe|courtier|ticker", …], days: [{ date, prices: [prix ou null, …] }] }`, ou `null` (voir « Prix gardés chaque jour ») ; `price_trends` : dernier cours, moyenne sur 290 jours et droite de régression sur 20 ans de chaque ligne de `portfolio` qui en a une, `{ ligne: { symbol, pct, price, average, sigmas, line, sigma, years, currency, date } }`, ou `null` (voir « Volatility : écart à la tendance »). `day_changes` dans la réponse : variation du jour Yahoo Finance de chaque ligne de `portfolio` qui a un symbole, `{ "instrument|enveloppe|courtier|ticker": { symbol, pct, currency, time } }`, ou `null` (voir « Snapshot : variation par sous-type »). Par défaut, lignes lues par `schema.py` (voir « Colonnes reconnues ») ; `values=raw` (page GoogleSheet) : cellules de la feuille (400 `invalid_values` pour une autre valeur que `raw` ou `clean`). |
| GET | `/api/demo/` | Feuilles de démo (ouvert à tous, sans session) : `{ profiles: [{ id, group, highlight, months, tabs, date, assets, liabilities, net, lines, allocation: [{ asset, amount }] }] }`, montants en euros du dernier relevé, types d'actifs du plus gros au plus petit. `highlight` : page de Charts conseillée (`/charts/<highlight>`) |
| GET | `/api/demo/<profil>/data/<onglet>/?currency=THB&projection=1` | Comme `/api/data/<onglet>/` (mêmes paramètres, même réponse), sur la feuille de démo du profil (ouvert à tous, sans session). Les tables du profil sont écrites à la première demande du mois. 404 `demo_not_found` (profil inconnu), 404 `table_not_found` (onglet absent, comme `stock`) |
| GET | `/api/benchmarks/?ids=sp500,cac40&currency=EUR&from=2025-12-31` | Cours ajustés (dividendes réinvestis) des ETF de comparaison de la page Performance, convertis dans `currency` avec les taux BCE, depuis `from` (10 jours avant, pour le cours du premier relevé) : `{ currency, available: [{ id, symbol, name }], series: [{ id, symbol, name, points: [[jour, cours]] }], error }`. Cours relus chez Yahoo au passage, au plus une fois par heure par ETF ; `error` (`benchmarks_unreachable`, `benchmarks_invalid`) : les cours en base servent. 400 `invalid_benchmark`, `invalid_benchmark_currency`, `invalid_benchmark_date`. Ouverte aux membres (Charts en démo). Communs à tous |
| GET | `/api/benchmarks/assets/?ids=gold,corn&currency=EUR&from=2025-12-31` | Prix d'une unité de chaque actif de « Patrimoine par devise » (`bitcoin`, `gold` : l'once, `corn` : la tonne, `bigmac`, `brent` : le baril) dans `currency`, depuis `from` (10 jours avant ; 400 pour le Big Mac) : `{ currency, series: [{ id, points: [[jour, prix]] }], error }`. Relus au passage comme les ETF ; `error` (`assets_unreachable`, `assets_invalid`) : les prix en base servent. 400 `invalid_asset`, `invalid_asset_currency`, `invalid_asset_date`. Ouverte aux membres. Communs à tous |
| GET | `/api/macro/?series=policy_rate,rate_10y` | Indicateurs de la rubrique Macro : `{ series: { clé: { freq, sources, points: { zone: [[AAAA-MM-JJ, valeur], …] } } }, sources: { code: { url, updated } }, error }`. Valeurs telles que la source les publie (taux et inflation en points de pourcentage), triées par période ; zones `EA`, `FR`, `US`, `CN`, `TH` et `WLD` (le monde, séries annuelles). Une série peut venir de plusieurs sources (l'inflation : OCDE et Eurostat). Chaque source est relue au passage, au plus une fois par jour (une fois par heure après un échec) ; `error` (`macro_unreachable`, `macro_invalid`) : les valeurs en base servent. 400 `invalid_macro_series` (indicateur inconnu ou absent). Accès complet. Communes à tous |
| GET | `/api/legends/` | Investisseurs légendaires : `{ investors: [{ key, name, firm, url, period, filed, previous, total, positions: [{ id, name, tickers, value, share, move, change }], sold: [{ id, name, share }] }], updated, error }` ; `move` : `new`, `add`, `cut`, `same`, ou vide sans trimestre précédent ; `change` : fraction d'actions en plus ou en moins. La SEC est relue au passage, au plus une fois par jour ; `error` (`legends_unreachable`, `legends_invalid`) : les positions connues servent |
| GET | `/api/macro/markets/` | Marchés de Macro > Markets : `{ markets: [{ key, symbol, kind, zone, currency, daily: [[jour, clôture]], weekly: [[jour, clôture]] }], error }` ; `kind` : `equity`, `volatility`, `commodity`, `currency` ; `daily` : les 400 derniers jours, `weekly` : la dernière clôture de chaque semaine depuis 2000. Cours relus chez Yahoo au passage, comme les ETF de comparaison (au plus une fois par heure par symbole) ; `error` (`macro_unreachable`, `macro_invalid`) : les cours en base servent. Accès complet. Communs à tous |
| GET | `/api/funds/` | Indices connus (`key`, `index`, `names`, `tickers`, `exclude`) et leur composition en base : `exposures.area` et `exposures.sector` (`[[nom, part]]`, parts de 0 à 1), `as_of` (date de la composition chez iShares), `source`. Compte connecté, membres compris (Strategy en démo) |
| POST | `/api/funds/refresh/` | Relit chaque composition chez iShares (au plus une fois toutes les 10 minutes par indice), puis même réponse que `GET`, avec `error` (`funds_unreachable`, `funds_invalid` ou vide) et `errors` par indice. La composition déjà en base reste en cas d'erreur |
| GET | `/api/fx/currencies/` | Devises proposées dans le menu du compte : `{ date, currencies: [{ code, rate }] }`, l'euro puis celles cotées par la BCE le dernier jour publié, avec ce taux (unités pour 1 EUR). Communes à tous |
| GET, POST | `/api/data/history-copy/` | Relevé du mois (GoogleSheet > Monthly copy) : `portfolio` recopié à la fin de `history` dans la feuille Google, sans la colonne A, en valeurs seulement. GET : aperçu, rien d'écrit (`rows`, `columns`, `source_range`, `target_row`, `dates`, `duplicates`, `mismatches`). POST `{rows, confirm_duplicate}` : copie, puis `history` actualisée sur le site si elle est dans la liste des onglets (`synced`). 400 `history_copy_google_only` (lien public ou fichier Excel : pas d'écriture possible), `history_copy_no_rows`, `history_copy_no_columns` ; 409 `history_copy_duplicate` (relevé déjà là à la même date, sans confirmation), `history_copy_changed` (portfolio a changé depuis l'aperçu) ; 429 `history_copy_running`. Ouverte aux membres |
| POST | `/api/data/sync/` | Relit tous les onglets de la liste et met la base à jour. Un onglet en erreur garde ses anciennes données s'il vient du même document. Les tables d'un **autre document** (feuille changée sur la page GoogleSheet), ou d'origine inconnue et non relues, sont retirées et listées dans `removed`. 502 si aucun onglet n'a pu être enregistré. Rien n'est retiré si le document ne s'ouvre pas. `fx` : taux BCE mis à jour et devises recalculées (`rates_latest`, `error` : `fx_unreachable` ou `fx_invalid`, `tables`) |
| POST | `/api/data/<onglet>/sync/` | Relit l'onglet dans Google Sheets et met la base à jour |
| GET, PUT, DELETE | `/api/sheet-config/` | Paramètres d'accès au Google Sheet du compte : `{ source, mode, method, values, google, excel, updated_at }` (`source` : `page` si le compte a enregistré quelque chose, sinon `none` ; `mode` : `public_link`, `google`, `excel` ou `none` ; `google` : mode compte Google disponible, autorisé, adresse ; `excel` : en mode Excel, le fichier importé `{ name, size, uploaded_at }`, sinon `null`). `PUT` enregistre le lien ou la feuille du Drive et supprime un fichier Excel importé (400 avec `fields` si la saisie est incomplète), `DELETE` efface la ligne du compte et le fichier Excel (voir « Paramètres saisis sur la page GoogleSheet ») |
| POST | `/api/sheet-config/excel/` | Mode fichier Excel (multipart, champ `file`) : vérifie le fichier, le garde à la place du précédent, passe la configuration en mode Excel et lit ses onglets. `{ config: comme GET /api/sheet-config/, sync: comme POST /api/data/sync/ }` (onglets en échec compris). 400 `excel_file_required`, `excel_too_big` (`max` en Mo), `excel_not_xlsx`, `excel_unreadable`, `no_tabs` : rien n'est changé. Même limite que les synchronisations (`THROTTLE_SYNC`) |
| GET, PUT | `/api/profile/` | Profil gardé en base, celui du compte connecté. `GET` : `{ asset_colors: { type: "#rrggbb" }, theme, chart_currencies, chart_assets, display_currency, volatility_months, performance_days, snapshot_since, model_target, usage_subtypes, goal, annual_notes, fire, estate, privacy, language, market, updated_at }`. `PUT {"asset_colors": {"crypto": "#f9ab00"}}` : remplace les couleurs choisies (`{}` = couleurs par défaut ; mêmes règles que la route ci-dessous, 400 `invalid_asset_colors`). `PUT {"theme": "dark"}` : mode clair / sombre (`light`, `dark`, ou `""` pour suivre le système ; 400 `invalid_theme` sinon). `PUT {"chart_currencies": ["EUR", "THB"]}` : devises de « Patrimoine par devise » (codes ISO, `[]` = toutes ; 400 `invalid_currencies`). `PUT {"chart_assets": ["gold"]}` : ses actifs (`[]` = aucun, `null` = bitcoin et or ; 400 `invalid_chart_assets`). `PUT {"display_currency": "THB"}` : devise d'affichage de Charts et Plan (`""` = euro ; 400 `invalid_currency`). `PUT {"volatility_months": [1, 3, 6]}` : périodes de Volatility en mois (1 à 240, 12 au plus, `[]` = 1, 3 et 12 ; 400 `invalid_volatility_months`). `PUT {"performance_days": [30, 90]}` : périodes de « Variation par sous-type » de Snapshot, en jours (1 à 3650, 8 au plus, `[]` = 30, 90 et 365 ; 400 `invalid_performance_days`). `PUT {"snapshot_since": "2026-03-01"}` : date de départ de « Depuis une date » de Snapshot (AAAA-MM-JJ, années 1900 à 2200, `""` = aucune ; 400 `invalid_snapshot_since`). `PUT {"model_target": {"year": 2040, "basis": "types", "types": {"public equity": 60}, "classes": {}, "monthly": null, "rate": 5}}` : cible de Plan > Your plan (année 2000 à 2200, `basis` `types` ou `classes`, pourcentages de 0 à 100, 60 lignes au plus, versement mensuel positif ou `null`, intérêt composé moyen `rate` en % par an de −20 à 50 ou `null`, année de fin des versements `monthlyEnd`, retrait annuel `withdrawal` (0 à 1 milliard), année de début `withdrawalStart` et hausse `withdrawalGrowth` en % par an de −10 à 20, chacun ou `null` (`withdrawal` et `withdrawalGrowth` ne sont plus utilisés par le site), part de chaque actif dans les versements `split` (% de 0 à 100, `{}` = comme la cible) et âge jusqu'auquel l'argent doit durer `lastAge` (40 à 130, `null` = 95), patrimoine d'usage visé `usageTargets` (un montant en monnaie d'aujourd'hui par type d'actif, 0 à 100 milliards ; absent = son montant d'aujourd'hui), son inflation `usageInflation` (% par an de −5 à 20, `null` = aucune) et son année cible `usageYear` (`null` = celle de la cible) ; `{}` l'efface ; 400 `invalid_model_target`). `PUT {"usage_subtypes": ["Residence", "real estate › property"]}` : sous-types de patrimoine d'usage (valeurs de `Sub Asset`, seules ou en paire « type d'actif › sous-type », 50 au plus, 100 caractères chacun, doublons retirés sans tenir compte des majuscules ; `[]` = aucun ; `null` = liste par défaut du site ; 400 `invalid_usage_subtypes`). `PUT {"goal": {"amount": 500000, "date": "2040-01-01", "monthly": 800, "monthlyGrowth": 1, "rate": 5, "inflation": 2, "withdrawalRate": 4, "source": "today", "solve": "date", "currency": "EUR"}}` : ton plan (montant 0 à 100 milliards, date AAAA-MM-JJ, versement mensuel de −1 à 1 milliard, rendement en % par an de −20 à 50, inflation de −5 à 20, taux de retrait de 1 à 10, départ `start` de 0 à 100 milliards, portefeuille testé `source` : `today`, `target` ou `model:<clé>`, champ à calculer `solve` : `amount`, `date` ou `monthly`, chacun ou `null` ; devise : code ISO ; `{}` l'efface ; 400 `invalid_goal`). `PUT {"annual_notes": {"2025": "Renforcer le PEA"}}` : tes décisions pour l'année suivante, une note par année du bilan (Annual review ; années 1900 à 2200, 100 notes au plus, 5 000 caractères chacune ; remplacées en entier, une note vide est retirée ; 400 `invalid_annual_notes`). `PUT {"fire": {"expenses": 30000, "withdrawalRate": 4, "inflation": 2, "birthYear": 1986, "pensionAge": 64, "partTime": 1000}}` : réglages de Plan > FIRE (dépenses annuelles 0 à 1 milliard, taux de retrait 1 à 10 %, inflation −5 à 20 % par an, année de naissance 1900 à 2100, âge de la retraite 40 à 80, revenu mensuel d'un temps partiel 0 à 100 millions, pension mensuelle estimée `pension` 0 à 10 millions, retraite selon l'âge de départ `pensions` (`{"64": 1500}` : 20 âges au plus, de 40 à 80 ans, montant mensuel 0 à 10 millions), premier départ `pensionStart` (AAAA-MM), rendement des sommes placées `pensionYield` (−5 à 20 % par an) et âge de fin `pensionHorizon` (60 à 120), âges décochés sur le graphique `pensionHidden` (`[65, 69]`, de 40 à 80 ans) ; chacun peut manquer ou être `null` ; `{}` les efface ; 400 `invalid_fire`). `PUT {"estate": {"status": "married", "children": [{"birthYear": 2010}]}}` : réglages de Plan > Estate (schéma `ESTATE_SCHEMA` de `backend/profiles/estate.py`, le même que `lib/estateSettings.js` : situation `single`, `married` ou `pacs`, part du patrimoine `share` 0 à 100 %, année de naissance du conjoint `spouseBirthYear`, option du conjoint `spouseOption` (`quarter`, `usufruct`, `available`, `mixed`), donation au dernier vivant `lastSurvivor` et testament `will` (booléens), enfants `children` (10 au plus : `birthYear`, `common`, `disabled`), régime choisi par ligne `assetRegimes` (`{"PEA|MSCI World": "notMine"}` : 300 au plus, clé de 200 caractères, `estate`, `residence`, `lifeInsurance`, `dutreil` ou `notMine`), contrats d'assurance vie `insurance` (`{"Assurance vie A": {"after70": 20000, "after70Value": 26000, "beneficiaries": "half"}}` : 50 au plus, primes après 70 ans et leur valeur d'aujourd'hui en euros, bénéficiaires `children`, `spouse` ou `half`), petits-enfants `grandchildren` (30 au plus : `birthYear`), donations faites `gifts` (100 au plus : `date` AAAA-MM-JJ, `to` (`child-0`, `grandchild-1`…), `amount` en euros, `kind` `allowance`, `familyCash` ou `housing`), âge de l'horizon `horizonAge` (50 à 110), démarches `checks` (`{"will": {"done": true, "reviewed": "2026-01-15"}}` : 10 au plus), calcul avec les règles en discussion `proposed` (booléen), dossier de transmission : interlocuteurs `contacts` (20 au plus : `role` `notary`, `bank`, `insurer`, `advisor`, `accountant` ou `other`, `name` 100 caractères, `contact` 200 caractères), `documents` (2 000 caractères) et `cryptoWhere` (500 caractères), pays de résidence `countries` (`{"me": "FR", "child-0": "TH"}` : 12 au plus, `FR` ou `TH`), montages `structures` (`{"sci": {"amount": 300000, "cost": 2000}}` : 5 au plus, montant placé et coût par an en euros), dépenses par an `lifestyle` (en euros, 0 à 100 millions), gouvernance familiale `governance` (`{"charter": true}` : 10 au plus), textes refusés s'ils ressemblent à un secret (12 mots en minuscules d'affilée, ou 32 caractères ou plus sans espace) ; une valeur `null` est retirée ; `{}` les efface ; 400 `invalid_estate`). `PUT {"market": {"assets": {"fiat": {"mu": 3}}}}` : hypothèses de marché (`assets` par type, `subs` par type puis sous-type ; `mu` -20 à 50 et `fees` 0 à 10, en % par an ; `{}` les efface). `PUT {"privacy": true}` : montants masqués (booléen ; 400 `invalid_privacy`). `PUT {"language": "en"}` : langue du site (`fr`, `en`, `th`, ou `""` pour celle du navigateur ; 400 `invalid_language`). Seul ce qui est envoyé change |
| GET | `/api/auth/google/start/?next=/page` | Navigation (pas d'appel JSON) : part se connecter chez Google, puis revient sur `next` (une page du site seulement). Sans réglages Google : retour sur `/newpage?error=google_not_configured` |
| GET | `/api/auth/google/callback/` | Retour de Google (adresse déclarée dans Google Cloud) : vérifie `state`, échange le code (PKCE), vérifie le jeton d'identité, ouvre la session. Échec : `/newpage?error=` `google_denied`, `google_state_invalid`, `google_token_failed`, `google_token_invalid`, `google_email_unverified`, `email_not_allowed` (adresse sans accès), `account_blocked` (compte bloqué), `account_disabled` (compte désactivé dans l'admin) |
| GET | `/api/auth/google/drive/start/?next=/googlesheet` | Navigation, compte connecté : autorise l'accès aux feuilles choisies (`drive.file`, accès hors ligne, autorisation progressive). Retour sur `next` avec `?google=connected`, ou `?google_error=` `google_drive_not_configured`, `google_account_mismatch` (autre compte choisi chez Google), `google_drive_denied` (case décochée ; l'accès donné à Overfolio est alors retiré chez Google pour que la case revienne au prochain essai), `google_token_failed`… |
| GET | `/api/auth/google/picker-token/` | Compte connecté et accès accordé : `{ access_token, expires_in, api_key, app_id }` pour le sélecteur de Google (jamais le jeton de rafraîchissement ; `Cache-Control: no-store`). 401 `login_required`, 409 `google_not_authorized` ou `google_access_revoked`, 503 `google_drive_not_configured` |
| POST | `/api/auth/google/drive/revoke/` | Retire l'accès aux feuilles (chez Google et en base) |
| GET | `/api/auth/me/` | `{ configured, authenticated, user?: { email, name, picture }, level?: "member" \| "full", owner?, first_login?, subscription?, trial_days?, billing, sheet_template, contact_email, legal, hidden_charts }` (`legal` : `{ name, status, address, director, host, mediator }`, variables `LEGAL_*`, `''` si vides ; `hidden_charts` : identifiants des éléments masqués pour tous, graphiques de Charts, de Plan et rubriques de Resources, voir « Visibility », aussi sans session ; `contact_email` : adresse du pied de page, `CONTACT_EMAIL` sinon la première de `OWNER_EMAILS`, `''` sans adresse). `sheet_template` : lien « Créer une copie » de la feuille modèle (`https://docs.google.com/spreadsheets/d/<id>/copy`, tiré de `SHEET_TEMPLATE_URL`), ou `null` ; `subscription` (compte connecté) : `{ status, paid, current_period_end, trial_end, cancel_at_period_end }` ou `null`, sans aucun identifiant Stripe ; `trial_days` : jours d'essai offerts au prochain abonnement (0 si le compte a déjà eu son essai) ; `billing` : paiement configuré sur ce serveur ; `owner` : propriétaire du site (menu Admin). Pose le cookie `csrftoken` |
| POST | `/api/price-ranges/` | `{ lines: [{ key, from, to }] }` (400 au plus) → `{ ranges: [{ low, high, symbol } ou null], pending }` : plus bas et plus haut cours en euros de lignes de la feuille du compte, jours compris (page Taxes). `pending` : cours pas encore tous lus, à redemander. En POST : aucun nom de placement dans une adresse |
| POST | `/api/billing/checkout/` | Compte connecté (membre) : crée la session de paiement Stripe de l'abonnement annuel et renvoie `{ url }`, à ouvrir. Prix du serveur, essai la première fois seulement. 409 `already_subscribed` (y compris un abonnement ouvert chez Stripe mais pas encore en base) ou `payment_pending` (renouvellement impayé : passer par le portail), 503 `billing_not_configured`, 502 `billing_unavailable` (Stripe injoignable) |
| POST | `/api/billing/portal/` | Compte connecté : ouvre le portail client Stripe (carte, factures, résiliation), `{ url }`. Corps facultatif `{"flow": "cancel"}` : directement l'écran de résiliation, puis retour sur `/abonnement?resiliation=ok`. 409 `no_customer` (jamais passé par le paiement), 409 `nothing_to_cancel` (rien en cours, ou déjà résilié), 400 `invalid_flow` |
| POST | `/api/billing/webhook/` | Appelé par Stripe seulement : événements signés (`Stripe-Signature`), sans session ni CSRF. 400 sans signature valable, 503 sans réglages Stripe, 500 si Stripe ne répond pas pendant le traitement (il renverra l'événement) |
| GET | `/api/owner/summary/` | Propriétaire seulement (voir « Page Admin ») : `{ accounts, by_access: { owner, free, subscriber, member, blocked, disabled }, subscriptions: { statut: nombre }, sessions, active_5_min, active_24_h, monitoring: { grafana, prometheus }, generated_at }`. 401 `login_required`, 403 `owner_required` |
| PUT | `/api/owner/charts/` | Propriétaire seulement (voir « Visibility ») : liste entière des éléments masqués, corps `{ hidden: [identifiant, …] }` (200 au plus, 80 caractères chacun), enregistré dédoublonné et trié ; renvoie `{ hidden }`. 400 `invalid_hidden_charts`, 401 `login_required`, 403 `owner_required` |
| GET | `/api/owner/accounts/?q=&sort=&page=&page_size=` | Propriétaire seulement : `{ count, page, pages, page_size, sort, results: [{ email, name, access, free_until, subscription: { status, current_period_end, cancel_at_period_end } \| null, created_at, last_seen }] }`. `q` : recherche dans l'adresse ; `sort` : `email`, `created` ou `last_seen`, précédé de `-` pour l'ordre inverse (comptes jamais vus à la fin) ; `page_size` de 1 à 100 (25 par défaut) ; une page au-delà de la dernière donne la dernière. 400 `invalid_sort`, 400 `invalid_page` |
| POST | `/api/auth/logout/` | Ferme la session (jeton CSRF exigé si une session est ouverte) |
| GET, PUT | `/api/sheet-config/tabs/` | `GET` : onglets du document, `{ mode, tabs, selected }`, dans les trois modes. `PUT {"sync_tabs": "portfolio, budget"}` : enregistre seulement la liste des onglets à synchroniser et renvoie les paramètres comme `/api/sheet-config/` (400 `sync_tabs_required` si la liste est vide) |

Les erreurs sont renvoyées en JSON `{"error": "message en français", "code": "code_stable", "params": {…}}` (`backend/core/errors.py`) : `404` (onglet ou document introuvable), `429` (synchronisation trop rapprochée), `502` (erreur de l'API Google). Le site affiche le message dans la langue choisie à partir de `code` et `params` (rubrique `apiErrors` de `frontend/src/i18n/*.json`) ; `error` reste en français pour la ligne de commande. Un formulaire invalide (`400`) ajoute `fields` (messages par champ) et `field_codes` (codes par champ). Le résultat de chaque onglet d'une synchronisation porte aussi `code` et `params`.

**Ajouter une erreur** : choisir un code, le passer à `error_response` (ou à `SheetError(message, code, **params)`), puis ajouter `apiErrors.<code>` dans les trois fichiers de langue. Un oubli fait échouer les tests du serveur : `core/tests_error_codes.py` cherche dans le code chaque code passé à `error_response` ou à une erreur, et vérifie qu'il est traduit.

> Toutes ces routes exigent un compte connecté avec un accès complet (`core/access.py`), sauf `/api/owner/` (propriétaire seulement, 403 `owner_required`), sauf `/api/auth/me/`, `/api/auth/logout/`, la connexion avec Google et le webhook Stripe, et sauf celles de la page GoogleSheet, des feuilles de démo et de l'abonnement, ouvertes aux membres (voir « Comptes et droits ») : sinon 401 `login_required` (pas de session), 402 `subscription_required` (membre), 403 `email_not_allowed` (pas d'accès) ou 403 `account_blocked` (compte bloqué). Les requêtes qui modifient exigent aussi le jeton CSRF.

## Base de données

PostgreSQL, tables créées par les migrations Django (lancées au démarrage du backend).

### Schéma

```mermaid
erDiagram
  googlesheet_sheettable ||--o{ googlesheet_sheetrow : "contient"
  auth_user |o--o| profiles_profile : "un profil par compte"
  auth_user ||--o| accounts_googleaccount : "compte Google"
  auth_user |o--o| accounts_access : "accès gratuit ou blocage"
  auth_user |o--o{ accounts_accesslog : "historique des droits"
  auth_user ||--o| billing_subscription : "abonnement Stripe"
  auth_user |o--o{ googlesheet_sheettable : "tables du compte"
  auth_user |o--o| googlesheet_sheetconfig : "feuille du compte"
  auth_user |o--o| googlesheet_sheetworkbook : "fichier Excel importé"
  auth_user |o--o{ googlesheet_portfolioday : "totaux du compte"
  googlesheet_sheettable {
    bigint id PK
    int user_id FK "vide = site"
    varchar name "unique par propriétaire"
    jsonb columns "ordre des colonnes"
    int header_row "ligne d'en-tête"
    int row_count
    timestamp synced_at
    varchar source "document d'origine"
    varchar currency "devise des montants, EUR par défaut"
    timestamp rates_applied_at "devises recalculées le"
  }
  googlesheet_sheetrow {
    bigint id PK
    bigint table_id FK
    int position "unique par table"
    jsonb data "colonne vers valeur"
    jsonb computed "calculé par le site : fx"
  }
  googlesheet_portfolioday {
    bigint id PK
    int user_id FK "vide = site"
    date day "jour de synchronisation, unique par propriétaire"
    float assets "actifs de portfolio"
    float liabilities "dettes, négatives"
    varchar currency "devise de la feuille"
    varchar source "document d'origine"
    date positions_date "date des positions, vide sinon"
    jsonb prices "prix unitaire de chaque ligne"
    timestamp recorded_at
  }
  googlesheet_sheetconfig {
    bigint id PK
    int user_id FK, UK "vide = site"
    varchar method "google, excel ou vide"
    varchar sheet_id
    varchar doc_name "nom affiché (Drive ou fichier Excel)"
    varchar sync_tabs
    timestamp updated_at
  }
  googlesheet_sheetworkbook {
    bigint id PK
    int user_id FK, UK "vide = site"
    varchar name "nom du fichier"
    bytea content "fichier .xlsx tel qu'envoyé"
    int size "octets"
    timestamp uploaded_at
  }
  profiles_profile {
    bigint id PK
    int user_id FK "vide = ancienne installation"
    jsonb asset_colors "type vers couleur"
    varchar theme "light, dark ou vide"
    jsonb chart_currencies "devises de Patrimoine par devise"
    jsonb chart_assets "actifs de Patrimoine par devise, null = défaut"
    varchar display_currency "devise de Charts et Plan, vide = EUR"
    jsonb volatility_months "périodes de Volatility en mois, vide = 1, 3, 12"
    jsonb performance_days "périodes de Snapshot en jours, vide = 30, 90, 365"
    varchar snapshot_since "ancienne date choisie de Snapshot, plus utilisée par le site"
    jsonb model_target "cible de Plan > Your plan, vide = rien de réglé"
    jsonb usage_subtypes "sous-types de patrimoine d'usage, null = liste par défaut"
    jsonb goal "ton plan : montant, date, versement, rendement, inflation, retrait, départ, portefeuille, devise ; vide = rien de réglé"
    jsonb annual_notes "décisions pour l'année suivante, une note par année (Annual review)"
    jsonb fire "réglages personnels du plan : dépenses, naissance, retraite, pensions (temps partiel : plus utilisé ; retrait et inflation : anciens réglages, lus en secours)"
    timestamp updated_at
  }
  accounts_access {
    bigint id PK
    int user_id FK, UK "vide = en attente de première connexion"
    varchar email "adresse de la décision ; unique en attente"
    varchar status "free | blocked"
    date until "accès gratuit : dernier jour, vide = sans fin"
    varchar note
    timestamp created_at
    timestamp updated_at
  }
  accounts_accesslog {
    bigint id PK
    int user_id FK "vide après suppression du compte"
    varchar email "effacée à la suppression du compte"
    varchar action "grant | revoke | block | unblock | claim | delete"
    varchar origin "command | migration | login"
    varchar note
    timestamp created_at
  }
  billing_subscription {
    bigint id PK
    int user_id FK, UK
    varchar stripe_customer_id UK "client Stripe (cus_)"
    varchar stripe_subscription_id "abonnement Stripe (sub_)"
    varchar status "active | trialing | past_due | canceled…"
    varchar price_id
    timestamp current_period_start
    timestamp current_period_end
    timestamp trial_end
    boolean trial_used "un seul essai par compte"
    boolean cancel_at_period_end
    timestamp created_at
    timestamp updated_at
  }
  billing_stripeevent {
    bigint id PK
    varchar event_id UK "événement Stripe (evt_)"
    varchar type
    timestamp received_at
  }
  accounts_googleaccount {
    bigint id PK
    int user_id FK, UK
    varchar sub UK "identifiant Google"
    varchar email
    varchar name
    varchar picture
    text drive_refresh_token "chiffré (mode compte Google)"
    timestamp drive_authorized_at
    timestamp last_seen "dernière activité, à la minute"
    timestamp created_at
    timestamp updated_at
  }
  fx_exchangerate {
    bigint id PK
    date date "jour de cotation"
    varchar currency "code ISO, unique avec date"
    numeric rate "unités pour 1 EUR"
    varchar source "ECB"
  }
  ownerpanel_sitesetting {
    bigint id PK
    varchar key "réglage, unique (hidden_charts)"
    jsonb value "valeur (liste des graphiques masqués)"
    timestamptz updated_at
  }
  funds_fund {
    bigint id PK
    varchar key "indice du catalogue, unique"
    varchar source "ETF iShares lu"
    date as_of "date de la composition"
    int holdings "actions lues"
    timestamptz updated_at
  }
  funds_fundexposure {
    bigint id PK
    bigint fund_id FK
    varchar dimension "area ou sector"
    varchar name "pays ou secteur (anglais, iShares)"
    float weight "part de 0 à 1"
  }
  benchmarks_benchmarkprice {
    bigint id PK
    varchar symbol "symbole Yahoo, unique avec date"
    date date "jour de bourse"
    float close "cours ajusté des dividendes"
    varchar currency "devise de cotation"
  }
  legends_legendreport {
    bigint id PK
    varchar investor "legends/investors.py, unique avec le trimestre"
    date period "fin du trimestre"
    date filed "dernier dépôt"
    json accessions "déclarations lues"
    json lines "positions : titre, nom, symboles, valeur en dollars, actions"
  }
  legends_legendcheck {
    varchar investor PK
    timestamptz checked_at "dernière tentative"
    timestamptz updated_at "dernière lecture réussie"
    varchar error "code de la dernière tentative, vide si réussie"
  }
  macro_macropoint {
    bigint id PK
    varchar series "indicateur, unique avec zone et période"
    varchar area "zone : EA, FR, US, CN, TH, WLD"
    date period "début du mois, du trimestre ou de l'année"
    float value "telle que la source la publie"
  }
  macro_macrofetch {
    varchar job PK "requête de macro/sources.py"
    timestamptz checked_at "dernière tentative"
    timestamptz updated_at "dernière lecture réussie"
    varchar error "code de la dernière tentative, vide si réussie"
  }
  benchmarks_symboldays {
    bigint id PK
    varchar symbol UK
    varchar currency
    date since
    json days
    timestamptz fetched_at
  }
  benchmarks_pricetrend {
    bigint id PK
    varchar symbol "symbole Yahoo, unique"
    varchar currency "devise de cotation"
    float price "dernier cours"
    float average "cours moyen des 290 derniers jours"
    float line "droite de régression au dernier jour, ou vide"
    float sigma "écart-type des logarithmes autour de la droite, ou vide"
    float years "années de cours de la droite, 20 au plus"
    date last_date "jour du dernier cours"
    timestamptz fetched_at
  }
  benchmarks_dayquote {
    bigint id PK
    varchar symbol "symbole Yahoo, unique"
    varchar currency "devise de cotation"
    float price "dernier cours"
    float previous_close "clôture de la séance d'avant"
    timestamptz market_time "heure du dernier cours"
    timestamptz fetched_at
  }
  auth_user {
    int id PK
    varchar username
    varchar email
  }
```

Le schéma ne montre que les tables du projet ; Django ajoute les siennes (sessions, admin, permissions, migrations). Une ligne sans utilisateur (`user_id` vide) vient de l'ancien mode sans compte : plus personne ne la voit, `delete_site_data` la supprime (voir « Synchronisation »). Pour `auth_user`, seules les colonnes utiles ici sont montrées. `fx_exchangerate`, `benchmarks_benchmarkprice`, `benchmarks_dayquote`, `macro_macropoint`, `macro_macrofetch` et `ownerpanel_sitesetting` ne sont liées à aucune table : taux, cours, indicateurs et réglages du site sont communs à tous les comptes.

### Tables

| Table | Modèle | Contenu |
|---|---|---|
| `googlesheet_sheettable` | `SheetTable` | Une ligne par onglet et par propriétaire (`user` : le compte ; vide = ancienne installation, jamais lue ; nom unique par propriétaire) : nom, ordre des colonnes, ligne d'en-tête, nombre de lignes, date de synchronisation, `source` (document d'origine : son identifiant, ou `nom:<nom>` ; vide pour les tables d'avant ce champ), `currency` (devise des montants, lue au-dessus de l'en-tête : case M1 de `portfolio`), `rates_applied_at` (dernier calcul des devises) |
| `googlesheet_sheetrow` | `SheetRow` | Une ligne par ligne de données, sous la forme JSON `{colonne: valeur}` : n'importe quelle structure de feuille passe sans migration. `computed` : ce que le site calcule avec les taux BCE à la synchronisation, sans toucher aux valeurs de la feuille (`fx` : le relevé dans chaque devise, pour `history`) |
| `googlesheet_portfolioday` | `PortfolioDay` | Total de `portfolio` gardé à chaque synchronisation, une ligne par jour et par propriétaire (la dernière synchronisation du jour remplace la précédente ; jour du serveur, en UTC) : actifs, dettes, devise de la feuille, document d'origine (`source` : un total d'une autre feuille n'est jamais comparé). Avec lui, `prices` : le prix unitaire de chaque ligne (`Assets Master Currency` ÷ `Quantity`, ligne = « instrument|enveloppe|courtier », puis « |ticker » s'il y en a un, en minuscules : `line_key` de `wealth/daily.py`) à la date des positions (`positions_date`). Sert à la variation « 24h » de Snapshot et au départ des périodes courtes de Snapshot et Volatility (`wealth/daily.py`, migration `wealth 0002`). Modèle de l'app `wealth`, sous le nom de table qu'il avait dans `googlesheet` |
| `googlesheet_sheetconfig` | `SheetConfig` | Paramètres d'accès saisis sur la page GoogleSheet : une ligne pour le site (absente tant que rien n'est enregistré : le `.env` s'applique), une par compte connecté (jamais de repli sur le `.env`) ; une seule par propriétaire (contrainte `uniq_sheetconfig_owner`). `method` = `google` pour le mode compte Google, `excel` pour le fichier Excel importé, vide pour le lien public ; `sheet_id` : la feuille (vide en mode Excel) ; `doc_name` : son nom affiché (mode compte Google) ou le nom du fichier (mode Excel) ; `sync_tabs` : les onglets |
| `googlesheet_sheetworkbook` | `SheetWorkbook` | Mode fichier Excel : le fichier `.xlsx` importé depuis l'ordinateur, tel qu'envoyé (10 Mo au plus), avec son nom, sa taille et sa date ; un seul par propriétaire (contrainte `uniq_sheetworkbook_owner`). Relu par Tout actualiser, jamais lu à chaque requête. Remplacé à chaque import, supprimé quand on passe à un autre mode, qu'on efface la configuration ou que le compte est supprimé |
| `profiles_profile` | `Profile` | Réglages gardés en base : couleurs des types d'actifs (`asset_colors`), mode clair / sombre (`theme`), devises affichées dans « Patrimoine par devise » (`chart_currencies`, vide = toutes) et actifs en courbes (`chart_assets`, `null` = bitcoin et or), devise d'affichage de Charts et Plan (`display_currency`, vide = euro) et périodes de Volatility (`volatility_months`, en mois, vide = 1, 3 et 12) et de Snapshot (`performance_days`, en jours, vide = 30, 90 et 365), ancienne date choisie de Snapshot (`snapshot_since`, plus utilisée par le site) : gardées ici pour un compte, dans le navigateur pour un visiteur. Cible de Plan > Your plan (`model_target` : année, base, pourcentages, versement mensuel, sa fin et sa répartition par actif, rendement, début des retraits, âge à tenir) sous-types de patrimoine d'usage (`usage_subtypes`, `null` = liste par défaut) et ton plan (`goal` : versement mensuel, rendement, inflation, taux de retrait, départ, portefeuille testé, devise des montants ; montant visé, date et champ à calculer d'autrefois : encore acceptés, plus lus), tes décisions pour l'année suivante (`annual_notes`, une note par année, page Annual review), réglages de Plan > FIRE (`fire`), toujours sur le profil. Un profil sans utilisateur pour le site (visiteurs non connectés), puis un par compte connecté (voir « Connexion avec Google ») |
| `accounts_googleaccount` | `GoogleAccount` | Compte Google d'un utilisateur : identifiant Google `sub` (unique), e-mail, nom, photo. Mode compte Google : jeton de rafraîchissement Google **chiffré** (`drive_refresh_token`, vide si l'accès n'est pas accordé). `last_seen` : dernière activité du compte, à la minute près (page Admin) |
| `accounts_access` | `Access` | Exceptions décidées par le propriétaire (`manage.py access`) : accès gratuit complet (`free`, jusqu'à `until` inclus ou sans fin) ou blocage (`blocked`). Rattachée au compte ; pour une adresse jamais connectée, en attente sous son `email` et rattachée à sa première connexion |
| `accounts_accesslog` | `AccessLog` | Historique des droits : action, origine (commande, migration, connexion), note, date. L'adresse est effacée quand le compte est supprimé |
| `billing_subscription` | `Subscription` | Abonnement Stripe d'un compte : identifiants du client et de l'abonnement, statut, période, essai. Créée à la première session de paiement, puis **écrite seulement par le webhook**, d'après l'abonnement relu chez Stripe. Aucune donnée de carte |
| `billing_stripeevent` | `StripeEvent` | Événements Stripe déjà traités : un événement renvoyé n'est appliqué qu'une fois |
| `funds_fund` | `Fund` | Indice suivi par des ETF (MSCI World, S&P 500…) : ETF iShares lu, date de sa composition, nombre d'actions. Données publiques, communes à tout le site |
| `funds_fundexposure` | `FundExposure` | Part d'un pays (`area`) ou d'un secteur (`sector`) dans un indice, actions seules, ramenées à 100 % (unique par indice, dimension et nom) |
| `benchmarks_benchmarkprice` | `BenchmarkPrice` | Cours de clôture ajusté (dividendes réinvestis) des ETF de comparaison de Performance et des marchés de Macro > Markets (indices, VIX, or, pétrole, dollar), et prix des actifs de « Patrimoine par devise » : une ligne par jour de bourse et par symbole (unique), dans la devise de cotation ; Big Mac : symboles `BIGMAC-<devise>`, une ligne par édition. Communs à tous |
| `benchmarks_dayquote` | `DayQuote` | Dernier cours et clôture de la séance d'avant d'un symbole Yahoo Finance, relus à chaque synchronisation de `portfolio` pour ses lignes qui ont un symbole (`wealth/day_changes.py`) : variation du jour « 1 jour » de Snapshot. Une ligne par symbole, remplacée à chaque lecture. Commun à tous |
| `benchmarks_symboldays` | `SymbolDays` | Plus bas et plus haut cours de chaque séance d'un symbole Yahoo Finance depuis `since` (`wealth/price_ranges.py`) : fourchettes de la page Taxes. Données publiques, communes à tous les comptes |
| `benchmarks_pricetrend` | `PriceTrend` | Dernier cours d'un symbole Yahoo Finance sa moyenne sur 290 jours et sa droite de régression sur 20 ans (`wealth/trends.py`) : écart à la tendance de Volatility. Une ligne par symbole, remplacée à chaque lecture. Commun à tout le site |
| `macro_macropoint` | `MacroPoint` | Valeur d'un indicateur public de la rubrique Macro pour une zone et une période (unique par série, zone et période) : taux directeur, taux à 3 mois, à 10 ans, au jour le jour, inflation, chômage, croissance, indicateur avancé, confiance, population, vieillissement, PIB, dette publique. Remplacée quand la source la révise. Commune à tous |
| `macro_macrofetch` | `MacroFetch` | Dernière lecture de chaque requête de `macro/sources.py` : tentative, réussite, code d'erreur. Sert à ne pas relire une source plus d'une fois par jour |
| `legends_legendreport` | `LegendReport` | Positions déclarées à la SEC par un investisseur à la fin d'un trimestre, déclarations rectificatives comprises. Données publiques, communes à tous les comptes |
| `legends_legendcheck` | `LegendCheck` | Dernière vérification des déclarations d'un investisseur : tentative, réussite, code d'erreur. Sert à ne pas interroger la SEC plus d'une fois par jour |
| `ownerpanel_sitesetting` | `SiteSetting` | Réglage de tout le site choisi par le propriétaire, valeur en JSON : `hidden_charts`, graphiques de Charts masqués pour tous, et ceux de Plan, Macro et Resources (rubrique Visibility) |
| `fx_exchangerate` | `ExchangeRate` | Taux de référence de l'euro publiés par la BCE : une ligne par jour de cotation et par devise (unique), taux = unités de la devise pour 1 EUR. Communs à tous |
| `auth_user` | `User` (Django) | Comptes Django : l'administrateur (`createsuperuser`) et un utilisateur par compte Google connecté (`google-<sub>`, sans mot de passe) |

### Synchronisation

La synchronisation recopie chaque onglet dans `googlesheet_sheettable` et `googlesheet_sheetrow`, pour le propriétaire de la requête : le compte connecté. La commande `python manage.py sync_sheets` synchronise un compte (`--email`) ou chaque compte à accès complet (voir « Comptes et droits ») qui a enregistré une feuille (`--all`).

**Données du site (avant les comptes)** : les lignes sans propriétaire (`user` vide) viennent du temps où le site marchait sans connexion. Le site étant réservé aux comptes, plus personne ne les voit : `python manage.py delete_site_data` les supprime une fois pour toutes (configuration GoogleSheet du site, tables et leurs lignes, jours de portfolio, profil du site). Elle liste d'abord ce qu'elle va supprimer et demande « oui » ; `--dry-run` liste seulement, `--noinput` ne demande pas. Les comptes et les taux de change ne sont pas touchés. Un nouveau compte ne recrée plus de profil du site.

Chaque synchronisation remplace le contenu d'un onglet en une seule transaction : si l'écriture échoue en cours de route, l'onglet garde ses anciennes lignes. Un onglet en erreur n'empêche pas les autres, et un onglet qui renvoie zéro ligne n'écrase pas des données existantes. **Formules pas encore calculées** : une feuille qu'on n'a pas ouverte depuis la veille (`=TODAY()`, `GOOGLEFINANCE`…) peut être lue en plein recalcul. Un onglet où des cases affichent « Loading... » est relu après 3 puis 6 secondes ; un onglet dont **tous les montants** (`Assets Master Currency`) sont vides ou en erreur (`#N/A`…), alors que la base en a, n'est pas écrit (`amounts_not_ready` : ses anciennes données restent, les graphiques aussi), et le log compte les cases en erreur. Ensuite, les taux de la BCE sont mis à jour et les devises recalculées pour `history` et les tables qui ne sont pas en euros (voir « Devises et taux de change »). Enfin, si `portfolio` a été enregistrée, son total du jour est gardé dans `googlesheet_portfolioday` (variation « 24h » de Snapshot).

Exemple de requête (total en euros par type d'actif) :

```bash
docker compose exec db psql -U overfoliouser -d overfoliodb -c "
select r.data->>'Asset' as asset,
       sum(nullif(r.data->>'Assets Master Currency','')::numeric) as total_eur
from googlesheet_sheetrow r
join googlesheet_sheettable t on t.id = r.table_id
where t.name = 'portfolio'
group by 1 order by 2 desc;"
```

### Colonnes reconnues

`backend/googlesheet/schema.py` déclare les colonnes connues de chaque onglet (`portfolio`, `history`, `stock`, `inout`, `budget`, `envelopes`, `income`) : un nom canonique, les autres noms acceptés et un type.

| Type | Valeur lue | Exemple |
|---|---|---|
| `date` | `AAAA-MM-JJ`, ou vide | `14/11/2026`, `2026-11-14`, numéro de série Google Sheets |
| `amount` | nombre, ou vide ; converti dans la devise d'affichage | `1 234,56 €`, `1.234,56`, `1,234.56`, `1.234.567` |
| `number` | nombre, ou vide ; jamais converti | une quantité |
| `text` | texte sans espaces autour | |

- **Noms** : comparés sans tenir compte de la casse, des accents, des espaces, de `_` ni de `-`. Par exemple, `Enveloppe`, `Compte` et `Wrapper` sont lus comme `Envelope`.
- **Montant investi** (`Invested`, facultative, type `amount`) : ce que tu as payé pour la ligne (prix de revient, frais d'achat compris), aussi lu sous les noms `Investi`, `Montant investi`, `Cost`, `Cost basis`, `Coût`, `Prix de revient`, `PRU total`, `Book value`. Il donne les **plus-values latentes** de Snapshot et d'Envelopes (`lib/unrealized.js`).
- **Prêts** (facultatives, sur la ligne de la dette) : `Rate` (taux annuel en %, `1,6` pour 1,6 % ; une cellule au format pourcentage est aussi comprise ; aussi `Taux`, `Interest rate`), `Payment` (mensualité, type `amount` ; aussi `Mensualité`, `Monthly payment`), `End Date` (date de la dernière mensualité ; aussi `Date de fin`, `Maturity`). Elles donnent le **détail de tes crédits** sous « Tes crédits » de Flow (`lib/credits.js`). Le signe `%` d'une cellule est ignoré à la lecture d'un nombre (`1,5 %` se lit 1,5).
- **Frais annuels** (`Fees`, facultative, type `number`, dans `portfolio`, `stock` ou `history`) : frais de la ligne en % par an (`0,2` pour 0,2 % : frais courants d'un ETF ou d'un fonds, frais de gestion d'un contrat ; aussi `Frais`, `Frais %`, `Frais annuels`, `Frais de gestion`, `TER`, `Expense ratio`, `OCF`, `Ongoing charges`). Une cellule au format pourcentage est lue dans la même unité, comme pour `Rate` (`PERCENT_COLUMNS` : le serveur regarde le format de la cellule, `_with_percents` de `googlesheet/services.py`) ; une feuille synchronisée avant cette lecture garde des fractions, reconnues par `feeScale` jusqu'à la synchronisation suivante. Un taux de plus de 10 % est écarté. Elle donne les **frais de l'année** d'Annual review (`lib/fees.js`).
- **Onglet `envelopes`** (facultatif) : `Envelope` (nom de l'enveloppe, le même que dans `portfolio` ; aussi `Enveloppe`, `Compte`, `Account`, `Wrapper`), `Opened` (date d'ouverture ; aussi `Date d'ouverture`, `Ouverture`, `Ouvert le`, `Opening date`), `Contributions` (versements cumulés, type `amount` ; aussi `Versements`, `Versements cumulés`, `Total versé`, `Deposits`), `Ceiling` (plafond, s'il diffère de celui que le site connaît ; aussi `Plafond`, `Limit`), `Type` (si le nom ne dit pas le type ; aussi `Kind`, `Catégorie`). Elles donnent les **plafonds et dates clés** d'Envelopes (`lib/envelopeAccounts.js`). Plan > FIRE s'en sert aussi : « Dans quel ordre retirer » (`components/fire/FireOrder.vue`, `withdrawalOrder` de `lib/fireOrder.js`) range tes enveloppes de `portfolio` (sans le patrimoine d'usage, montants nets) à ta date FIRE : 1. assurance vie passée 8 ans, jusqu'à l'abattement annuel sur les gains (4 600 € seul, 9 200 € en couple, en 2026) ; 2. PEA passé 5 ans (gains exonérés d'impôt sur le revenu, retraits sans fermer le plan) ; 3. compte-titres et assurance vie au-delà de l'abattement ; puis le matelas (Livret A, LDDS, LEP : une à trois années de dépenses), les enveloppes sans date d'ouverture ou pas encore à leur date clé, les bloquées (PER, PEE) et les types inconnus. Règles françaises en résumé : une information, pas un conseil fiscal.
- **Onglet `income`** (facultatif) : `Date` (jour où le revenu est reçu), `Type` (dividende, loyer, intérêts, coupon… ; aussi `Nature`, `Catégorie`, `Category`, `Kind`), `Instrument` (ce qui l'a versé ; aussi `Source`, `Placement`), `Envelope`, `Amount` (montant reçu, type `amount`, converti dans la devise d'affichage ; aussi `Montant`, `Montant reçu`, `Value`, `Net`). Elles donnent les **revenus de tes placements** d'Annual review (`lib/income.js`).
- **Patrimoine d'un versement** (`Wealth`, facultative, dans `inout` ; aussi `Patrimoine`, `Type de patrimoine`, `Wealth type`) : `financier` ou `usage` (aussi `financial`, `personal use`…), le patrimoine où va l'argent de la ligne. Une case vide ou inconnue compte comme financier ; sans aucune case reconnue, tout se calcule comme sans la colonne (`usageFlowTest` de `lib/flowWealth.js`). Performance et le versement mensuel de Plan s'en servent ; Flow, Month review et Annual review comptent toutes les lignes et écrivent la part de chaque patrimoine (« Entrées, sorties et impôts » de Flow peut n'en montrer qu'un).
- **Doublons** : si deux colonnes portent des noms du même canonique, la première dans l'ordre de la feuille l'emporte.
- **Colonnes inconnues** : elles passent telles quelles.
- **Colonnes de devise** : dans les onglets de positions (`history`, `portfolio`, `stock`), `EUR`, `USD` ou `Total USD` sont des montants dans cette devise, renommés du code de la devise. S'il y en a plusieurs pour une même devise, une colonne d'actifs (`Assets USD`) passe avant les autres, puis l'ordre de la feuille ; les autres gardent leur nom et ne sont pas typées.
- **Autres onglets** : un onglet ajouté à la liste de synchronisation n'a que ses montants reconnus (`Assets Master Currency`, `Liabilities Master Currency`).
- **Cellule illisible** : un montant ou une date qu'on ne sait pas lire est vidé et compté (`invalid_cells` de `normalize_rows`), jamais remplacé par 0. Sous chaque graphique, une ligne en rouge dit combien de cellules de l'onglet n'ont pas été comptées (`components/charts/TableSyncLabel.vue`), pour qu'un montant mal saisi ne disparaisse pas sans explication.

La base garde les cellules telles que la feuille les donne. La lecture se fait à chaque requête (`normalize_rows`) : un nom accepté ajouté dans `schema.py` vaut tout de suite, sans resynchroniser. Les calculs du serveur passent déjà par ce fichier (devises, total du jour, mois prochain). `GET /api/data/<onglet>/` envoie les lignes ainsi lues :

| Champ | Contenu |
|---|---|
| `columns`, `rows` | Noms canoniques, dans l'ordre de la feuille ; valeurs selon leur type (montants déjà dans la devise demandée) |
| `types` | `{ colonne: "date" \| "amount" \| "number" \| "text" }`, pour les colonnes connues seulement |
| `sheet_names` | `{ colonne: nom dans la feuille }` : les messages citent les noms de ta feuille |
| `invalid_cells` | Nombre de cellules remplies mais illisibles, envoyées vides |

Le reste de la réponse ne change pas. C'est la réponse par défaut, et toutes les pages du site la lisent. Seule la page GoogleSheet, qui montre la feuille telle quelle, demande `values=raw` (`useTable(nom, { raw: true })`) : cellules de la feuille, sans `types`, `sheet_names` ni `invalid_cells`. Le paramètre s'appelle `values` et pas `format`, que Django REST Framework réserve au choix du rendu.

## Synchronisation Google Sheets vers la base

La commande fait pour un compte ce que fait **Tout actualiser** sur sa page GoogleSheet, avec la feuille et les onglets qu'il y a enregistrés. Il faut dire quel compte : `--email` (adresse Google, répétable) ou `--all`.

```bash
# Simulation : lit les onglets sans rien écrire
docker compose exec -T backend python manage.py sync_sheets --email toi@gmail.com --dry-run

# Synchronisation complète d'un compte
docker compose exec -T backend python manage.py sync_sheets --email toi@gmail.com

# Chaque compte à accès complet qui a enregistré une feuille (un compte en échec n'arrête pas les autres)
docker compose exec -T backend python manage.py sync_sheets --all

# Quelques onglets seulement
docker compose exec -T backend python manage.py sync_sheets --email toi@gmail.com --tabs portfolio,history

# Forcer la ligne d'en-tête d'un onglet (si elle est mal détectée)
docker compose exec -T backend python manage.py sync_sheets --email toi@gmail.com --header-row budget=2
```

Autre option : `--allow-empty` (autorise un onglet vide à remplacer des données). Un compte sans feuille enregistrée est passé ; la commande finit en erreur si un compte a échoué.

### Synchronisation automatique

Cron sur la machine hôte (`crontab -e`), toutes les 30 minutes :

```
*/30 * * * * cd ~/overfolio && docker compose exec -T backend python manage.py sync_sheets --all >> ~/overfolio/sync.log 2>&1
```

Sous WSL, le service cron doit être démarré (`sudo service cron start`), et la synchronisation ne s'exécute que lorsque WSL est ouvert. Évite un intervalle inférieur à 5 minutes, à cause des quotas de l'API Google.

## Devises et taux de change

Le site garde en base les **taux de référence de l'euro publiés par la BCE** (Banque centrale européenne) : 29 devises, chaque jour ouvré vers 16 h (heure de Francfort), depuis 1999. Il s'en sert pour deux calculs (`backend/wealth/currencies.py`). Les valeurs de la feuille ne sont jamais modifiées.

```
   BCE (www.ecb.europa.eu)                     onglets synchronisés
             │ app fx : ecb.py                          │ sync.py
             ▼                                          ▼
   fx_exchangerate (date, devise, taux)      googlesheet_sheetrow.data (feuille)
             └──────────────┬───────────────────────────┘
                            ▼  wealth/currencies.py (signal tables_synced)
        après chaque synchronisation : googlesheet_sheetrow.computed["fx"]
                                       (history, le relevé dans chaque devise)
        à chaque lecture : montants de la feuille convertis dans la devise demandée
                            ▼  GET /api/data/<onglet>/?currency=THB (fusion)
   Charts, Plan (devise du menu du compte) ; page GoogleSheet (euros)
```

| Table | Calcul |
|---|---|
| `history` | Les montants (`Assets Master Currency`, `Liabilities Master Currency`) sont en euros. Pour chaque relevé, le site calcule actifs + dettes (une dette est négative) dans chaque devise, au taux du jour du relevé. Les colonnes `EUR`, `USD`, `CHF`, `THB` de la feuille ne sont donc plus nécessaires ; une colonne de devise encore présente dans la feuille l'emporte sur le calcul. Une ligne d'avant ces deux colonnes, qui n'a que `EUR`, part de `EUR` |
| Toutes, à chaque lecture | Devise de la feuille : lue au-dessus de la ligne d'en-tête, le code de devise le plus proche de la colonne `Assets Master Currency` (case M1 de `portfolio`) ; sans code, EUR. Si la devise demandée (`?currency=`, EUR par défaut) est une autre, les colonnes de montants sont converties, en passant par l'euro, au taux du jour de chaque ligne (sans date, au dernier taux) : `Assets Master Currency` et `Liabilities Master Currency` partout, plus `in`, `out`, `tax` pour `inout` et `Valeur` pour `budget`. Sans taux pour un jour, le montant est vidé plutôt que faux, et la page le signale en rouge |

- **Taux d'un jour** : celui du jour, sinon du dernier jour de cotation (week-ends, jours fériés), au plus 7 jours avant (`fx/rates.py`). Après le dernier jour publié (taux du jour pas encore paru, BCE injoignable), le dernier taux sert. Les anciennes devises de l'historique (RUB, HRK, BGN…) sont gardées mais pas proposées.
- **Mise à jour des taux** : à chaque synchronisation (Tout actualiser, `sync_sheets`), au plus une fois par heure. Base vide, ou dernier taux de plus de 80 jours : tout l'historique (un fichier zip) ; sinon, les 90 derniers jours (un petit fichier XML), seuls les jours manquants sont ajoutés. Le backend doit pouvoir joindre `www.ecb.europa.eu`.
- **BCE injoignable** : la synchronisation se fait quand même, avec les taux déjà en base ; la page GoogleSheet affiche le message.
- **Devises affichées** : « Patrimoine par devise » montre celles du profil (`chart_currencies`), par défaut EUR, USD, CHF et THB, plus la devise d'affichage : c'est la devise principale, celle des autres graphiques de Flow, toujours cochée (marquée « principale » ; elle se change dans le menu du compte). « Ajouter une devise » propose les autres devises de la BCE ; la page se recharge avec la nouvelle colonne. Sur la page Flow, ce choix est dans le cadre du graphique, sous son titre : il ne sert qu'à lui.
- **Actifs de « Patrimoine par devise »** (`lib/chartAssets.js`, `components/charts/AssetPicker.vue`) : sous les devises, une courbe par actif choisi parmi bitcoin, or, maïs, Big Mac et Brent ; bitcoin et or par défaut, choix gardé sur le profil (`chart_assets`).
  - **Ce que dit une courbe** : la quantité que tout ton patrimoine du mois permet d'acheter (`assetLines` : patrimoine dans la devise principale ÷ dernier prix connu à la date du relevé, vieux de 45 jours au plus, 400 pour le Big Mac). Une courbe sous les barres : l'actif a pris plus de valeur que la monnaie. Ce n'est pas une performance : versements et retraits compris.
  - **Échelle** : une par actif, comme les devises ; la courbe part de la barre de la devise principale. Les barres s'atténuent quand une courbe est affichée ; chaque courbe a sa couleur et son tracé (`ASSET_LINES` de `lib/palette.js`), un filet de la couleur du fond, et son nom au bout (`nameOffsets` évite qu'ils se recouvrent).
  - **Quantités** dans l'infobulle, le tableau et la liste sous le graphique (`ChartRecap.vue`, du premier au dernier mois). Elles valent tout ton patrimoine : Privacy les masque (`formatWealthQuantity`), contrairement aux autres quantités du site.
  - **Prix** (`backend/benchmarks/assets.py`, demandés par `lib/assetPrices.js`) : Yahoo Finance pour le bitcoin (`BTC-USD`), l'or (`GC=F`, l'once), le maïs (`ZC=F`, coté en cents par boisseau de 56 livres, converti en tonnes) et le Brent (`BZ=F`, le baril), ces trois-là en contrats à terme ; mêmes règles que les ETF de comparaison. Big Mac (`bigmac.py`) : indice de The Economist (fichier public sur GitHub, licence CC BY 4.0, source citée sous le graphique), prix du pays de la devise principale (moyenne de la zone euro pour l'euro), sinon celui de la zone euro converti ; deux éditions par an, relu seulement quand une nouvelle a pu sortir. Sans prix, le graphique garde ses devises et une note nomme l'actif manquant.
  - **Ajouter un actif** : une ligne dans `ASSETS` (serveur), puis `ASSET_IDS`, `ASSET_LINES` avec sa couleur dans `SERIES_COLORS.assetLines`, et la rubrique `chartAssets` des trois langues.

### Devise d'affichage

La ligne « Devise » du menu du compte (`components/ui/CurrencySelect.vue`, dans `AccountSettings.vue`) choisit la devise des pages **Charts** et **Plan**. Sous 640 px, le menu du compte s'ouvre depuis « Compte », dans la barre du bas.

| Où | Quoi |
|---|---|
| Liste | `GET /api/fx/currencies/` : l'euro, puis les devises cotées par la BCE le dernier jour publié. Avant la première synchronisation (aucun taux en base), seulement l'euro |
| Choix | Euro par défaut. Gardé par le navigateur (préférence `currency` de `lib/preferences.js`) ; connecté, aussi sur le profil (`display_currency`) et retrouvé sur tous tes appareils. À la première connexion, le profil reprend le choix du navigateur (comme le mode clair / sombre) |
| Données | `useTable` demande chaque table avec `?currency=` : le serveur convertit les montants au taux du jour de chaque ligne. La page GoogleSheet (`useTable(…, { raw: true })`) reste en euros |
| Écriture | `formatAmount()` et `axisAmountFormatter()` de `lib/format.js` écrivent les montants dans la devise choisie (« 1 312 500 THB », « ฿1.3M »…). `euro()` reste pour les données fictives de la page de présentation |
| Textes | « en euros » devient « en THB » (`currencyLabel()`) ; sous chaque graphique et sous le titre de Snapshot, Strategy et Monte Carlo, une phrase dit de quelle devise les montants ont été convertis (`ConversionNote.vue`, `conversionNote()` de `lib/amounts.js`) |
| Plan | Les montants réglés (versement, départ) gardent leur devise : dans une autre devise, le site reprend ses valeurs proposées. |
| Changement | La page affichée est refaite (`App.vue`, comme au changement de langue) et ses tables relues |

Une même valeur en euros n'a pas la même évolution en bahts : les graphiques en THB montrent aussi l'effet du change (évolution par actif, volatilité, tendance).

```bash
# Taux manquants seulement
docker compose exec -T backend python manage.py update_fx_rates

# Taux, puis devises recalculées pour toutes les tables (site et comptes)
docker compose exec -T backend python manage.py update_fx_rates --recompute
```

`--force` interroge la BCE même si les taux semblent à jour. Pour garder les taux à jour sans synchroniser, un cron quotidien après 16 h suffit : `15 17 * * 1-5 cd ~/overfolio && docker compose exec -T backend python manage.py update_fx_rates --recompute >> ~/overfolio/fx.log 2>&1`.

> **Colonnes O à V de `history`** (`EUR`, `USD`, `CHF`, `THB`, `Gold Index`, `Bitcoin Index`, `Oil Index`, `Corn Index`) : ne les supprimer qu'**après** avoir déployé cette version, et après avoir vérifié que chaque relevé a bien `Assets Master Currency` ou `Liabilities Master Currency` (les plus anciens n'avaient que `EUR`). Les rapports Looker Studio qui lisent ces colonnes ne marcheront plus. Les indices (or, bitcoin, pétrole, maïs) ne servent pas au site.

## Interface

Le front est en Vue 3 (`<script setup>`), Tailwind 3, ECharts 6 (avec vue-echarts 8) et vue-i18n. Il ne lit que la base, par `/api/data/...` : l'API et le backend ne sont pas concernés par l'interface.

Bibliothèques chargées à la demande seulement : `world-atlas` et `topojson-client` (frontières des pays, page Strategy), `html2canvas` et `jspdf` (bouton PDF).

### Pages

**Adresses** : le nom anglais du menu, en minuscules avec des tirets, sous sa rubrique (`/charts/flow`, `/plan/your-plan`, `/plan/risk`). Elles ne se traduisent pas. Une page de graphique seul a un nom anglais aussi (`/charts/monthly-allocation`). `/newpage` (connexion) garde son adresse.

**Anciennes adresses** (`/graphiques/…`, `/portfolio-flow`, `/strategie`, `/modeles`, `/sheet`…) : toujours valables, redirigées vers la nouvelle, avec la requête (`?annee=2026`) et l'ancre.
- **Liste** : `frontend/src/router/legacyPaths.js`, seule source. On y ajoute une ligne à chaque changement d'adresse, et on n'en retire jamais (favoris, liens partagés). Une page ou un graphique retiré y mène vers ce qui le remplace (`/charts/monthly-change`, l'ancienne variation mensuelle de Flow → `/charts/performance`).
- **Navigateur** : le routeur (`router/index.ts`) applique ces redirections, y compris avec le serveur de développement.
- **nginx** : `nginx/default.conf`, seule configuration nginx du site, en a une copie, en redirections permanentes (301, en-tête `Location` relatif). On la réécrit avec `cd frontend && npm run redirects`. `tests/redirects.test.js` fait échouer le build si elle n'est plus à jour, ou si une ancienne adresse ne mène à aucune page.

| Adresse | Fichier | Contenu |
|---|---|---|
| `/` | `views/HeroSection.vue` et `components/landing/` | Présentation, ouverte sans connexion : promesse, bouton Commencer (Demo pour un visiteur, Connection pour un compte connecté) et courbe d'exemple, « Ton patrimoine, enfin lisible » (`BenefitsSection.vue` : la feuille reste la source, puis une phrase par page de Charts, Plan et Explore ; une page ajoutée, retirée ou renommée se met à jour là aussi), « Comment ça marche » (quatre étapes en texte : connexion, brancher sa feuille, Tout actualiser, explorer ; étape 3 : brancher sa feuille et charger ses données pour vérifier que tout est bien lu se fait **sans abonnement**, avec un lien « Ouvrir GoogleSheet Connection » ; étape 4 : lien vers **Demo**, où chaque type de graphique se voit avec des profils types, sans abonnement), questions fréquentes. Aucun appel à l'API |
| `/googlesheet/tutorial` | `views/SheetLayout.vue` et `views/SheetTutorialPage.vue`, `lib/sheetTutorial.js` | Rubrique Sheet (lien de l'en-tête, réglages du GoogleSheet) : menu à gauche (Connection, Monthly copy, Demo, Tutorial), et dessous « Couleurs des actifs » (`components/AssetColorSettings.vue`, voir « Couleurs des graphiques »). Tutorial : copier la feuille modèle (bouton « Copier le modèle », si `SHEET_TEMPLATE_URL` est réglé ; sinon, créer une feuille vierge), les sept onglets (à quoi chacun sert, pages qui le lisent, colonnes indispensables et en plus, exemple de lignes, explication de chaque colonne), règles d'écriture, la brancher (avec la capture de l'écran de Google, case de l'accès aux fichiers Drive entourée en rouge : `public/tutorial/google-drive-access.png`), quoi faire chaque mois. Ouverte aux membres ; aucun appel à l'API |
| `/googlesheet/monthly-copy` | `views/SheetMonthlyCopyPage.vue`, `backend/googlesheet/history_copy.py` | Monthly copy : le relevé du mois en un clic. Voir « Relevé du mois (GoogleSheet > Monthly copy) ». Ouverte aux membres |
| `/googlesheet` | `views/SheetLayout.vue` et `views/SourcePage.vue` | Connection, entrée par défaut de la rubrique : lien vers Tutorial sous le titre, **suivi des étapes sous le menu de gauche** (`ConnectionSteps.vue`, voir « Suivi des étapes de la connexion »), quatre cartes d'étape (`StepCard.vue`) : mode de connexion et feuille ou fichier (`SheetSettings.vue` : lien vers un Google Sheet, sélection dans le Drive ou fichier Excel importé de l'ordinateur), onglets à synchroniser (`SyncTabs.vue`), actualisation (bouton Tout actualiser, menu des onglets, tableau : en-tête fixe, recherche, 50 lignes par page). `/googlesheet?onglet=budget` ouvre un onglet précis |
| `/googlesheet/demo` | `views/SheetLayout.vue` et `views/SheetDemoPage.vue`, `lib/demo.js` | Demo : les feuilles de démo (`GET /api/demo/`), une carte par profil type (patrimoine net, répartition par type d'actif aux couleurs de Charts, histoire, onglets remplis, page de Charts à voir d'abord), filtres par situation (Je démarre, Famille, Actions en direct, Rente et retraite). un clic sur la carte (le nom du profil est un bouton étendu à toute la carte, au clavier aussi) montre sous les cartes les premières lignes de son onglet `portfolio` ; la carte choisie a un contour bleu épais, qui reste au survol. Le bouton « Explorer Charts », au-dessus des cartes, lance le mode démo avec ce profil choisi et ouvre sa page conseillée. Démo en cours : un encadré le dit, rappelle que Plan et Explore sont fermés et, quand la garde y mène (`?locked=…`), nomme la rubrique demandée. Ouverte aux membres. Voir « Feuilles de démo » |
| `/charts` | `views/GraphiquesLayout.vue` | Mise en page de la rubrique : en haut à gauche le bouton Brut / Net (`lib/amounts.js`), puis le menu en colonne (liste `MENU` de `lib/charts/index.js` : Snapshot, Flow, Performance, Strategy, Budget ; pages réunies en onglets : `PAGE_TABS`, `components/PageTabs.vue`), dessous « Financier ou usage » (voir « Patrimoine d'usage, sous le menu de Charts »), page choisie à droite. `/charts` ouvre Snapshot, le bilan du jour (ton patrimoine, sa variation et d'où elle vient) ; l'en-tête, le pied de page et la fin de la connexion y mènent aussi. Les huit pages et `/charts/<nom>` s'affichent dans cette mise en page ; sur mobile, le menu devient une rangée d'onglets. Menu, onglets et largeurs : `components/SectionLayout.vue`, commun à toutes les rubriques (voir « Rubriques à menu ») |
| `/charts/<nom>` | `views/GraphiquePage.vue` et `components/charts/ChartView.vue` | Un graphique : titre, date des données, explication, source des chiffres, vue tableau. `budget` ou l'un des graphiques de Flow, Envelopes ou Volatility (leur fil d'Ariane passe par leur page) |
| `/charts/flow` | `views/PortfolioFlowPage.vue`, `components/FlowSummary.vue`, `lib/flowSummary.js` et `components/charts/ChartGroup.vue` | L'historique mois par mois. En tête, les **chiffres clés de la période** choisie (toute la période, l'année ou les mois du curseur), en net comme Performance et avec les mêmes calculs (`readWealth`, `periodPoints`, `readFlows`, `computeReturns` de `lib/returns.js`) : patrimoine net au début (dernier relevé avant le premier mois de la période) et à la fin, avec l'écart ; versements nets (versements, retraits et impôts de `inout`) ; gain de tes placements, avec la performance versements mis à part (TWR). Sans `inout`, seul l'écart est donné, avec une phrase. Puis les graphiques de Flow, dont « Tes crédits » en brut comme en net, « Patrimoine et tendance » en premier, puis « Patrimoine par devise » (ordre de `FLOW_CHARTS`) ; ce second porte le choix de ses devises ; avec une seule (`singleCurrency` de `lib/charts/flowCurrency.js` : celle d'affichage), il répéterait « Patrimoine et tendance » : son cadre garde le choix des devises, et une phrase remplace le graphique (`replacedBy`, `ChartCard.vue`). Sous le titre de la page, la période. Choix d'année (`?annee=2026`), qui remplace les pages 2024, 2025 et 2026 de l'ancien rapport, et curseur des mois de début et de fin (`?de=2026-03&a=2026-09`, `components/ui/MonthRangeSlider.vue`), dans l'année choisie ou sur toute la période. Le curseur s'applique à tous les graphiques sauf « Patrimoine et tendance » (`allMonths` dans sa spécification), qui garde toute l'année ou toute la période. Changer d'année remet les mois à toute l'année. La variation du patrimoine d'un mois à l'autre n'est plus sur Flow : la performance par mois, versements mis à part, est sur Performance, où mène l'ancienne adresse `/charts/monthly-change` |
| `/charts/performance` | `views/PerformancePage.vue`, `lib/returns.js`, `lib/charts/returns.js` et `components/charts/ChartPanel.vue` | Ce que tes placements ont vraiment rapporté, versements de `inout` mis à part, sur la période choisie et pour tout ton patrimoine, ton patrimoine financier ou ton patrimoine d'usage : Investi, Gain, Rendement annuel (IRR), Performance (TWR) (quatre cases de front sur grand écran, comme les chiffres clés de Flow), du patrimoine de départ à celui d'arrivée, puis risque et régularité et six graphiques, dont ta performance face aux ETF de comparaison. Même choix de période que Flow (`?annee=2026&de=2026-03&a=2026-09`). Voir « Performance » |
| `/charts/envelopes` | `views/EnvelopesPage.vue` et `lib/charts/envelopes.js` | Les enveloppes de placement (celles qui contiennent des actions, des ETF ou des fonds) : anneau enveloppe → instrument, évolution, répartition par sous-type et par zone. En tête, chiffres clés (`components/KeyFigures.vue`, `envelopeFigures`) : total dans tes enveloppes et sa part du patrimoine, nombre d'enveloppes, la plus grosse (part et montant), écart du total sur 12 mois (versements compris). Montants bruts ou nets selon le bouton Brut / Net. En bas, **plus-values latentes** (`components/UnrealizedGains.vue`, `lib/unrealized.js`) si `portfolio` a une colonne `Invested` : le total, puis un tableau par enveloppe et un par ligne (investi, valeur, plus-value en montant et en %), sur la valeur des actifs (sans les dettes) ; sans la colonne, une phrase renvoie au Tutorial. Avant elles, **plafonds et dates clés** (`components/EnvelopeAccounts.vue`, `lib/envelopeAccounts.js`, onglet facultatif `envelopes`) : pour chaque enveloppe, date d'ouverture et ancienneté, versements face au plafond (barre et reste à verser), date clé (5 ans d'un PEA ou PEA-PME, 8 ans d'une assurance vie, atteinte ou à venir). Type lu dans le nom ou la colonne `Type` (PEA-PME avant PEA). Plafonds connus, en euros et convertis dans la devise d'affichage : PEA 150 000 €, PEA-PME 225 000 € (avec le PEA), Livret A 22 950 €, LDDS 12 000 €, LEP 10 000 € ; une colonne `Ceiling` passe avant ; assurance vie, PER, PEE, CTO sans plafond de versements. Sans l'onglet, une phrase renvoie au Tutorial |
| `/charts/taxes` | `views/TaxesPage.vue`, `components/taxes/`, `composables/useTaxes.js`, `lib/taxes/`, `lib/taxSettings.js` | Taxes, onglet de Performance après Annual review : impôt français estimé d'une année de revenus, au plus bas et au plus haut. Toujours en euros. Voir « Taxes » |
| `/charts/volatility` | `views/VolatilityPage.vue`, `lib/charts/volatility.js`, `lib/charts/trendGap.js` et `lib/charts/correlation.js` | Les périodes à afficher (1 mois, 3 mois et 1 an par défaut ; on en ajoute ou on en retire), puis les chiffres clés (`volatilityFigures`) : pour chaque période (4 au plus), la variation du prix de tes placements cotés pondérée par leur montant, avec le meilleur et le moins bon ; puis un graphique par période : une bulle par placement, montant détenu et variation du prix unitaire. Ensuite, l'écart de chaque placement financier à son cours moyen sur 200 séances (graphique seul : `/charts/trend-gap`). En bas : le tableau de corrélation entre tes placements (graphique seul : `/charts/correlation`). La frontière avec un actif diversifiant est dans Risk > Parametric |
| `/plan` | `views/PlanLayout.vue`, `lib/planMenu.js`, `views/PlanInputsPage.vue`, `components/plan/PlanSummary.vue`, `components/plan/MethodTabs.vue`, `composables/usePlan.js` | Rubrique Plan (lien de l'en-tête) : menu à gauche (Your plan, Projection, Risk, FIRE, Estate), saisie sur Your plan et synthèse sous le menu, question de la page, onglets des méthodes. L'adresse mène à Your plan. Voir « La rubrique Plan » |
| `/plan/your-plan` | `views/PlanInputsPage.vue`, `components/plan/PlanForm.vue`, `LifePlan.vue`, `PlanMarkers.vue`, `MarketBox.vue`, `ContributionSplit.vue`, `NeedTable.vue`, `PensionTable.vue`, `PlanTarget.vue`, `lib/lifePlan.js`, `lib/charts/lifeWealth.js`, `lib/charts/targetGrowth.js`, `lib/target.js`, `lib/modelTarget.js`, `components/AssetRing.vue` | Your plan : ton plan sur toute la vie, tout ce que la rubrique demande, puis ta cible et sa comparaison avec aujourd'hui. Voir « Ton plan » et « Ta cible » |
| `/explore/classic` | `views/ExploreLayout.vue`, `views/AllocationClassicPage.vue`, `lib/models.js`, `lib/charts/modelPie.js`, `components/models/` | Explore > Allocation (accès complet) : les portefeuilles modèles et comment les répliquer en France. Voir « Les portefeuilles modèles » |
| `/explore/legends` | `views/ExploreLayout.vue`, `views/AllocationLegendsPage.vue`, `lib/legends.js` | Explore > Allocation, onglet Legends (accès complet, bêta) : ce que de grands investisseurs détiennent, ce qui a changé dans le trimestre et ce que tu as en commun avec eux. Voir « Les investisseurs légendaires » |
| `/explore/compare` | `views/ExploreLayout.vue`, `views/AllocationComparePage.vue`, `components/models/ShareTwins.vue`, `components/AssetRing.vue`, `lib/models.js`, `lib/legends.js` | Explore > Allocation, onglet Compare (accès complet, bêta) : ton patrimoine face aux portefeuilles modèles et aux investisseurs légendaires. Voir « Ton patrimoine comparé » |
| `/plan/projection` | `views/ProjectionMonteCarloPage.vue`, `composables/useMonteCarlo.js`, `lib/simulation.js`, `lib/simulation.worker.js` et `lib/charts/simulationFan.js` | Monte Carlo : simulation du patrimoine financier net (5 000 trajectoires mensuelles), probabilité d'atteindre l'objectif. Voir « Projection et Risk » |
| `/plan/projection/scenarios` | `views/ProjectionScenariosPage.vue`, `lib/scenarios.js`, `lib/projection.js`, `lib/charts/scenarios.js`, `composables/useProjection.js` | Scenarios : trois projections sans hasard (pessimiste, centrale, optimiste) jusqu'à ton objectif, rendements fixes par classe d'actifs modifiables, et l'année où chacune atteint l'objectif. Voir « Projection et Risk » |
| `/plan/projection/bootstrap` | `views/ProjectionBootstrapPage.vue`, `lib/bootstrap.js`, `lib/projection.js`, `lib/charts/simulationFan.js` | Bootstrap : 5 000 trajectoires faites de vraies années (1928-2025) tirées par blocs, éventail, chance d'atteindre l'objectif, taille des blocs à régler et comparaison avec une loi normale. Voir « Projection et Risk » |
| `/plan/projection/regimes` | `views/ProjectionRegimesPage.vue`, `lib/regimes.js`, `lib/charts/regimes.js`, `lib/projection.js` | Regimes : deux régimes (expansion, crise) estimés sur 1928-2025 avec leurs rendements, volatilités et durées, trajectoires jusqu'à l'objectif et effet du temps passé en crise. Voir « Projection et Risk » |
| `/plan/projection/macro-factors` | `views/ProjectionMacroPage.vue`, `lib/macro.js`, `lib/macroData.js`, `lib/charts/macro.js`, `lib/projection.js` | Macro factors : inflation, croissance et taux à 10 ans simulés ensemble, sensibilité de chaque actif à ces variables, situations où ton portefeuille souffre le plus et trajectoires jusqu'à l'objectif (en monnaie courante et d'aujourd'hui). Voir « Projection et Risk » |
| `/plan/risk` | `views/RiskStressPage.vue`, `lib/stress.js`, `lib/charts/stress.js`, `composables/useTestedPortfolio.js` et `components/plan/PortfolioUnavailable.vue` | Stress testing : six grandes crises (1929, 1973-1974, 2000-2002, 2008, 2020, 2022) et un choc sur mesure appliqués à ta répartition d'aujourd'hui, ta cible ou un portefeuille modèle : perte en % et en montant, catégorie par catégorie. Voir « Projection et Risk » |
| `/plan/risk/backtesting` | `views/RiskBacktestPage.vue`, `lib/backtest.js`, `lib/backtestData.js` et `lib/charts/backtest.js` | Backtesting : ta répartition d'aujourd'hui, ta cible ou un portefeuille modèle rejoué année par année sur les rendements historiques américains (1928-2025), rééquilibré chaque année, et comparé au 100 % actions et au 60/40. Voir « Projection et Risk » |
| `/plan/risk/parametric` | `views/RiskParametricPage.vue`, `lib/parametric.js`, `lib/charts/parametric.js`, `components/models/DiversifierFrontier.vue` | Parametric : Value-at-Risk et CVaR à 95 et 99 %, sur un mois et un an, frontière efficiente de Markowitz et place de ton portefeuille, puis la frontière avec un actif diversifiant, rendements, volatilités et corrélations utilisés. Voir « Projection et Risk » |
| `/plan/fire` | `views/FirePage.vue` | FIRE : une explication de l'indépendance financière, du texte seul (rubrique `fireGuide`). Voir « FIRE et Estate » |
| `/plan/estate` | `views/EstatePage.vue` | Estate : page à venir, un paragraphe dit son but, puis l'année du décès estimé et le patrimoine prévu alors (rubrique `estateSoon`). Voir « FIRE et Estate » |
| `/macro` | `views/MacroLayout.vue` | Pages Macro de la rubrique **Explore** (lien de l'en-tête et du pied de page, `lib/explore.js`) : le menu de gauche a trois entrées au même niveau, Allocation (portefeuilles modèles et investisseurs légendaires), Macro et Resources. Les pages d'Allocation (Classic, Legends, Compare), de Macro (Overview, Rates, Inflation, Labor, Leading, Markets, Megatrends, Calendar) et de Resources sont en onglets en haut de la page (`components/PageTabs.vue`), comme celles de Performance ; l'entrée ouvre le premier. « Explore » ouvre Macro avec un accès complet, sinon Resources. L'adresse mène à Overview (`/macro/overview`) |
| `/macro/overview` | `views/MacroOverviewPage.vue`, `lib/macroBoard.js` (`cycleTrail`, `lastMove`, `phaseChange`), `lib/charts/macroBoard.js` (`cycleClockOption`) | Overview : horloge du cycle, chiffres clés et voyant de chaque zone, ce qui a changé récemment. Voir « La rubrique Macro » |
| `/macro/rates` | `views/MacroRatesPage.vue`, `lib/macroBoard.js`, `lib/charts/macroBoard.js`, `components/macro/` | Rates : taux directeurs, taux de marché à 3 mois et à 10 ans, pente de la courbe, zone par zone. Voir « La rubrique Macro » |
| `/macro/inflation` | `views/MacroInflationPage.vue`, `lib/macroBoard.js`, `lib/budgetSavings.js` (liquidités), `lib/fireSettings.js` | Inflation : inflation et inflation sous-jacente, taux directeurs réels, ce qu'elle coûte à tes liquidités, ton hypothèse de FIRE. Voir « La rubrique Macro » |
| `/macro/labor` | `views/MacroLaborPage.vue`, `lib/macroBoard.js` (`sahmPoints`), `lib/budgetSavings.js` | Labor : chômage, règle de Sahm, croissance du PIB, mois de dépenses que couvrent tes liquidités. Voir « La rubrique Macro » |
| `/macro/calendar` | `views/MacroCalendarPage.vue`, `lib/macroCalendar.js` | Calendar : prochaines décisions de taux de la BCE, de la Réserve fédérale et de la Banque de Thaïlande, toutes les dates mois par mois. Voir « La rubrique Macro » |
| `/macro/megatrends` | `views/MacroMegatrendsPage.vue`, `lib/macroExposure.js`, `lib/knownFunds.js` | Megatrends : démographie, poids dans l'économie mondiale, dette publique, tes actions face au PIB mondial. Voir « La rubrique Macro » |
| `/macro/leading` | `views/MacroLeadingPage.vue`, `lib/macroBoard.js` (`cyclePhase`, `recessionSignals`) | Leading : baromètre de récession, indicateur avancé de l'OCDE et phase du cycle, confiance des entreprises et des ménages. Voir « La rubrique Macro » |
| `/charts/snapshot` | `views/SnapshotPage.vue` et `lib/snapshot.js` | Le patrimoine d'aujourd'hui : triangle rendement, sécurité, liquidité, anneau des types d'actifs, variation de l'année, du mois et sur 24 h (en % et en montant ; dans le menu de gauche sur grand écran), d'où vient la variation du mois, toutes les positions en vue Tableau, le capital restant dû sur tes crédits (détail dans Flow), les plus-values latentes (colonne `Invested`). Voir « Snapshot » |
| `/charts/strategy` | `views/StrategyPage.vue`, `components/charts/StrategyCard.vue`, `components/charts/WorldMapCard.vue`, `lib/strategy.js`, `lib/charts/sunburst.js` et `lib/charts/worldMap.js` | Strategy (titre de la page : « Stratégie actions ») : une carte du monde des pays de tes actions (colonne `Area`), puis tes actions en anneaux à deux niveaux (secteur, moat, localisation, note S&P, business, place de cotation), avec un choix d'enveloppe. Sous ce choix, chiffres clés de l'enveloppe choisie (`figures` de `buildStrategy`) : total des actions, nombre de lignes, premier pays (et la part hors carte), premier secteur |
| `/abonnement` | `views/SubscriptionPage.vue`, `lib/subscription.js`, `lib/access.js` | Abonnement (voir « Abonnement Stripe »), aussi dans le menu du compte (« Mon abonnement »). Membre : Charts et Plan y mènent (garde du routeur, réponse 402) ; bouton vers la page de paiement Stripe, lien vers GoogleSheet. Abonné : état de l'abonnement et « Gérer mon abonnement » (portail Stripe). Accès complet : « Continuer » vers la page demandée |
| `/resources`, `/resources/<actif>` | `views/ResourcesLayout.vue` et `views/ResourcesPage.vue`, `lib/resources.js` | Pages Resources de la rubrique Explore : un onglet par actif (General, Stocks, ETFs & funds, Bonds, Cash & savings, Real estate, Bitcoin, Crypto, Commodities, Private equity, Alternatives, Derivatives, Taxes & envelopes). Chaque page : livres, vidéos, plateformes, logiciels et portefeuilles, sites et guides, avec filtres (format, niveau, langue). Voir « Ressources » Demande un compte connecté, même sans abonnement (`isMemberPath` de `lib/access.js`) |
| `/owner` | `views/OwnerPage.vue`, `lib/access.js` | Page Admin, propriétaire seulement (menu « Admin » du compte) : synthèse des comptes, des abonnements et de l'activité, liens vers Grafana et Prometheus, puis les comptes (recherche, tri, pages). Lecture seule. Voir « Page Admin » |
| `/visibility`, `/visibility/charts`, `/visibility/plan`, `/visibility/macro`, `/visibility/resources` | `views/VisibilityLayout.vue`, `views/OwnerChartsPage.vue`, `views/OwnerVisibilityPage.vue`, `lib/chartCatalog.js`, `lib/hiddenCharts.js` | Rubrique Visibility, propriétaire seulement (menu du compte, sous « Admin ») : menu Charts, Plan, Macro, Resources ; ce que le site affiche ou masque pour tous. Voir « Visibility » |
| `/legal`, `/privacy`, `/terms` | `views/LegalPage.vue`, `lib/legalPages.js` | Mentions légales, confidentialité, conditions d'utilisation et de vente. Ouvertes sans compte ; liens en bas de chaque page et sur la page de connexion. Voir « Pages légales » |
| autre adresse | `views/NotFoundPage.vue` | Page introuvable |
| `/newpage` | `views/NewPage.vue`, `lib/auth.js` | Connexion avec un compte Google (seule méthode). Connecté : e-mail du compte, Ouvrir Charts, Se déconnecter. Affiche le message traduit d'un échec (`?error=`), et un bouton grisé si Google n'est pas réglé sur le serveur. `?next=/page` : page où revenir après la connexion |

Les pages, hors accueil, sont chargées à la demande : ECharts n'est téléchargé que lorsqu'on ouvre un graphique.

### Fonctionnement du frontend

D'une table de la base à un graphique affiché :

```
Page (views/*.vue)
  │  usePageModel({ required, optional,     composables/usePageModel.js (un useTable par table)
  │                 build })                état : PageState.vue
  ▼
lib/api.js ──► GET /api/data/<onglet>/ ──► PostgreSQL
  │  { columns, rows }
  ▼
Spécification du graphique                  lib/charts/<nom>.js : build(table)
  │  { option ECharts, tableau, textes }    couleurs des séries prises dans lib/palette.js
  ▼
BaseChart.vue ──► thème ECharts du mode actif (lib/echartsThemes.js) : encres, filets, axes, infobulles ;
  │               en sombre, couleurs des séries passées à leur jumelle sombre (forMode de lib/palette.js) ;
  │               sous 560 px, mise en page « téléphone » (forWidth de lib/phoneLayout.js)
  │
  ▼
ECharts (canvas)          + vue Tableau (DataTableView.vue) avec les mêmes chiffres
```

Mode clair / sombre : une seule source, `lib/theme.js`, lue par tous les autres fichiers (dans un seul sens).

```
                            lib/theme.js
               (couleurs clair + sombre, clé du choix)
  ┌────────────────────┬──────────┴─────────┬─────────────────────┐
  ▼                    ▼                    ▼                     ▼
tailwind.config.js   vite.config.ts       lib/palette.js        composables/useTheme.js
classes + variables  injecte dans         couleurs des          état isDark, bascule,
CSS :root/html.dark  index.html           graphiques,           choix mémorisé
                                          chartInk(mode)
  │                    │                    │                     │               │
  ▼                    ▼                    ▼◄────────────────────┘               ▼
composants Vue       script d'avant-      echartsThemes.js,                     AccountSettings.vue
(bg-paper,           affichage : classe   BaseChart.vue                         (interrupteur du
 text-ink…)          « dark » sur <html>  (thème du mode)                       menu du compte)
```

**États d'une page ou d'un graphique.** Snapshot, Performance et Strategy, ainsi que chaque graphique (`ChartView.vue` pour la page d'un graphique, `ChartCard.vue` pour les cartes des pages groupées), passent par `usePageModel`. Celui-ci charge les tables obligatoires et facultatives, construit le modèle de la page, et en tire `status` :

- `loading` ;
- `error` : une table obligatoire n'a pas pu être lue (`missingTable` si elle n'est pas encore en base) ;
- `problem` : les données ne conviennent pas ; une `DataError` devient un message lisible, toute autre erreur est un bug, montré en console ;
- `empty` ;
- `ready`.

Une table facultative absente n'empêche pas la page de s'afficher. Avec `waitOptional`, la page attend sa réponse avant de se construire (Strategy attend `stock`, Performance attend `inout`).

`PageState.vue` affiche ces états, et la page ou le graphique dans son emplacement par défaut. Ce qui change d'un endroit à l'autre :

| Prop | Rôle |
|---|---|
| `kind` | `page` ou `chart` : textes et encadrés |
| `loadingText` | texte du chargement |
| `loadingHeight`, `emptyHeight` | hauteur des encadrés |
| `emptyLink` | lien vers la page GoogleSheet quand il n'y a rien à afficher (page d'un graphique) |
| `errorTitle` | un seul encadré pour toute erreur (Simulation : « Impossible de préparer la simulation ») |

La classe `dark` sur `<html>` décide de tout : les composants n'utilisent que des noms de couleur (`bg-paper`, `text-ink`) et ne savent pas dans quel mode ils sont.


**Mise en ligne et onglets ouverts** : chaque build vide `dist/` et donne de nouveaux noms aux fichiers (`/assets/…`, gardés un an en cache). `index.html` est servi avec `Cache-Control: no-cache` (`nginx/default.conf`) : le navigateur vérifie toujours qu'il a la dernière version. Un onglet resté ouvert pendant la mise en ligne demande encore les anciens fichiers en changeant de page : `lib/staleBuild.js` reconnaît l'erreur (`vite:preloadError`, ou une page du routeur qui ne se charge plus) et recharge la page demandée, au plus une fois toutes les 10 secondes.
### Les graphiques

Chaque graphique a sa propre page `/charts/<nom>` : Budget et ceux de Flow, Envelopes et Volatility (un par période choisie ; l'adresse d'une autre période, `volatility-6-months`, s'ouvre aussi). Chacun est un fichier de `frontend/src/lib/charts/`. Il cherche les colonnes sous leur nom canonique (`Envelope`, `Sub Asset`…), celui que leur donne le serveur ; les autres noms acceptés sont dans `googlesheet/schema.py` (voir « Colonnes reconnues »).

**Budget : ton épargne du mois** (`components/BudgetSavings.vue`, calculs dans `lib/budgetSavings.js`, posé au-dessus du graphique par `GraphiquePage.vue` grâce à l'emplacement `intro` de `ChartView.vue`). Trois cases :

| Case | Calcul |
|---|---|
| Taux d'épargne | Épargne / revenus du mois. **Revenus** : les flux qui partent d'un bloc sans flux entrant (Salary, Dividends…), comme le total du diagramme. **Épargne** : les flux vers un bloc dont le nom contient le mot `Savings`, `Saving` ou `Épargne` (sans majuscules ni accents ; « ออม » en thaï) ; un flux d'un bloc d'épargne vers un autre n'est pas compté deux fois. Sans bloc d'épargne, la case dit « – » et explique comment nommer la destination (règle rappelée dans Tutorial, onglet `budget`) |
| Dépenses du mois | Revenus − épargne |
| Épargne de précaution | Liquidités / dépenses du mois, en mois. **Liquidités** : les lignes de `portfolio` de la famille « liquidités » du triangle (`familyOf` de `lib/charts/triangle.js` : fiat, cash, livrets, fonds euros…), actifs bruts. Sans `portfolio`, « – » |

**Liste sous un graphique** (`ChartCard.vue`, `ChartView.vue`) : une spécification peut renvoyer `bars` (`{ title, items: [{ name, value, share }], color }`), affichée sous le graphique (vue Graphique) avec `ShareBars.vue`. « Tes crédits » de Flow s'en sert pour le capital restant dû de chaque prêt.

**Notes d'une page de plusieurs graphiques** (Flow, Envelopes, Volatility ; `components/charts/ChartGroup.vue`) : la nature des montants (« Montants nets… »), le mois recopié de `portfolio` (« Dernier point… »), la conversion des montants et la date de synchronisation de chaque table sont écrits **une seule fois**, au-dessus des cartes (`sharedNotes` de `lib/amounts.js`, `buildChart(…, { shared: true })`). Chaque carte ne garde que sa propre note (groupes écartés, « Tes crédits » en valeur positive…). Sur la page d'un graphique seul (`/charts/<nom>`) et sur Snapshot (un seul graphique), la carte garde tout.

| `<nom>` dans l'adresse | Table | Colonnes lues |
|---|---|---|
| `budget` | `budget` (et `portfolio` pour les liquidités) | `Source`, `Destination`, `Valeur`. Lignes supérieures à 0, doublons additionnés. Au-dessus du diagramme, le cadre « Ton épargne du mois » (voir ci-dessous) |
| `wealth-by-currency` | `history` | `Date` et une colonne de montants par devise : celles que le site calcule avec les taux BCE (voir « Devises et taux de change »), ou une colonne de la feuille dont le nom contient le code (par exemple `EUR` ou `Assets CHF`). Les colonnes de prix, de quantité et de dettes sont ignorées. Les devises affichées se cochent dans le cadre du graphique, sur Flow comme sur sa page (au moins une ; la devise d'affichage est toujours cochée), « Ajouter une devise » en propose d'autres ; le choix est gardé sur le profil (`chart_currencies`, voir `lib/currencies.js`). **Une échelle par devise** (`currencyScales`) : chaque devise a son axe, réglé pour que le premier mois de la période choisie (son premier montant positif) ait la même hauteur dans toutes les devises. **Axe des montants** (bascule « Depuis 0 / Depuis le minimum » sans libellé visible, juste à gauche de Graphique / Tableau, en haut à droite : dans sa carte de Flow et sur sa page ; `spec.toggle`, `lib/currencyAxis.js`) : « Depuis 0 » (par défaut) ou « Depuis le minimum », où chaque axe part juste sous le plus petit montant de la période rapporté au premier mois (la devise et le mois les plus bas), sur une borne ronde, avec au moins une demi-graduation sous la barre la plus basse ; les écarts entre devises prennent alors toute la hauteur. **Seul l'axe de la devise principale** (devise d'affichage de l'en-tête) est affiché, à gauche, et finit sur un nombre rond ; ceux des autres devises restent invisibles (les montants sont dans l'infobulle et le tableau). L'infobulle donne aussi la variation depuis ce premier mois. Brut ou net selon le bouton Brut / Net. En bas de Flow ; avec une seule devise et aucun actif, une phrase y remplace le graphique (sur sa page `/charts/wealth-by-currency`, il est toujours affiché) |
| `monthly-allocation` | `history` | `Date`, `Asset`, `Assets Master Currency`. Barres à 100 % par mois |
| `assets-over-time` | `history` | `Date`, `Asset`, `Sub Asset` (facultative), `Assets Master Currency`. **Un seul graphique, une courbe par type ou sous-type choisi**, sur une même échelle (`assetsLinesOption` de `lib/charts/flowAssets.js`). Au départ, tous les types ; les pastilles au-dessus (`AssetLinePicker.vue`), qui servent de légende, retirent une courbe, la liste « Ajouter un actif » en ajoute une, « Tous les types » revient au départ (`lib/assetLines.js`, choix gardé par le navigateur). Un sous-type est en tirets, dans une nuance de la couleur de son type. En net, un prêt est retiré du plus gros sous-type de son type. L'infobulle donne chaque montant, sa part du total et le total de tous les actifs, même ceux qui ne sont pas affichés. Les petits graphiques à échelle propre (`assetsPanelsOption`) servent encore à « Tes crédits » |
| `debts-by-asset` | `history` | `Date`, `Instrument` (sinon `Asset`), `Liabilities Master Currency` (ou `EUR` négatif). **Tes crédits**, en brut comme en net (`lib/charts/flowDebts.js`) : le capital restant dû de chaque prêt en positif, un petit graphique par prêt, chacun à son échelle (`assetsPanelsOption`). Sous les graphiques, la liste du capital restant dû de chaque prêt au dernier mois et sa part du total (`bars`, `lastBalances`), datée de tes positions quand le dernier mois vient de `portfolio`. Remplace la liste « Tes dettes » de Snapshot. L'adresse garde son nom. Dessous, **Détail de tes crédits** (`components/CreditDetails.vue`, `lib/credits.js`, table `portfolio`, emplacement `after-debts-by-asset` de `ChartGroup.vue`) : pour chaque prêt, capital restant dû, et avec les colonnes facultatives `Rate`, `Payment`, `End Date` de sa ligne : taux, mensualité, date de fin (et mois restants), intérêts qu'il reste à payer. Le site calcule ce qui manque pour un prêt amortissable à mensualité constante (mensualité d'après le taux et la fin, fin d'après le taux et la mensualité, intérêts mois par mois) et le marque « ≈ » ; assurance et frais ne sont pas comptés. Sans ces colonnes, une phrase renvoie au Tutorial. Une mensualité qui **contredit la date de fin** (plus de 6 mois et plus de 10 % d'écart avec la fin qu'elle donne, pour laisser passer une assurance comprise ou un taux arrondi), ou qui ne rembourse jamais le prêt, est signalée sous le tableau (`conflict` de `creditDetails`) |
| `inflows-outflows` | `inout` | `date`, `in`, `out`, `tax` (facultative). Barres par mois, **échelle en racine carrée** (hauteur √montant : deux fois plus haut = quatre fois plus ; `signedRoot` de `lib/charts/inout.js`) : entrées vers le haut, sorties et impôts vers le bas. L'axe va exactement de la plus grosse sortie (ou impôt) du mois à la plus grosse entrée du mois ; graduations sur des montants ronds (1, 2, 5 × 10ⁿ), sans celles trop serrées (`rootTicks`). Sorties et impôts saisis en négatif comptés en valeur absolue ; l'infobulle et la vue Tableau donnent les vrais montants. Si `inout` a une colonne `Wealth` (« Patrimoine »), un choix **Tout / Financier / Usage** au-dessus du graphique (`toggle`, `lib/inoutScope.js`, préférence `inoutScope` du navigateur, absente = tout) ne montre que les lignes d'un patrimoine ; les mois affichés restent les mêmes |
| `wealth-trend` | `history` | `Date` et la colonne en euros (`EUR`, sinon `Assets Master Currency`). Barres par relevé, droite de tendance, une ligne d'objectifs qui réunit ceux de `history` (lignes sans `Asset` ni `Instrument`) et l'objectif de ton plan (un triangle ; `lib/planGoal.js` : ton patrimoine prévu au début de la phase Consommation, en monnaie de cette date). **Axe du temps** : de la première date de `history` à la plus tardive entre sa dernière date et la date du plan ; la tendance est prolongée en pointillés jusqu'à la fin. Une année choisie sur Flow reste dans cette année. En resserrant le curseur, les droites restent visibles et l'axe des montants s'arrête au plus haut montant de la période affichée |
| `envelope-instruments` | `portfolio` | `Envelope` (ou `Account`), `Instrument`, `Assets Master Currency`, `Asset` |
| `envelope-history` | `history` | `Date`, `Envelope`, `Asset`, `Assets Master Currency` |
| `envelope-asset-types`, `envelope-areas` | `portfolio` | `Envelope`, `Sub Asset` (ou `Area`), `Assets Master Currency`. **Zones** (`envelope-areas`) : comme Strategy, un ETF dont l'indice est connu (colonne `Index`, sinon son `Instrument`, son `Name` ou son `Ticker` : `areaOf`, `fundMatcher` de `lib/funds.js`) est réparti entre les pays de l'indice (composition de `GET /api/funds/`, lue une fois pour toutes les pages : `lib/knownFunds.js`, relue par « Mettre à jour les ETF » de Strategy) ; sinon sa colonne `Area`. Les pays prennent leur nom dans la langue du site (`areaLabel`), et `usa` se regroupe avec `United States`. La table `stock` n'est pas lue ici |
| `sub-asset-performance` | `history` et positions actuelles (`portfolio`) | `Date`, `Sub Asset`, `Instrument`, `Quantity`, `Assets Master Currency` (et `Account`, `Broker`). Sur la page Snapshot, voir « Snapshot : variation par sous-type » |
| `volatility-<n>-months` (`volatility-1-year` pour 12 mois) : un par période choisie, `volatility-1-month`, `volatility-3-months` et `volatility-1-year` par défaut | `history` et positions actuelles (`portfolio`) | `Date`, `Instrument`, `Quantity`, `Assets Master Currency` (et `Asset`, `Envelope`, `Broker`). Prix unitaire = montant ÷ quantité. Prix actuels (date des positions) comparés à ceux du même jour 1 mois, 3 mois ou 1 an plus tôt : du 23 octobre au 23 novembre, du 23 août au 23 novembre, du 23 novembre 2025 au 23 novembre 2026 (voir « Volatility : prix actuels et prix estimés ») ; liquidités, immobilier, biens qui se déprécient et objets écartés. Chaque bulle porte son nom (avec l'enveloppe quand le même instrument est dans plusieurs enveloppes) ; les noms de bulles presque superposées sont écartés. Une ligne pas encore détenue à la date de référence est nommée dans la note |
| `trend-gap` | `history` et positions actuelles (`portfolio`), cours de Yahoo Finance (`price_trends`) | `Date`, `Instrument`, `Assets Master Currency` (et `Asset`, `Sub Asset`, `Envelope`, `Broker`, `Ticker`). Une barre par instrument du patrimoine financier : dernier cours ÷ moyenne des 290 derniers jours − 1, du plus bas au plus haut (voir « Volatility : écart à la tendance ») ; au choix, écart à la droite de régression en σ |

Les graphiques de `wealth-by-currency` à `wealth-trend` forment la page `/charts/flow`. Ils prennent, pour chaque mois, le **dernier relevé** du mois (plusieurs relevés par mois ne s'additionnent pas). Un relevé peut s'étaler sur quelques jours (selon la place de cotation, une ligne datée du 4 décembre dans un relevé du 5) : une date au plus **7 jours** avant la fin d'un relevé en fait partie quand elle le complète, et si la même ligne (mêmes `Asset`, `Instrument`, `Account`, `Broker`…) revient à plusieurs de ces dates, seule la plus récente compte. Deux dates qui ont en commun au moins la moitié de leurs lignes sont deux relevés complets et restent séparées (`recordRows` dans `lib/charts/flowData.js`, partagé avec Performance, Snapshot et Annual review ; `monthlyRows` en garde le dernier de chaque mois). Le graphique `wealth-trend` regroupe ses barres de la même façon. Une date isolée, à plus de 6 mois des autres (un objectif en 2039, un vieux relevé), est écartée des graphiques mensuels, et la page le signale ; le graphique `wealth-trend` garde toutes les dates et affiche les objectifs à part.

#### Le mois prochain dans Flow et Envelopes

Les graphiques de `history` de la page Flow et « Évolution de chaque enveloppe » (page Envelopes), ainsi que leur page `/charts/<nom>`, montrent aussi le **mois prochain** : tes positions actuelles. Le serveur recopie chaque ligne de `portfolio` dans les colonnes de `history` (une colonne connue se retrouve sous n'importe lequel de ses noms : `Enveloppe` dans `history` reçoit `Envelope` de `portfolio` ; voir « Colonnes reconnues »), datée du **1er du mois qui suit la date des positions** (la plus récente de `portfolio`) : positions du 23 novembre → relevé du 1er décembre (`backend/wealth/projection.py`, `GET /api/data/history/?projection=1`). Rien n'est écrit en base ; la page GoogleSheet montre `history` telle quelle.

- Colonnes reprises par leur nom (sans tenir compte de la casse ni des accents) ; une colonne de `history` absente de `portfolio` reste vide. Une ligne de `portfolio` sans `Asset` ni `Instrument` n'est pas reprise (dans `history`, ce serait un objectif).
- Montants en euros, comme le reste de `history` : un `portfolio` dans une autre devise (case M1) est converti au taux du jour des positions. La **devise d'affichage** prend ce même taux (`rate_day`), pas celui du 1er du mois suivant : Performance retrouve en dollars le patrimoine de Snapshot. Les colonnes de devise (« Patrimoine par devise », colonnes `EUR`, `USD`… encore présentes dans la feuille) sont calculées comme pour les autres relevés.
- **Pas de doublon** : si `history` a déjà des relevés ce mois-là (lignes recopiées à la main pas encore effacées, ou vrai relevé), la feuille fait foi et rien n'est ajouté.
- Sous chaque graphique, une phrase le signale : « Dernier point : tes positions actuelles (onglet portfolio, au 23 novembre 2026). » Avec le filtre d'une année qui ne contient pas ce mois, elle disparaît.
- **Jamais une date pas encore arrivée** : ni cette phrase ni le sous-titre ne citent le 1er du mois suivant. Le sous-titre dit « Relevés jusqu'à tes positions du 23 novembre 2026. » quand le dernier point est ce mois recopié, « Relevés jusqu'au 1er novembre 2026. » sinon (`recordsUntil` de `lib/charts/flowData.js`).
- Pour l'ajouter à un autre graphique qui lit `history`, sa spécification déclare `projection: true`. Volatility déclare `projection: 'positions'` : elle reçoit les mêmes lignes, mais les compte à la date des positions (voir ci-dessous) et n'affiche pas cette phrase.

#### Volatility : écart à la tendance

Entre les graphiques des périodes et la corrélation : une barre horizontale par instrument, son dernier cours comparé à son cours moyen récent (`lib/charts/trendGap.js`, `trendGaps()` ; cours : `backend/wealth/trends.py`). Les bulles comparent le prix à celui d'un seul jour passé ; ici, à la moyenne de toute une période.

| Sujet | Règle |
|---|---|
| Moyenne | Clôtures des **290 derniers jours**, soit 200 séances de bourse (`WINDOW_DAYS`). **Même durée réelle pour tous** : une crypto, cotée tous les jours, est moyennée sur les mêmes neuf mois et demi qu'une action, pas sur ses 200 dernières clôtures |
| Droite de régression | Bouton « Moyenne 200 j / Régression 20 ans » (`lib/trendMode.js`). **20 ans** de clôtures (`LINE_YEARS`), ou depuis la cotation d'un titre plus récent. Moindres carrés du **logarithme** des clôtures en fonction du jour (`regression()` de `wealth/trends.py`) : une croissance régulière par an y est une droite, sans être faussée par les intérêts composés. Écart = ln(dernier cours ÷ droite au dernier jour) ÷ écart-type des logarithmes autour de la droite, en σ. Pointillés à 1, 2 et 3 σ de chaque côté ; axe jusqu'à 3 σ au moins. En tête : combien d'instruments sont à plus de 2 σ. Des repères, pas des probabilités. Droite pas encore lue sur 20 ans : la moyenne reste affichée et une phrase dit de synchroniser |
| Titre trop récent | Moins d'environ 9 mois de cours (`WINDOW_DAYS`) : pas de moyenne ni de droite (`average` vide dans `PriceTrend`). Le titre reste en bas du graphique, sans barre, avec « pas assez de cours ». Un placement sans cours du tout est nommé dans la note ; les liquidités n'y sont pas |
| Historique court | Sous 20, 15 et 10 ans de cours (`shortHistory()`), le site prévient : « moins de 15 ans » sous le nom, durée exacte dans l'infobulle et la vue Tableau, noms sous le graphique. Sous 10 ans, la barre est pâle et la note dit que la droite est peu fiable |
| Cours | Yahoo Finance, 20 ans de clôtures par symbole en une requête (seuls la moyenne et la droite sont gardées), dans la devise de cotation : sans l'effet du change (les bulles, elles, le comptent), corrigées des divisions de titres, sans les dividendes. Même symbole et même garde-fou de devise que « Variation du jour (Yahoo Finance) » |
| Pas de moyenne | Placement sans symbole reconnu ou plus coté depuis 14 jours : nommé sous le graphique (12 au plus), jamais compté à 0 % |
| Placements | Positions actuelles du **patrimoine financier** (sans le patrimoine d'usage choisi sur Snapshot). Un symbole = une barre, toutes enveloppes confondues ; deux titres de même nom portent leur ticker |
| Phrases | En tête : combien d'instruments sont au-dessus de leur moyenne et leur part du montant affiché. Dessous : la part du patrimoine financier couverte et la date des derniers cours |
| Couleurs | Bleu au-dessus, rouge en dessous, comme le reste de Charts ; la pastille à côté du nom est la couleur du type d'actif |
| Quand | Après chaque synchronisation de `portfolio`, en arrière-plan (`start_trends`) ; un symbole est relu au plus deux fois par jour, tous comptes confondus, et respecte la pause d'une heure après un 429 ou un 403. Gardé dans `benchmarks_pricetrend`. Avant la première synchronisation, le graphique dit de synchroniser la feuille |

#### Volatility : corrélation entre tes placements

En bas de la page Volatility, après les graphiques des périodes : une carte de chaleur, un placement par ligne et par colonne, la corrélation de leurs prix dans chaque case (`lib/charts/correlation.js`, `correlations()`). Bleu : ils bougent ensemble (1) ; gris : aucun lien (0) ; rouge : en sens contraire (−1). Vue Tableau : la même matrice.

- **Placement** : un `Ticker` (sinon `Instrument`), toutes enveloppes confondues (montants et quantités additionnés à chaque relevé). Prix unitaire = `Assets Master Currency` ÷ `Quantity`, change compris, sans tes achats ni tes ventes. Liquidités, immobilier et biens sans cours écartés (comme les bulles).
- **Variations** : une par mois, entre deux relevés du placement (le dernier de chaque mois) séparés de 45 jours au plus, rangée au mois du second. Positions actuelles comptées à leur date, comme les bulles.
- **Corrélation** : de Pearson, sur les mois où les deux placements ont une variation, à partir de 6 mois communs (`MIN_COMMON`) ; sinon « – », et la note nomme les placements trop récents. Au survol : la valeur et le nombre de mois communs.
- **Placements affichés** : ceux détenus au dernier relevé (ou aujourd'hui), du plus gros au plus petit, 20 au plus (`MAX_TICKERS`) ; la note nomme les autres.
- La carte est dans le même `ChartGroup` que les graphiques des périodes (une seule lecture de `history`), à la fin (`VOLATILITY_BOTTOM` de `lib/charts/index.js`). La frontière avec un actif diversifiant, autrefois dessous, est dans Risk > Parametric (voir « Un actif diversifiant (Risk > Parametric) »).

#### Volatility : les périodes

En haut de la page Volatility, une pastille par période affichée (`components/charts/WindowsPicker.vue`, `lib/volatilityWindows.js` sur `lib/windows.js`) :

- **Retirer** : un clic sur la pastille retire la période et son graphique (la dernière reste).
- **Ajouter** : un nombre de mois (1 à 240) et « Ajouter » : un graphique de plus, rangé de la plus courte à la plus longue période. 12, 24… mois s'affichent « 1 an », « 2 ans ». 12 périodes au plus.
- **Par défaut** : 1 mois, 3 mois et 1 an.
- **Gardées** par le navigateur (préférence `volatility`) ; connecté, aussi sur le profil (`volatility_months`) et retrouvées sur tous tes appareils. À la première connexion, le profil reprend le choix du navigateur.
- Ajouter ou retirer une période ne relit pas la table : le graphique est calculé dans le navigateur.

#### Volatility : prix actuels et prix estimés

Les graphiques de Volatility (`lib/charts/volatility.js`, `priceChanges()`) comparent le prix unitaire de chaque placement entre deux jours :

| Point | Prix |
|---|---|
| Ligne | Même `Instrument`, même enveloppe, même courtier et même `Ticker` aux deux dates (`lib/lineKeys.js`, la même clé que côté serveur) : deux ETF de même nom dans un PEA restent deux lignes, chacune avec son ticker à côté du nom. Un ancien relevé sans ticker, ou un prix gardé avant que la clé ne le compte, est relié s'il n'y a qu'une ligne possible ; deux tickers différents sont deux titres |
| Division de titres | 10 parts à 100 € qui deviennent 100 parts à 10 € : la quantité est multipliée par un nombre entier et le prix divisé par le même (à 20 % près, le mouvement du marché). Les prix d'avant sont ramenés aux parts d'aujourd'hui (`lib/splits.js`, aussi pour les corrélations, le détail du 24 h de Snapshot et les achats lus par Performance) : ni une chute, ni un achat. Un vrai achat laisse le prix où il est |
| Arrivée | Tes **positions actuelles** (lignes de `portfolio` reçues avec le mois prochain), à la **date des positions** : le 23 novembre, pas le 1er décembre. Si `history` a déjà un relevé du mois prochain (lignes encore recopiées dans la feuille), le dernier relevé de `history` |
| Départ | Le **même jour**, autant de mois plus tôt que la période (1, 3, 12…) (fin de mois ramenée au dernier jour : 31 mars → 28 février). `history` n'ayant qu'un relevé par mois, le prix de ce jour-là est **estimé entre les deux prix connus de la ligne qui l'encadrent** (relevés de `history`, et prix gardés à chaque synchronisation : voir « Prix gardés chaque jour »), au prorata des jours : le 23 octobre, entre le relevé du 6 octobre (poids 14/31) et celui du 6 novembre (poids 17/31). Chaque ligne a ses propres dates : une ligne datée du 3 septembre dans un relevé du 6 septembre est estimée entre ses dates à elle, sans gêner les autres. Un relevé tombé ce jour-là sert tel quel ; un dernier relevé de plus de 45 jours avant le point de départ compte comme « pas encore détenu » |

Sous chaque graphique, deux phrases le disent : « Prix du 23 novembre 2026 : tes positions actuelles (onglet portfolio). » et « Prix du 23 octobre 2026 estimé entre les prix connus du 1er octobre 2026 et du 1er novembre 2026 (relevés de history ou prix gardés à la synchronisation), au prorata des jours. » Un placement sans relevé avant le point de départ (acheté depuis) n'a pas de variation et est nommé dans la note. Si les lignes ne sont pas toutes estimées entre les mêmes relevés, la phrase cite les relevés les plus utilisés. Si `history` ne remonte pas assez loin, le graphique le dit.

Les anciens graphiques à part (évolution du patrimoine, répartition par type d'actif, par zone, par compte, plus grosses positions) ont été retirés : Snapshot et Strategy couvrent la répartition. Le fichier `lib/charts/evolution.js` reste, mais seulement comme courbe de l'aperçu de la page d'accueil.

Les totaux utilisent uniquement `Assets Master Currency` (et `Liabilities Master Currency`) : `Currency Price` est la devise de cotation et `Equity` mélange plusieurs devises, donc aucun des deux ne sert à additionner.

### Brut ou net

En haut du menu de Charts, le bouton **Brut / Net** choisit les montants des pages Flow, Snapshot et Envelopes. La rubrique Plan n'a pas ce bouton : tout y part de ton **patrimoine financier net** (voir « Ton plan »). Le choix est gardé par le navigateur (préférence `amounts` de `lib/preferences.js`). **Sans choix gardé, le site s'ouvre en Net** (`DEFAULT_AMOUNT_MODE`) : le patrimoine au sens courant, le même que Performance et Monte Carlo. Volatility (prix), Budget et « Entrées, sorties et impôts » (flux), Strategy (actions seulement) et Performance (toujours en net) ne changent pas. Tout est dans `frontend/src/lib/amounts.js`. Sur Performance, Strategy, Volatility et Budget, le bouton laisse la place à une phrase qui dit pourquoi la page ne le suit pas (« Toujours en net sur cette page », « Cette page ne compte que tes actions »…) : un bouton visible qui ne change rien ferait croire que les chiffres le suivent (`FIXED_AMOUNT_PAGES` de `lib/amounts.js`, `components/AmountModeToggle.vue`, prop `page` donnée par `GraphiquesLayout.vue`).

| Mode | Montants |
|---|---|
| Brut | Tes actifs (`Assets Master Currency`), sans les dettes. Le capital restant dû de tes crédits est sur Flow (« Tes crédits », `debts-by-asset`), en brut comme en net |
| Net | Actifs moins dettes. Chaque dette reste sur sa ligne, donc dans son type d'actif, son enveloppe… : le prêt de la maison est retiré de `real estate`. Les découpages additionnent chaque groupe, puis écartent un groupe négatif (ses dettes dépassent ses actifs), avec une note sous le graphique |

- Dans la feuille, une ligne est soit un actif, soit une dette. Les colonnes de devise (`EUR`, `USD`, `CHF`, `THB`…, de la feuille ou calculées par le site) portent les deux : positives pour un actif, négatives pour une dette. Elles suivent le mode, comme `Assets Master Currency`.
- Les anciens relevés n'ont ni `Assets Master Currency` ni `Liabilities Master Currency`, seulement les colonnes de devise : la colonne `EUR` décide, selon son signe. Une ligne sans `Asset`, `Instrument` ni `Envelope` (un objectif) n'est ni un actif ni une dette.
- Un montant **négatif** dans `Assets Master Currency` (découvert, compte sur marge) est une dette : il baisse le net, au lieu d'être compté pour zéro (`rowParts` ; même règle pour le total du jour, `portfolio_totals`, et le départ de ton plan). Une dette écrite en **positif** n'est pas comptée, et une alerte de Snapshot la nomme (`positiveDebts`).
- Une spécification de graphique suit le bouton en déclarant `amounts: true` (`amounts: 'debt'` pour les dettes seules) : `buildChart()` lui passe une copie de la table avec les montants du mode, et ajoute à sa note la nature des montants.

Si une colonne manque, la page du graphique le dit en clair et renvoie vers la page GoogleSheet. Si la table n'a jamais été synchronisée, elle propose d'ouvrir l'onglet correspondant pour cliquer sur Tout actualiser.

### Snapshot

La page `/charts/snapshot` lit la table `portfolio` (et `history`, avec les positions actuelles et les prix gardés chaque jour, pour le point de départ de trois chiffres et les alertes du mois, `inout` pour les versements du pont du mois, pour les alertes du mois). Tous les calculs sont dans `frontend/src/lib/snapshot.js`. Les montants sont toujours en euros : si `portfolio` est dans une autre devise (case M1), le serveur les a convertis et la page l'indique sous le titre (voir « Devises et taux de change »).

| Élément | Calcul |
|---|---|
| Anneau, montants par type | Selon le bouton Brut / Net (voir « Brut ou net »). En net, un type négatif est écarté et signalé. **Infobulle** d'une part (`typeDetails` de `lib/snapshot.js`) : montant et part du total, puis chaque sous-type (`Sub Asset`) avec son sous-total, et dessous ses positions (instrument et enveloppe, lignes identiques additionnées), du plus gros au plus petit ; en net, les dettes du type y figurent en négatif. Toutes les positions, sans limite, en lignes resserrées ; plus haut que la fenêtre, le détail passe sur plusieurs colonnes (4 au plus). L'infobulle est attachée à la page (`appendTo`), pas au cadre de l'anneau, et placée par `viewportPosition` (`lib/charts/assetDonut.js`) : à droite du pointeur (à gauche s'il n'y a pas la place), sans dépasser le haut, le bas ni les côtés de la fenêtre. La part « Autres » détaille les types qu'elle regroupe |
| Tes crédits | En bas du bloc « Ton patrimoine », en brut comme en net : le capital restant dû sur tes crédits (`liabilities`), et un lien vers « Tes crédits » de Flow (`/charts/flow#carte-debts-by-asset`), qui détaille chaque prêt |
| Plus-values latentes | Sous « Tes crédits », si `portfolio` a une colonne `Invested` (montant investi, voir « Colonnes reconnues ») : une ligne donne le total des plus-values latentes (en montant et en %) et le montant investi, sur la valeur des actifs (sans les dettes), avec un lien vers le détail par enveloppe et par ligne dans Envelopes (`lib/unrealized.js`). Dans une devise d'affichage autre que celle de la feuille, Envelopes dit que le montant investi est converti au taux des positions : le change depuis l'achat n'est pas compté |
| Ordre de la page | le triangle, « Ton patrimoine », « Variation du patrimoine », « Variation par sous-type » (les alertes du mois et « D'où vient la variation du mois » sont sur Month review). Le détail de chaque type est dans l'infobulle de l'anneau et dans sa vue Tableau ; le découpage par enveloppe est sur Envelopes, par zone sur Strategy |
| Patrimoine financier et patrimoine d'usage | Au cœur du bloc « Ton patrimoine », en deux temps, brut ou net selon le bouton (`lib/usageRings.js`, d'après `lib/usageWealth.js`). **En tête du bloc** (`components/UsageSummary.vue`, dans les deux vues) : le **patrimoine financier** (placements et liquidités) et le **patrimoine d'usage** (résidence, voiture… : des biens qu'on utilise plutôt que des placements, avec leurs prêts), leur montant, leur part du total et une barre ; les sous-types d'usage ; un lien « Choisir ce qui en fait partie » vers l'ancre `#patrimoine-usage`, le choix sous le menu de Charts (voir « Patrimoine d'usage, sous le menu de Charts »), qu'il ouvre. **Sous l'anneau**, en vue Graphique (`components/UsageSplit.vue`) : une explication (seul le financier compte pour les alertes et Allocation ; Annual review suit les deux), puis **un anneau pour chacun**, par type d'actif ou par sous-type selon le choix de l'anneau du bloc (Type (Asset) / Sous-type (Sub Asset) ; `assetRing` ou `assetSubRing` de `lib/snapshot.js`, la dette d'un bien le suivant par le compte commun), aux couleurs de l'anneau du bloc (`AssetRing.vue`, liste dessous). En net, un usage négatif (prêt plus gros que le bien) n'a pas de part ni d'anneau. Le patrimoine d'usage reste dans l'anneau du bloc et les variations, mais il est laissé **hors de Plan > Your plan** (`withoutUsage`) : on ne rééquilibre pas sa résidence ; une phrase l'y rappelle. Sans colonne `Sub Asset`, rien de tout cela |
| Bloc « Ton patrimoine » | Un seul titre en Brut comme en Net : la phrase sous le titre dit si les montants sont bruts ou nets. L'anneau (420 px de haut, toute la place qui reste) et, à sa droite, les montants par type dans une colonne de 320 px au plus, pour que chaque libellé reste près de son montant. C'est le composant `components/AssetRing.vue`, le même qui montre ta répartition dans Explore > Allocation et Plan > Your plan (`assetRing` de `lib/snapshot.js` : mêmes parts, couleurs, total au centre et infobulle) |
| Bloc « Variation du patrimoine » | Sur grand écran, dans le menu de gauche (panneau « Chiffres »), sans cadre dans la page. Sur petit écran et dans le PDF, juste dessous, dans son propre cadre : trois cases (Cette année, Ce mois-ci, Depuis hier ; trois de front dès la tablette), sous une phrase qui dit si le patrimoine comparé est brut ou net. Chaque case donne la variation en pourcentage, l'écart en montant dans la devise d'affichage (signé, masqué par Privacy) et la date de départ |
| Cette année, Ce mois-ci | Variation du patrimoine (brut ou net, selon le bouton) entre le relevé de `history` qui clôt l'année (ou le mois) d'avant **la date des positions** (daté du 1er au 15, il clôt le mois précédent, comme sur Performance : `monthClosings` de `lib/dates.js` ; à défaut, le dernier d'avant ; les objectifs, lignes sans `Asset` ni `Instrument`, ne sont pas des relevés) et le patrimoine d'aujourd'hui, tiré de `portfolio` (brut : somme des `Assets Master Currency` positifs ; net : plus les `Liabilities Master Currency`). Sans relevé d'avant, le premier relevé de la période sert de départ ; les relevés datés du jour des positions ou après (mois prochain recopié) sont ignorés. Un relevé étalé sur plusieurs jours compte en entier (`recordRows`, voir Flow). Elle inclut tes versements et retraits : ce n'est pas un rendement. Sans assez de relevés, elle affiche « – » |
| Depuis hier | Variation du patrimoine (brut ou net, selon le bouton) entre le total de `portfolio` gardé par le serveur le jour précédent (le plus récent avant le jour de la dernière synchronisation : `previous_day`, voir « Base de données ») et le patrimoine d'aujourd'hui. `history` n'ayant qu'un relevé par mois, le site garde lui-même un total par jour à chaque synchronisation (bouton Tout actualiser ou commande `sync_sheets` en cron) : le premier jour, elle affiche « – ». Si la veille n'a pas été synchronisée, elle part du dernier jour gardé, dont la date est écrite dessous. **Détail** sous la case (`dayBreakdown` de `lib/snapshot.js`) : « Prix des placements cotés », la somme sur les lignes cotées (hors `NOT_QUOTED` : liquidités, immobilier, biens qui se déprécient, objets) qui avaient un prix ce jour-là de quantité d'aujourd'hui × (prix d'aujourd'hui − prix gardé ce jour-là, `previous_day.prices`), change compris : la même mesure que « Variation par sous-type », à quantités constantes ; « Liquidités, immobilier, achats et ventes », le reste de la variation (dettes, versements, retraits, placements nouveaux compris). Pas de détail sans prix gardés ce jour-là. La case s'appelle « Depuis hier » quand ce jour gardé est la veille de la date des positions, « Depuis ta dernière mise à jour » sinon (`sinceYesterday` de `lib/snapshot.js`) |
| Variation par sous-type | Sous « Variation du patrimoine » : voir « Snapshot : variation par sous-type » |
| Anneau par type ou par sous-type | En vue Graphique, à gauche du bouton Graphique / Tableau : **Type (Asset)** ou **Sous-type (Sub Asset)** (seulement si `portfolio` a la colonne `Sub Asset`). Par sous-type (`subAssetRing` de `lib/snapshot.js`) : une part par sous-type, dans la famille de son type, en brut comme en net. Le plus gros sous-type d'un type garde la couleur du type, les suivants en prennent des nuances, plus foncée puis plus claire en alternance (`familyShade` de `lib/palette.js`, plus foncée d'abord : les teintes claires peuvent être celles d'un autre type ; la jumelle sombre de chaque nuance est retenue pour le mode sombre) ; l'anneau garde les familles ensemble, dans l'ordre des types, et la liste va du plus gros au plus petit, le **type en petit sous chaque sous-type**. Un sous-type vide prend le nom de son type ; deux sous-types de même nom dans deux types s'écrivent « nom (type) ». **La dette d'un bien le suit par le compte commun** : dans une même enveloppe (colonne `Envelope`, `Account` dans la feuille) et un même type d'actif, un sous-type dont le net est négatif (« euro » qui range les prêts de la maison, et sa plus-value) est compté avec le plus gros sous-type positif de ce compte (property, vehicule…), toutes ses lignes de ce compte comprises, en brut comme en net : property est donc en net quand le bouton est sur Net, et le partage est le même dans les deux modes. En net, un prêt resté à part (sans compte commun avec un bien) est retiré de son sous-type s'il a des actifs, sinon du plus gros sous-type du même type dans la même enveloppe, sinon du plus gros du type : le total au centre reste celui de l'anneau par type ; un type négatif en net n'y est pas, comme dans l'anneau par type. Infobulle : les positions du sous-type, prêts compris en net. Le même choix vaut pour les deux anneaux du patrimoine financier et du patrimoine d'usage, plus bas dans le bloc (`assetSubRing`). La vue Tableau reste par type (elle donne déjà le sous-type de chaque position) ; le choix est gardé par le navigateur (préférence `snapshotRing`) |
| Vue Tableau de « Ton patrimoine » | Bouton Graphique / Tableau en haut à droite du bloc (`detailTable` de `lib/snapshot.js`, `components/charts/DataTableView.vue`). Type par type, du plus gros au plus petit comme la liste à côté de l'anneau : une ligne « Total du type » (montant et part du total, ceux de la liste), puis chaque position par sous-type (instrument et enveloppe, lignes identiques additionnées), avec son montant et sa part du total : les chiffres de l'infobulle de l'anneau. En net, un prêt est une position négative de son type (son total est net) : une position d'actif peut alors dépasser 100 %. Remplace l'ancien « Détail par type d'actif » : son découpage par enveloppe est sur Envelopes, par zone sur Strategy ; le découpage par courtier (`Broker`) n'est plus affiché |

Seules `Asset` et `Assets Master Currency` sont obligatoires ; `Sub Asset`, `Instrument` et `Envelope` détaillent l'infobulle de l'anneau et sa vue Tableau. Pour accepter un autre nom de colonne, l'ajouter aux noms acceptés de la colonne dans `googlesheet/schema.py`.

**Patrimoine d'usage, sous le menu de Charts** (`components/UsageMenuSettings.vue`, emplacement `below-menu` de `GraphiquesLayout.vue`, ancre `#patrimoine-usage`). Sur toutes les pages de Charts, sous le menu : « Financier ou usage », d'après `portfolio` (`lib/usageTable.js`). En tête, une barre et le montant de chaque côté (pas de barre quand un montant net est négatif). Pour chaque **type d'actif** (colonne `Asset`), son montant et **deux boutons** (`components/ui/SideSwitch.vue`) : une courbe pour le **financier** (bleu), une maison pour l'**usage** (jaune) ; puis **en retrait ses sous-types** (`Sub Asset`), chacun avec son montant et ses deux boutons. Les boutons d'un type d'actif valent pour tous ses sous-types ; aucun n'est allumé quand ils sont partagés. Cliquer sur le nom d'un sous-type déplie ce qu'il contient (nombre de lignes et premiers instruments) et sa remarque ; un petit « i » dit qu'il y en a une. **Chaque sous-type garde sa ligne** : un sous-type qui suit un bien d'usage sans avoir été choisi (son prêt, son apport, sa plus-value rangés dans le même compte, règles 2 et 3 ci-dessous) est en usage et le dit dans sa remarque (« Suit Residence : même compte (Maison). Le mettre en financier l'en détache. ») ; quand une partie seulement de ses lignes le suit, aucun de ses boutons n'est allumé (« En partie : … »). Le mettre en financier l'en détache : le choix explicite passe avant le rattachement. Un triangle orange, à la place du « i », signale un choix inhabituel : des liquidités ou un placement (`fiat`, actions, crypto, matières premières, obligations…) en usage, ou une résidence, un véhicule (liste par défaut, `depreciating`) en financier. En bas : le montant total. Montants bruts ou nets selon le bouton Brut / Net du menu ; nets sur les pages qu'il ne change pas (Performance, Strategy…). Le panneau se replie : ouvert sur grand écran sauf si tu l'as replié (préférence `usageMenu`), replié sur téléphone ; un lien vers `#patrimoine-usage` (Snapshot, Performance, Annual review, Plan > Your plan) l'ouvre. Ouvert, la colonne du menu est souvent plus haute que l'écran : elle défile alors avec la page. Le choix est gardé sur le profil (`usage_subtypes`, par paire « type d'actif › sous-type » ; « !type d'actif › sous-type » pour un sous-type détaché de son bien), sinon la liste par défaut (Residence, Main residence, Résidence principale, Vehicle, Véhicule, Car, Voiture), et vaut pour Snapshot, Performance, Annual review, les alertes du mois et Plan > Your plan.

**Quelles lignes sont du patrimoine d'usage** (`usageTest` de `lib/usageWealth.js`, pour Snapshot, Performance, Plan > Your plan, Annual review et Month review). Une ligne en est si :

1. son sous-type (`Sub Asset`) est coché parmi les sous-types d'usage, seul (« Residence » : sous tout type d'actif, la liste par défaut) ou dans sa paire « type d'actif › sous-type » (`usagePair` : « real estate › euro » ne touche pas « fiat › euro »). Le choix sous le menu de Charts n'écrit que des paires (`setUsagePairs`) : au premier choix, un sous-type seul présent dans `portfolio` est remplacé par ses paires ; un sous-type seul absent de la feuille reste ;
2. elle a le même type d'actif (`Asset`), dans la même enveloppe (`Envelope`, ou `Account` dans la feuille), qu'un bien d'usage : le prêt, l'apport ou la plus-value de la maison, le crédit de la voiture, même rangés sous un autre sous-type (`euro`…). Le type d'actif évite d'emporter toute une enveloppe : les liquidités d'un PEA ne rendent pas ses ETF d'usage. Une enveloppe vide ne relie rien ;
3. la même ligne (même instrument, même enveloppe) est un bien d'usage ailleurs : Annual review lit tout `history` (`wealthAt`), si bien qu'un ancien relevé, d'avant la colonne `Sub Asset`, est reconnu d'après les relevés suivants et les positions actuelles. Le patrimoine financier du départ et celui de l'arrivée se comparent alors sur la même base.
4. par défaut, elle est de type real estate (ou immobilier) et son `Ticker` est une devise (« € », « $ », « EUR », « USD »… : `isCurrencyTicker`) ou vide : un bien sans cotation, ta résidence. Une SCPI ou une foncière, qui ont un vrai ticker, restent financières. Sans colonne `Ticker`, pas de règle 4. Sous le menu de Charts, un sous-type d'usage par cette règle le dit (« D'usage par son ticker… »).
5. par défaut, elle est de type `depreciating` : des biens qui perdent de la valeur (véhicules…), d'usage par nature. Sous le menu de Charts, il le dit (« D'usage par son type d'actif… »).

Les règles 2 à 5 ne s'appliquent pas à un sous-type décoché (choisi en financier) alors qu'il resterait d'usage par l'une d'elles (`choosePairs`) : il est gardé dans la liste avec la marque « ! » (« !fiat › dollar », « !real estate › property ») et n'est plus d'usage. Un seul clic suffit, même quand le bien qu'il suit était lui aussi choisi. Le remettre en usage retire la marque ; choisir en financier tout le type d'actif du bien et de ce qui le suit n'en écrit pas (plus rien n'est d'usage à suivre), sauf pour un sous-type d'usage par son ticker ou son type (depreciating).

**Date des positions dans l'en-tête.** Sur toutes les pages, avec un accès complet, l'en-tête affiche à droite du titre Overfolio la date des positions de `portfolio` (`frontend/src/lib/portfolioDate.js`) : la date la plus récente de sa colonne `Date`, sinon le jour de sa dernière synchronisation. Elle est lue à l'ouverture du site et relue après « Tout actualiser » ; sans table `portfolio`, rien n'est affiché.

**Annual review : les alertes de l'année** (`components/YearAlerts.vue`, `lib/yearAlerts.js`), pour l'année choisie : `fix:` mois sans relevé ; `warn:` patrimoine net en baisse, performance négative, perte maximale de 10 % ou plus, plus de retraits que de versements, sous-type ou ligne détenu aujourd'hui qui finit l'année 20 % ou plus sous son plus haut de l'année (`bigDrops`) ; `info:` impôts payés.

#### Snapshot : variation par sous-type

Sous « Variation du patrimoine », le graphique `sub-asset-performance` (`lib/charts/subAssetPerformance.js`) montre de combien le prix de chaque sous-type de placement a bougé, une barre par période :

| Point | Règle |
|---|---|
| Groupes | Colonne `Sub Asset` (stock, bitcoin, gold…) ; les **ETF sont séparés par instrument** : ETF msci world (toutes enveloppes), ETF dbmfe. Liquidités, immobilier, biens qui se déprécient et objets écartés (comme Volatility). Rangés du plus gros montant au plus petit |
| Périodes | En **jours**, 30, 90 et 365 par défaut ; pastilles pour en retirer, champ « jours » pour en ajouter (`WindowsPicker.vue`, `lib/performanceWindows.js` : préférence `performance`, profil `performance_days` si connecté). 8 au plus |
| Prix | Même calcul que Volatility (`priceChanges()`) : prix actuels de `portfolio` à la date des positions ; prix de départ N jours plus tôt : celui gardé ce jour-là par le serveur (voir « Prix gardés chaque jour »), sinon estimé entre les deux prix connus de chaque placement qui encadrent ce jour, relevés de `history` ou prix gardés (voir « Volatility : prix actuels et prix estimés ») |
| Estimé | Si ces deux prix connus sont distants de plus de la moitié de la période (1 jour entre deux relevés à 16 jours d'écart, 30 jours entre deux relevés mensuels), la période porte « (estimé) » dans la légende, et la note dit en une phrase entre quels jours (« 30 jours (estimé) : départ entre les prix du 1er novembre et du 1er décembre. »). Le pourquoi (une moyenne sur l'intervalle, pas la vraie variation, qui devient exacte au fil des synchronisations) est dans l'explication du graphique, plus sous le graphique. Deux prix gardés à 3 jours au plus (un week-end sans synchronisation) comptent comme un départ connu. Sur « 1 jour », seules comptent les lignes sans variation Yahoo Finance (`estimate` de chaque ligne, `priceChanges()`) |
| 1 jour | **Variation du jour Yahoo Finance**, comme sur TradingView : dernier cours comparé à la clôture de la séance d'avant, dans la devise de cotation (sans l'effet du change), pour chaque ligne qui a un symbole ; prix de la veille = prix actuel ÷ (1 + variation) ; une ligne achetée depuis le dernier relevé de `history` est alors comptée aussi. Les lignes sans symbole gardent le prix gardé la veille, sinon l'estimation, et sont nommées dans la note ; si toutes les lignes ont la variation Yahoo, « 1 jour » n'est jamais « (estimé) ». Voir ci-dessous |
| Variation d'un groupe | À quantités constantes (celles d'aujourd'hui) : somme des montants actuels ÷ somme des montants au prix de départ − 1. Tes achats et tes ventes ne comptent pas. Un placement sans prix de départ (acheté depuis) n'est pas compté pour cette période et est nommé dans la note |
| Montants et total | Sous le nom de chaque groupe, une ligne par période : le gain ou la perte en montant (montants actuels − montants au prix de départ, à quantités constantes), signé, dans la couleur de sa barre, masqué par Privacy. Une dernière colonne **Total** additionne tous les groupes : sa variation est celle de l'ensemble des placements cotés, pondérée par les montants. Le total de chaque période est aussi écrit dans la légende, sous le nom de la période (« Total : +2,08 % · +3 465 € »). Infobulle et vue Tableau donnent aussi pourcentage et montant, période par période |
| Couleurs | Une nuance de bleu par période ; une baisse prend la nuance de rouge du même rang (`blues()`, `reds()` de `lib/palette.js`) |

Ce graphique ne dépend pas du bouton Brut / Net.

**Variation du jour (Yahoo Finance)** : `history` n'ayant qu'un relevé par mois, le prix de la veille estimé en ligne droite donnait sur « 1 jour » une moyenne (une baisse de 10 % en 15 jours affichait −0,7 %), pas la variation du jour. `wealth/day_changes.py` la lit donc chez Yahoo Finance (même source que les ETF de comparaison de Performance, `benchmarks/yahoo.py` : `parse_quote`, graphique « chart » des 5 derniers jours, cours bruts ; un samedi, c'est la variation du vendredi).

- **Symbole d'une ligne** : colonne facultative **`Yahoo`** (ou `Yahoo Ticker`, `Symbole Yahoo`) si elle est remplie, sinon le `Ticker` traduit du format GOOGLEFINANCE : `EPA:CW8` → `CW8.PA`, `NASDAQ:AAPL` → `AAPL`, `NYSE:BRK.B` → `BRK-B`, `LON:IWDA` → `IWDA.L`, `ETR:SAP` → `SAP.DE`, `CURRENCY:BTCEUR` → `BTC-EUR` (préfixes connus : `EXCHANGE_SUFFIXES`, dont les suffixes Yahoo écrits devant : `AS:`, `DE:`…) ; un Ticker sans préfixe (`CW8.PA`) est pris tel quel, sauf s'il contient une espace. Une ligne de type `crypto` écrite par son code suit la crypto (`BTC` → `BTC-USD`, ou dans la devise de la ligne) et non le titre du même symbole ; l'or et l'argent sans cotation (pièces, lingots : `Sub Asset` `gold`, `silver`…) suivent l'once (`GC=F`, `SI=F`) (`line_symbol`). `Currency Price` n'est comparée à la devise du cours que si c'est un code (`CAD`, pas `CA$`). Préfixe inconnu : pas de variation Yahoo.
- **Garde-fou** : si la ligne a une devise de cotation (`Currency Price`) et que Yahoo cote ce symbole dans une autre devise, ce n'est pas le même titre (`MC` seul est Moelis & Co à New York, pas LVMH à Paris) : la ligne garde le prix gardé ou l'estimation.
- **Quand** : à chaque synchronisation de `portfolio` (« Actualiser », « Tout actualiser », `sync_sheets`), après le total du jour (`wealth/signals.py`), **en arrière-plan** (`start_refresh` : un fil à part, la synchronisation n'attend pas Yahoo ; les nouveaux cours apparaissent au chargement suivant de la page). Gardé dans `benchmarks_dayquote`. Une erreur (réseau, symbole inconnu) ne fait pas échouer la synchronisation et laisse le cours précédent. Coupé par `BENCHMARKS_FETCH` (faux dans les tests) ; `DAY_QUOTES_IN_BACKGROUND=False` (réglage Django) fait la lecture pendant la synchronisation.
- **Ménager Yahoo** (adresse non officielle, une seule IP pour tout le site) :
  - **mis en commun** : un symbole est relu au plus une fois par quart d'heure, **tous comptes confondus** (cache Django en base, commun à tous les processus) : 1 000 comptes qui détiennent CW8.PA font un seul appel par quart d'heure. Le nombre d'appels dépend des symboles distincts du site, pas du nombre de comptes ;
  - **par lots** : 20 symboles par requête (adresse « spark » de Yahoo, `fetch_quotes`), un lot après l'autre : un portfolio de 50 symboles fait 3 requêtes ;
  - **pause** : une réponse 429 (trop de requêtes) ou 403 arrête **tous** les appels du site à Yahoo pendant une heure (`PAUSE_KEY`, `benchmarks/yahoo.py`), lots restants et ETF de comparaison de Performance compris : les derniers cours restent affichés plutôt que d'insister et de faire bloquer l'adresse du serveur.
- **Envoyé** avec `GET /api/data/history/?projection=1` (`day_changes`), lu dans la base, sans appel à Yahoo. La note sous le graphique donne l'heure du dernier cours. Feuilles de démo : sans symbole ni prix gardé, l'estimation reste. Les autres périodes (7 jours…) partent des prix gardés (voir « Prix gardés chaque jour »).

#### Snapshot : triangle rendement, sécurité, liquidité

Sur Snapshot, au-dessus de « Ton patrimoine », au choix sur le patrimoine financier (par défaut), d'usage ou total (sélecteur affiché avec du patrimoine d'usage, gardé par le navigateur, préférence `triangleScope`), un triangle (`components/TriangleCard.vue`, `lib/charts/triangle.js`, ECharts ; textes dans la rubrique `triangle`) place chaque famille de placements selon le compromis qu'elle fait entre **rendement** (sommet du haut), **sécurité** (en bas à gauche) et **liquidité** (en bas à droite). Aucun montant n'est affiché, ni sur le graphique ni dans les infobulles (seulement des parts).

- **Familles** (liste `FAMILIES`, une place fixe chacune, en parts de rendement, sécurité et liquidité qui font 1) : livrets et liquidités, obligations court terme, obligations long terme, or et métaux précieux, matières premières, gestion alternative, actions et ETF, actions en épargne retraite, immobilier en direct, SCPI et pierre-papier, objets de collection, private equity, cryptomonnaies. Ces places sont indicatives.
- **Rangement d'une ligne de `portfolio`** (`familyOf`) : d'après `Asset`, puis `Sub Asset` si `Asset` ne dit rien de connu ; `Sub Asset`, `Instrument` et `Account` affinent (obligations « court terme » ou « monétaire » → court terme, sinon long terme ; immobilier avec « SCPI », « OPCI » ou « REIT » → SCPI ; actions dans un compte PER, PEE ou PERCO → épargne retraite ; or ou argent → métaux précieux). Les biens qui perdent de la valeur (`depreciating`, véhicules) restent hors du triangle et sont nommés dessous, comme les types qu'aucune famille ne reconnaît.
- **Points** : plein, de la couleur du plus gros type d'actif de la famille (couleurs de l'anneau), et d'autant plus gros que la famille pèse ; un cercle en pointillés pour une famille que tu ne détiens pas.
- **Barycentre** (losange) : la moyenne des places des familles, pondérée par leurs montants. La phrase sous le graphique donne ses trois parts (« rendement 50 %, sécurité 35 %, liquidité 15 % »).
- **En net** : les actifs moins les dettes, ligne par ligne puis famille par famille (un prêt immobilier réduit le poids de l'immobilier en direct). Sans le patrimoine d'usage (résidence, voiture…), comme le reste de la page. Une famille dont les dettes dépassent les actifs n'a pas de place : elle est écartée et nommée sous le graphique. La phrase en bas de la carte dit quels montants sont utilisés.
- **Nom du barycentre** : posé du côté (droite, dessous, gauche, dessus) où il reste le plus loin des points et des noms des familles (`barycenterSide`), puisque le losange bouge avec les montants.
- **Maintenant, cible, évolution** : losange plein bleu pour aujourd'hui ; losange évidé violet pour la cible de Plan > Your plan (patrimoine financier, si elle fait 100 % ; la part d'un type va aux familles où tu le détiens), relié en pointillés, avec la phrase « Pour atteindre ta cible : … » ; chemin des barycentres passés d'après `history` (dernier relevé de chaque année, sinon des 12 derniers mois). Cases « Montrer l'évolution » et « Montrer toutes les familles » (celles que tu ne détiens pas sont masquées) ; chaque famille détenue affiche sa part.
- **Couleurs « maintenant / objectif »** sur tout le site : bleu plein et violet (`goal` de `lib/theme.js`, `NOW` et `GOAL` de `lib/palette.js`) : triangle, objectifs de Flow, de Monte Carlo et de Scenarios, anneaux et colonnes d'Allocation (`components/ui/WhenMark.vue`).
- **Visibility** : masquable pour tous, dans la carte Snapshot de Charts (identifiant `snapshot-triangle`).

**Où est gardée la cible** : sur le profil (`model_target`, `PUT /api/profile/`), celui du compte connecté : elle se retrouve sur tous les appareils. Chargée avec le profil au démarrage et à chaque connexion ; enregistrée 0,6 s après le dernier changement ; « Tout effacer » l'efface du profil.

#### Prix gardés chaque jour

`history` n'a en général qu'un relevé par mois : sans autre prix, « 1 jour » répartirait l'écart entre le dernier relevé et aujourd'hui au prorata des jours (une baisse de 10 % en 15 jours donnerait −0,7 % « sur 1 jour »). Le serveur garde donc, à chaque synchronisation de `portfolio`, le prix unitaire de chaque ligne à la date des positions (`googlesheet_portfolioday.prices`, `wealth/daily.py`, un relevé par jour : le dernier de la journée). `GET /api/data/history/?projection=1` les envoie pour les 62 derniers jours (`price_days`), convertis dans la devise d'affichage au taux de leur jour. `priceChanges()` (`lib/charts/volatility.js`) les ajoute aux relevés de `history` de chaque ligne (un relevé de `history` l'emporte le même jour) : le départ est le prix de ce jour-là s'il est connu, sinon il est estimé entre les deux prix connus qui l'encadrent. Les périodes courtes deviennent donc exactes au fil des synchronisations : un jour sans synchronisation reste estimé. Feuilles de démo : aucun prix gardé.

### Performance

La page `/charts/performance` répond à « qu'ont vraiment rapporté mes placements ? ». Elle lit `history` (avec les positions actuelles, comme Flow) et `inout`. Calculs dans `frontend/src/lib/returns.js`, graphiques dans `frontend/src/lib/charts/returns.js`, cartes dans `components/charts/ChartPanel.vue` (les graphiques n'ont pas de page `/charts/<nom>` : ils ont besoin de deux tables).

**Les données**

- **Patrimoine** : toujours **net** (actifs moins dettes), quel que soit le bouton Brut / Net : rembourser un prêt fait baisser la dette autant que le compte, ce n'est ni un gain ni une perte. Le relevé qui clôt chaque mois, entier même étalé sur plusieurs jours (`recordRows`, voir Flow) ; les objectifs (lignes sans `Asset` ni `Instrument`) ne sont pas des relevés. Le mois prochain recopié par le serveur (positions de `portfolio`) compte **à la date des positions** : c'est le dernier point, et un relevé daté de ce jour-là ou après est écarté.
- **Versements** : chaque ligne datée de `inout` donne `in − |out| − |tax|`, à sa date. Positif : un versement ; négatif : un retrait. Une mensualité de prêt notée dans `in` est un versement : la part de capital remboursé fait monter le patrimoine net d'autant, les intérêts sont un coût (gain négatif). Sans onglet `inout` (ou illisible), la page s'affiche quand même, avec un encadré : les versements sont alors comptés comme des gains.
- **Patrimoine financier et patrimoine d'usage** : dans le même encadré que la période, trois choix : « Tout ton patrimoine » (par défaut), « Patrimoine financier » et « Patrimoine d'usage ». Le partage est celui choisi sous le menu de Charts (« Financier ou usage », lien vers `#patrimoine-usage` ; `lib/usageWealth.js`, réglage `usage_subtypes` du profil) : une ligne de `history` est d'usage si son sous-type est choisi comme tel, et un prêt suit le bien de son compte. Les objectifs sont toujours écartés. Le choix n'apparaît que si les relevés ont à la fois du patrimoine financier et du patrimoine d'usage (`hasUsageSplit` de `lib/returns.js`) ; il est gardé par le navigateur (préférence `performanceScope`, absente = tout). Toute la page le suit (chiffres, risque, graphiques, comparaison aux ETF ; en financier seul, sans l'avertissement sur `inout`). **Avec la colonne `Wealth` de `inout`** (« Patrimoine » dans la feuille : financier ou usage), chaque patrimoine a ses propres versements, à leur date (`scopeFlows` de `lib/returns.js`) ; avant la première ligne de `inout`, le financier est lu dans `history` comme ci-dessous. Un remboursement de prêt noté en usage n'est alors plus un gain de ce patrimoine (les intérêts sont un coût). **Patrimoine financier, sans cette colonne** : `inout` ne dit pas ce qui va à ce patrimoine (prêt de la maison, livrets, crypto…), donc les achats et les ventes sont lus dans `history`, ligne par ligne (`positionFlows` de `lib/returns.js`, champ `positionFlows` de `readWealth`). Une ligne se suit d'un relevé à l'autre par son type, son sous-type, son enveloppe, son courtier, son instrument et son ticker. Avec une quantité aux deux relevés : (quantité d'arrivée − quantité de départ) × cours d'arrivée (montant ÷ quantité) est de l'argent mis ou retiré, et seul le cours des parts déjà là fait le gain. Sinon (ligne nouvelle ou vendue, ligne sans quantité comme les liquidités et les livrets) : toute la variation de son montant. Ce versement est daté du relevé d'arrivée (il ne pèse pas dans le rendement de la sous-période). Une ligne sans quantité ne rapporte donc rien, et un dividende versé en liquidités n'est pas compté. Sans colonne `Quantity` dans `history`, les versements de `inout` restent mis à part, comme pour tout le patrimoine : un transfert vers le patrimoine d'usage (achat d'un bien, apport, remboursement du prêt) compte alors comme une perte, et la vente du bien comme un gain. **Patrimoine d'usage, sans cette colonne** : les versements de `inout` ne sont pas mis à part ; chaque variation de valeur, remboursement du prêt compris, compte comme un gain ou une perte. Un encadré le dit au-dessus des résultats, et un autre si le choix ne laisse pas au moins deux relevés.
- **Période** : année et curseur des mois, comme Flow (`?annee=`, `?de=`, `?a=`). Elle commence au **relevé qui clôt le mois d'avant** le premier mois choisi, sinon au premier relevé. **Un relevé daté du 1er au 15 clôt le mois précédent** (`monthClosings` de `lib/dates.js`) : 2026 part du relevé du 31 décembre 2025 ou de celui du 5 janvier 2026, et la performance de décembre va jusqu'à lui. À plusieurs relevés pour un mois, le plus proche du changement de mois ; un relevé de début de mois compte pour son propre mois si aucun autre ne le clôt. Même règle pour Annual review, les chiffres clés de Flow et « Cette année » / « Ce mois-ci » de Snapshot. Les versements comptés sont ceux d'après ce relevé de départ, jusqu'au relevé d'arrivée compris.

**Les chiffres**

| Chiffre | Calcul |
|---|---|
| Entre deux relevés | gain = patrimoine d'arrivée − patrimoine de départ − versements ; rendement = gain ÷ (patrimoine de départ + versements pondérés par le temps passé placés), méthode de Dietz modifiée. Patrimoine de départ (pondéré) nul ou négatif : la sous-période n'est pas comptée, une note le dit |
| Investi, Gain | Investi = patrimoine de départ + versements nets ; Gain = patrimoine d'arrivée − investi, et sa part de l'investi |
| Performance (TWR) | Produit des (1 + rendement) des sous-périodes, moins 1 : ne dépend ni du montant ni du moment des versements. Ramenée à un an seulement sur un an ou plus (`MIN_YEAR_DAYS` : 350 jours, les relevés ne tombent pas toujours le même jour) |
| Rendement annuel (IRR) | Taux annuel (XIRR, jours exacts) qui annule : − patrimoine de départ, − chaque versement à sa date, + patrimoine d'arrivée. Newton, puis dichotomie. « – » sur moins d'un an : un taux annuel exagère sur quelques mois |
| Du départ à l'arrivée | Patrimoine de départ + versements − retraits + gain = patrimoine d'arrivée |
| Perte maximale | Plus forte baisse de la performance cumulée depuis un sommet, avec les dates du sommet, du creux et du retour au sommet (« pas encore effacée » sinon) |
| Volatilité | Écart-type des rendements des sous-périodes × √(nombre de sous-périodes par an). À partir de 6 rendements (`MIN_RETURNS`), sinon « – ». Un relevé manquant (sous-période de plus d'une fois et demie la durée habituelle) compte dans la performance, mais pas comme un mois : ni ici, ni dans le meilleur et le pire mois, ni dans les mois en hausse |
| Ratio de Sharpe | (performance annuelle − taux sans risque) ÷ volatilité, sur un an ou plus. Taux sans risque saisi sur la page, 0 % par défaut, gardé par le navigateur (préférence `riskFree`) |
| Meilleur, pire mois, mois en hausse | Sur les rendements des sous-périodes ; une sous-période de plus de 45 jours est désignée par ses dates plutôt que par un mois |

**Les graphiques** : patrimoine net et investi (l'écart est le gain), ta performance face aux ETF (ta performance cumulée y est : voir ci-dessous), baisse depuis le sommet, performance par année civile (barre pâle et astérisque : année incomplète) et par mois (carte de chaleur, enregistrée dans `lib/echartsSetup.js` ; bleu en hausse, rouge en baisse). Chacun a sa vue Tableau.

**Ta performance face aux ETF** (sous « Patrimoine net et investi ») : ta performance cumulée (TWR) et celle d'un ou plusieurs ETF capitalisants, sur la même période, une courbe chacun.

- **ETF proposés** (`BENCHMARKS` de `backend/benchmarks/yahoo.py`, mêmes identifiants dans `lib/benchmarks.js`) : S&P 500 (iShares CSPX), MSCI World (iShares IWDA), Nasdaq 100 (iShares CNDX), MSCI ACWI (iShares SSAC), cotés à Londres en dollars, et CAC 40 (Amundi C40), coté à Paris en euros. Ajouter un ETF : une ligne dans `BENCHMARKS`, puis dans `BENCHMARK_IDS`, `BENCHMARK_NAMES` et `BENCHMARK_DASHES` (`lib/palette.js`, son tracé).
- **Couleurs** : ta performance en bleu plein ; les ETF tous en gris (`BENCHMARK_COLOR`, la couleur de contexte), en pointillés, chacun avec son tracé, toujours le même (`BENCHMARK_DASHES` : tirets pour MSCI World, points pour le S&P 500, tiret-point pour le Nasdaq 100…). Ils ne reprennent ainsi ni une couleur de type d'actif ni celle du sens. La légende dessine le trait de chaque courbe.
- **Choix** : pastilles au-dessus du graphique (`components/charts/BenchmarkPicker.vue`), comme pour « Patrimoine par devise » : une pastille par ETF comparé (cliquer le retire), menu « Ajouter un ETF » pour les autres, au moins un. Gardé par le navigateur (préférence `benchmarks`) ; MSCI World par défaut.
- **Cours** : clôtures ajustées des dividendes chez Yahoo Finance (graphique « chart », sans clé), gardées en base (`benchmarks_benchmarkprice`). La page les demande à `GET /api/benchmarks/`, qui les relit au passage (tout l'historique la première fois, demandé avec des dates car `range=max` ne rend qu'un cours par mois, puis les 3 derniers mois, au plus une fois par heure par ETF) et les convertit dans la devise d'affichage avec les taux BCE du jour. Yahoo injoignable, ou en pause d'une heure après un 429 ou un 403 (voir « Variation du jour (Yahoo Finance) ») : les cours en base servent, une note le dit ; sans aucun cours, le graphique garde ta courbe seule. Pour les tenir à jour sans visite : `docker compose exec -T backend python manage.py update_benchmarks` en cron (aussi pour les actifs de « Patrimoine par devise » ; `--force` : même s'ils semblent à jour). `BENCHMARKS_FETCH=False` (.env) coupe tout téléchargement.
- **Calcul** (`alignBenchmark`) : à chaque relevé de la période, le dernier cours connu ce jour-là ou avant (week-end, jour férié) ; performance = cours ÷ cours du premier relevé − 1. Un ETF sans cours au début de la période part du premier relevé qui en a un (à 0 %), et une note le dit. Ta courbe est la performance cumulée (TWR) de la page, versements mis à part : la comparaison est juste quels que soient tes versements. Vue Tableau : une colonne par courbe.

### Annual review

La page `/charts/annual-review` (`views/AnnualReviewPage.vue`, calculs dans `lib/annualReview.js`) fait le **bilan d'une année civile** sur une page. Une liste choisit l'année : par défaut la dernière année terminée qui a un point de départ (le bilan se fait une fois l'année finie) ; l'année en cours reste au choix, avec tes positions actuelles comme arrivée. Toujours en net, comme Performance : le bouton Brut / Net ne la change pas.

| Bloc | Contenu |
|---|---|
| PDF | « Télécharger le bilan en PDF », à côté du choix de l'année : cette page seule, telle qu'elle s'affiche (voir « Le PDF ») |
| Période | Du relevé de `history` qui clôt l'année d'avant (le départ) à celui qui clôt l'année (l'arrivée ; pour l'année en cours, les positions actuelles à leur date) : un relevé du 5 janvier ferme décembre, comme sur Performance (`monthClosings`). Sans relevé pour clore l'année d'avant, la page le dit et invite à choisir une autre année |
| L'année en chiffres | `components/KeyFigures.vue` : patrimoine net à l'arrivée (et au départ), variation de l'année (en % aussi), versements nets (versements, retraits, impôts), gain de tes placements. Dessous, **mois de liberté gagnés** (`lib/freedomMonths.js`) : la hausse du patrimoine financier de l'année (sinon du net) en mois de tes dépenses, celles de Your plan (profil `fire`), sinon 12 fois celles de l'onglet `budget` (facultatif, attendu par la page) ; et la part due au seul gain de tes placements ; lien vers FIRE. Rien sans dépenses ni hausse |
| D'une fin d'année à l'autre | **Net**, puis en retrait ses deux parts : **dont patrimoine financier** (tes placements et tes liquidités) et **dont patrimoine d'usage** (résidence, voiture… avec leurs prêts ; net moins financier), puis **brut** (tes actifs, dettes non déduites), au départ et à l'arrivée, avec l'écart en montant et en %. Le partage suit les sous-types d'usage choisis sous le menu de Charts (`lib/usageWealth.js`, `wealthAt`) ; sous le tableau, une phrase l'explique, nomme les sous-types d'usage présents dans tes positions et mène au choix (`/charts/snapshot#patrimoine-usage`). Les objectifs de `history` ne comptent pas |
| D'où vient la variation de l'année | `components/MonthBridge.vue` (textes `annualReview.bridge`) : départ, versements, retraits, **impôts à part**, gain de tes placements (ce qui reste), variation, arrivée. Versements, retraits et impôts : lignes de `inout` (colonnes `In`, `Out`, `Tax`) datées après le départ, jusqu'à l'arrivée. Sans `inout`, la variation n'est pas découpée et une phrase le dit. Si `inout` a une colonne `Wealth`, chaque barre écrit dessous sa part financière et sa part d'usage (`splitText` de `lib/flowWealth.js`) ; le chiffre clé « versements » aussi, ici, sur Month review et sur Flow |
| Revenus de tes placements | `components/AnnualIncome.vue`, `lib/income.js`, onglet facultatif `income` : chiffres clés (revenus de l'année et écart sur l'année d'avant, moyenne par mois sur les mois couverts, premier type et sa part, **rendement en revenus** : revenus de l'année face au patrimoine financier de départ, sinon au brut), puis les revenus **mois par mois** en barres empilées par type (`lib/charts/income.js`, une nuance de bleu par type présent ; sur téléphone sans légende, le tableau dessous la remplace), un tableau **par type** (l'année, celle d'avant, part) et les sources (instrument, sinon enveloppe ; les 7 plus grosses, puis les autres ensemble). Type lu dans la colonne `Type`, sans majuscules ni accents : *divid*, *distribution* → dividendes ; *loyer*, *rent*, *location* → loyers ; *intérêt*, *interest*, *coupon* → intérêts et coupons ; sinon autres revenus. Montants tels que notés (bruts ou nets). Ce ne sont pas des gains en plus : restés sur tes comptes, ils sont déjà dans la variation. Sans l'onglet, une phrase renvoie au Tutorial ; sans revenu dans l'année, la page le dit |
| Frais de tes placements | `components/AnnualFees.vue`, `lib/fees.js`, colonne facultative `Fees` : chiffres clés (frais de l'année, moyenne par mois, **taux moyen pondéré** et montant moyen placé dans ces lignes, poste le plus lourd), puis les frais ligne par ligne (instrument et enveloppe, frais annuels, montant moyen, frais de l'année ; les 10 plus gros, puis les autres ensemble ; sur téléphone sans le montant moyen). Estimation : chaque relevé de `history` de la période (`dates` d'`annualReview`) × le taux de sa ligne, au prorata du temps jusqu'au relevé suivant. Taux d'une ligne : sa propre colonne `Fees`, sinon `portfolio` (même instrument et même enveloppe, puis même instrument), puis `stock` (instrument ou ticker, table lue par le composant). Ces frais sont déjà retirés de la valeur des placements : ils ne s'ajoutent pas à la variation. Frais d'achat, de courtage et impôts non compris. Sans colonne `Fees`, une phrase renvoie au Tutorial ; avec la colonne mais sans ligne à frais (actions en direct, livrets), la page le dit |
| Ta performance de l'année | Performance (TWR), rendement annuel (IRR) et perte maximale de `computeReturns` (`lib/returns.js`) sur l'année, et la performance du premier ETF choisi sur Performance (MSCI World par défaut) sur la même période (`composables/useBenchmarkReturn.js` : `GET /api/benchmarks/`, `alignBenchmark`). Lien vers Performance pour le détail |
| Ton objectif | La chance d'atteindre l'objectif de ton plan (`lib/plan.js`), l'objectif, le patrimoine médian à sa date et le versement mensuel, en monnaie d'aujourd'hui : la simulation de Monte Carlo **avec les réglages de sa page** (`lib/monteCarloSettings.js` : mêmes hypothèses retenues par le navigateur, mêmes 5 000 tirages, même graine), calculée dans un Web Worker. La chance est donc la même que sur Projection > Monte Carlo. Sans année de naissance ni début de la consommation, une consommation dans 15 ans est supposée et une phrase invite à régler ton plan |
| Tes décisions pour l'année suivante | En bas de la page : un champ de texte pour noter ce que tu feras l'année suivante (versements, rééquilibrage, enveloppes…). Une note par année du bilan, gardée sur ton profil (`annual_notes`, `lib/annualNotes.js`) et retrouvée sur tous tes appareils ; enregistrée 800 ms après la frappe et en quittant le champ (« Enregistré sur ton profil »). Une note vidée est retirée |

### Taxes

La page `/charts/taxes` (`views/TaxesPage.vue`), onglet de Performance après Annual review (en bêta : pastille à côté de son nom), estime l'**impôt français** d'une année de revenus, entre un plus bas et un plus haut. Rien à ajouter à la feuille. Tout est en euros, quelle que soit la devise d'affichage (`useTable`, option `currency`). Annual review en montre une ligne avec un lien vers la même année (`components/taxes/TaxLink.vue`, `/charts/taxes?year=2026`).

| Bloc | Contenu |
|---|---|
| Impôt estimé | Impôt sur les revenus (barème, quotient familial plafonné, décote), impôt sur les placements à la flat tax (plus bas, plus haut), total, reste à payer si un montant déjà payé est saisi. Puis flat tax ou barème : les choix des cases 2OP et 3CN sont comparés, au plus bas et au plus haut |
| Tes revenus | Pays (France seulement), seul ou en couple, parts, salaires, pensions, frais réels, impôt déjà prélevé, acompte, prélèvements sociaux retenus, crédits. Chaque champ porte sa case de la déclaration et une aide « Où le trouver ? ». Gardé par année sur le profil (`taxes`, `lib/taxSettings.js`, `backend/profiles/taxes.py`) |
| Ventes repérées | `lib/taxes/sales.js` : une quantité qui baisse entre deux relevés de `history`. Gain au plus haut = quantité × (vente la plus haute − achat le plus bas), au plus bas l'inverse. « Ce n'est pas une vente » l'écarte (`taxes.ignored` du profil) |
| Déclaration | Où va chaque montant (2DC, 2TR, 3VG, 3VH, 3AN, 3BN, 2OP, 3CN), pour comparer et non pour recopier |
| Si tu vendais tout aujourd'hui | `latentTax` : titres et cryptos d'après `Invested`, PEA et assurance vie d'après l'onglet `envelopes` (date d'ouverture, versements) |

- **Prix d'achat** : `Invested` / quantité au relevé, ou à un relevé suivant sans achat entre les deux ; sinon la moyenne des achats vus, chacun entre le plus bas et le plus haut de sa période ; sinon inconnu, et la vente n'est pas comptée (la page le dit).
- **Cours extrêmes** : `POST /api/price-ranges/` (`backend/wealth/price_ranges.py`), plus bas et plus haut de chaque séance lus chez Yahoo Finance et gardés dans `SymbolDays`, convertis en euros au taux de chaque jour. Un cours trop loin des prix de la feuille (25 %) est rejeté ; sans cours, et en démo, la fourchette tient aux prix des deux relevés, et la vente porte un avertissement.
- **Cryptos** : gain calculé sur tout le portefeuille de cryptos, au prorata de la vente ; rien jusqu'à 305 € de ventes par an.
- **Pas imposé ici** : ventes dans un PEA, une assurance vie, un PER ou un PEE ; dividendes et intérêts qui y sont reçus ou d'un livret réglementé.
- **Hors calcul**, écrit sur la page : revenus fonciers, plafond des parents isolés, hauts revenus, CSG déductible, pertes reportées, retraits d'un PEA ou d'une assurance vie, métaux et immobilier. Un achat et une vente entre deux relevés ne se voient pas.
- **Chaque année** : ajouter les règles dans `YEARS` de `lib/taxes/rules.js` (`provisional` tant que la loi ou les montants ne sont pas publiés) et revérifier les cases de `TAX_FIELDS` sur le formulaire 2042. Les règles de 2026 sont provisoires.

### Charts : les chiffres clés dans le menu de gauche

Sur grand écran, les chiffres clés de Snapshot, Flow, Month review, Annual review, Performance, Strategy, Volatility et Budget sont sous le menu (`components/SideFigures.vue`, `lib/sideFigures.js`) : une ligne par chiffre, la période en titre, l'explication au survol ; « versé » et « gagné » sont toujours séparés, et la performance est comparée à l'ETF en points. Les cases de la page qu'ils remplacent portent `inMenuClass` : elles restent sur petit écran (menu en onglets) et dans le PDF. Le panneau se replie (préférence `sideFigures` du navigateur) ; « Financier ou usage », dessous, est replié par défaut. Restent dans la page : le Sharpe, la volatilité et le meilleur mois (Performance), les mois de liberté (Annual review).

### Month review

La page `/charts/month-review` (`views/MonthReviewPage.vue`, calculs dans `lib/monthReview.js`), premier onglet de Performance, celui qu'ouvre le menu, fait le **bilan d'un mois** : le même que celui d'une année (`periodReview` de `lib/annualReview.js`) entre deux relevés qui se suivent, plus le détail de ce qui a bougé. Toujours en net. Le mois se choisit dans une liste ou avec les flèches, et reste dans l'adresse (`?mois=2026-11`) ; à l'ouverture, le mois le plus récent (le mois en cours, avec tes positions actuelles comme arrivée).

| Bloc | Contenu |
|---|---|
| Période | Du relevé qui clôt le mois d'avant à celui qui clôt le mois (`monthClosings`, comme partout). S'il manque des relevés entre les deux, une alerte dit combien de mois le bilan couvre. Le premier relevé, sans départ, n'est pas proposé |
| Le mois en chiffres | Patrimoine net à l'arrivée, variation du mois, versements nets, gain de tes placements |
| Alertes du mois | `components/MonthReviewAlerts.vue`, `lib/monthReviewAlerts.js` (voir « Month review : les alertes du mois »), et sur le mois le plus récent les alertes de tes positions ; sans rien d'inhabituel, « Rien à signaler » |
| D'un mois à l'autre | `components/PeriodWealth.vue`, le même tableau qu'Annual review : net, dont financier et dont d'usage, brut |
| Ce qui a changé | `components/MonthVariations.vue`. **Patrimoine financier** puis **patrimoine d'usage** (`usageTest`), leurs **sous-types** (`Sub Asset`, sinon `Asset`) de la plus grosse variation à la plus petite, et en touchant un sous-type ses **tickers** (`Ticker`, sinon `Instrument` ; les enveloppes d'un même ticker sont additionnées). La variation nette est la même à chaque niveau. Elle se partage en deux (`compareWithRecord` de `lib/recordCompare.js`) : **effet des prix** (quantité de départ × hausse ou baisse du prix unitaire) et **autres mouvements** (achats, ventes, versements, intérêts, remboursements de prêt). Sans `Quantity` (liquidités, fonds euros), le prix est inconnu : tout est dans les autres mouvements. Sans usage ni colonne `Sub Asset`, un seul bloc |
| Ce qu'il faut retenir | `components/MonthHighlights.vue`, dans le patrimoine financier, à partir de 0,1 % de son montant (`MIN_MOVE`) : les trois tickers dont le prix a le plus aidé, les trois qui ont le plus pesé, et les achats, ventes, lignes nouvelles et lignes sorties (sans les liquidités) |
| D'où vient la variation du mois | `components/MonthBridge.vue` (textes `monthReview.bridge`), puis le gain partagé entre les prix et le reste (intérêts, dividendes, loyers, frais). Part financière et part d'usage des versements, comme sur Annual review |
| Ta performance du mois | La même mesure que Performance, sur le patrimoine financier quand ses versements sont connus (colonne `Wealth` de `inout`, ou achats et ventes lus dans les lignes), sinon sur tout le net : performance du mois, **rang** parmi tous tes mois et mois moyen, performance de l'année jusqu'à ce mois, et le premier ETF choisi sur Performance sur la même période (`composables/useBenchmarkReturn.js`) |
| PDF | « Télécharger le bilan en PDF », comme Annual review (voir « Le PDF ») |

#### Month review : les alertes de tes positions

Sur le mois le plus récent, la liste des alertes commence par ce qui se voit dans tes positions d'aujourd'hui (`lib/monthAlerts.js`), avant les alertes du mois ; une même ligne ou un même sous-type ne s'affiche qu'une fois. Chaque alerte commence par un en-tête **comme ceux des commits git** (`ALERT_TAGS`, le même mot dans toutes les langues), et finit par un lien vers l'endroit où agir. Elles sont rangées dans cet ordre :

| En-tête | Alerte | Règle |
|---|---|---|
| `fix:` à corriger dans ta feuille | Ligne suspecte | `lib/recordCompare.js` : chaque ligne face au relevé qui ouvre le mois (le même que « Ce mois-ci » de Snapshot). **Prix unitaire** multiplié ou divisé par 1,5 (division de titres neutralisée) ; ou ligne **disparue**, **apparue** ou qui **saute** d'au moins 30 % par de l'argent mis ou retiré, dont la moitié au moins n'a de contrepartie ni sur une autre ligne, ni dans `inout`. Une vente dont l'argent est sur un livret, un virement ou un versement noté ne donnent rien. Sans `inout`, seules les lignes disparues comptent |
| `warn:` à décider | Mouvement inhabituel | `unusualMoves` de `lib/priceMoves.js` : un sous-type (un ETF : à part, comme « Variation par sous-type ») a bougé au moins **2 fois plus que d'habitude** sur 30 jours. Habitude : moyenne quadratique de ses variations mensuelles d'avant, sur 6 mois au moins, ramenée à la durée. Départ : le jour connu le plus proche de 30 jours (relevé ou prix gardé, entre 15 et 45 jours, pour qu’un relevé par mois suffise toujours), jamais une estimation |
| `info:` bon à savoir | Ce qui a fait le mois | `monthDriver` : le sous-type qui explique au moins la moitié du gain ou de la perte du mois de tes placements |

- **Sur les prix** : les mouvements sont mesurés à quantités égales (`priceHistory` de `lib/charts/volatility.js`, `priceIndex`), sans tes achats ni tes ventes.
- **Contre le bruit** : rien en dessous de 0,5 % de ton patrimoine financier brut, trois alertes au plus par type. Un relevé de plus de deux mois n'est pas comparé.
- **Rien sur ta cible** : l'écart se répète de mois en mois sans être un événement, et Plan > Your plan le montre déjà.
- **« Vu »** masque une alerte jusqu'au mois suivant, sauf si elle s'aggrave d'un quart (`lib/alertsSeen.js`, préférence `alertsSeen` du navigateur) ; un lien les réaffiche.
- **« Ce qui est vérifié »** déplie la liste des contrôles.

**Month review : les alertes du mois** (`lib/monthReviewAlerts.js`, seuils `REVIEW_LIMITS`), pour le mois choisi, avec les en-têtes de Snapshot. Seulement ce qui sort de l'ordinaire ; chaque alerte ne regarde que ce qui était connu à la fin du mois, et ne change donc pas quand d'autres mois s'ajoutent. Trois au plus par type.

| En-tête | Alerte | Règle |
|---|---|---|
| `fix:` | Relevé manquant | Le bilan couvre plus d'un mois |
| `fix:` | Ligne suspecte | Comme sur Snapshot (`suspectLines`) : disparue, apparue, qui saute, prix unitaire multiplié ou divisé par 1,5 |
| `fix:` | Versement oublié | Aucun `In` dans `inout` ce mois-là (mois du calendrier, terminé), alors qu'il y en a 5 des 6 mois d'avant |
| `fix:` | Prix figé | Tickers au même prix exactement qu'au relevé d'avant, si leur prix a bougé 3 fois sur 4 dans l'année d'avant (une SCPI, dont la part garde son prix des mois, n'en fait pas partie) |
| `warn:` | Sous-type agité | Son prix bouge au moins 2 fois plus que d'habitude (moyenne quadratique des mois d'avant, 6 au moins) |
| `warn:` | Ticker loin de son plus haut | Il passe 20 % sous son plus haut : seulement le mois où il franchit ce seuil, puis de nouveau s'il est remonté à moins de 10 % entre-temps |
| `warn:` | Pire mois | Performance négative, la pire depuis 12 mois au moins ; dit depuis quand |
| `info:` | Meilleur mois | Performance positive, la meilleure depuis 12 mois au moins |
| `info:` | Palier franchi | Le patrimoine net dépasse un montant rond pour la première fois : tous les 50 000 de 100 000 à 500 000, puis tous les 100 000 jusqu'à 1 000 000, et de même à chaque puissance de dix (`roundBelow`) |

- Sous-types et tickers : ceux du patrimoine financier, mesurés sur les prix comme dans « Ce qui a changé », à partir de 0,5 % de ce patrimoine.
- Un prix suspect ou un relevé manquant fausserait la comparaison des mois : dans ce cas, ni pire ni meilleur mois, l'alerte `fix:` passe d'abord.
- Écartées, parce qu'elles reviendraient presque chaque mois : nouveau record de patrimoine, sous-type qui explique la moitié du mois, écart à la cible, concentration.

### Strategy

La page `/charts/strategy` reprend la page « Strategy » de Looker Studio : une carte du monde, puis six anneaux à deux niveaux (graphiques « sunburst » d'ECharts, sans bibliothèque en plus). L'anneau intérieur donne les catégories, l'anneau extérieur leur détail, en nuances de la même couleur. Tous les calculs sont dans `frontend/src/lib/strategy.js`.

| Anneau | Intérieur | Extérieur | Colonnes cherchées (la première trouvée est lue) |
|---|---|---|---|
| Secteur | secteur | instrument | `Sector`, `Secteur` |
| Moat | moat | instrument | `Moat` |
| Localisation | zone | instrument | `Area`, `Localisation`, `Pays`, `Country`, `Zone` |
| Note S&P | note | instrument | `Note SP Trié`, `Note SP`, `S&P Rating`, `Rating`, `Notation` |
| Business | modèle d'affaires | instrument | `Business`, `Business Model` |
| Place de cotation | place | instrument | `Exchange`, `New Field`, `Place`, `Bourse` ; sinon le début du ticker avant `:` (`NYSE:KO` → `NYSE`) |

Plus d'anneau « Instruments » (enveloppes au centre, instruments autour) : il répétait « Instruments par enveloppe » d'Envelopes (`envelope-instruments`). La localisation garde le sien : elle range aussi les régions (World, Europe, Emerging markets…), que la carte du monde ne place pas. Sans aucune colonne d'attribut, la page dit lesquelles manquent.

- **Quelles lignes ?** Seules les lignes dont `Asset` vaut `public equity` (ou `equity`, `action`, `stock`) et dont `Assets Master Currency` est supérieur à 0. S'il n'y en a aucune, toutes les lignes sont comptées et la page le dit.
- **Où sont les attributs ?** Chaque attribut est cherché d'abord dans `portfolio`, puis dans la table `stock`, rattachée ligne à ligne par `Ticker` (sinon `Instrument`, sinon `Name`). Un anneau dont la colonne n'existe nulle part n'est pas affiché : la page l'écrit dans « Anneaux non affichés », avec le nom de colonne attendu. Le bloc « Colonnes lues dans la feuille », en bas de la page, montre d’où vient chaque anneau.
- **Enveloppe.** Le menu « Enveloppe » filtre tous les anneaux à la fois. Il propose « Toutes les enveloppes », « PEA et CTO » (choix par défaut quand les deux existent), puis chaque enveloppe. C'est la lecture des filtres « action / peacto / cto » des graphiques de Looker Studio : si ta feuille les définit autrement, le menu est le seul endroit à adapter (`buildScopes` dans `strategy.js`).
- **Couleurs.** Les 8 plus grosses catégories prennent des nuances de bleu, de la plus foncée (la plus grosse) à la plus claire ; le reste est regroupé en « Autres (n) » (gris), « Non renseigné » est toujours en dernier (gris clair). L'anneau extérieur montre au plus 6 détails par catégorie puis « Autres (n) » ; la vue Tableau liste tout. Les notes S&P suivent l'échelle (AAA, AA+, AA…) au lieu de la taille.
- **Carte du monde.** En premier, avant les anneaux, chaque pays est coloré selon le montant des actions dont la colonne `Area` désigne ce pays (la même colonne que l'anneau Localisation), avec une bulle à sa taille au centre du pays, pour que les petits pays restent visibles. Au survol : le montant, la part et les actions du pays ; la liste des pays et une vue Tableau sont dessous. Elle suit le menu « Enveloppe ». Une valeur qui n'est pas un pays (`world`, `europe`) est listée sous la carte. Les écritures reconnues (`usa`, `pays-bas`, `taïwan`, `korea`…) sont dans `frontend/src/lib/countries.js` : ajouter une écriture dans `aliases`, ou un pays avec son centre. Les frontières viennent du paquet `world-atlas` (110m, licence ISC), converties par `topojson-client`, et ne sont chargées qu'à l'ouverture de Strategy (`lib/charts/worldMap.js`, `components/charts/WorldMapCard.vue`). Le nom des pays est affiché dans la langue active (`countryName` de `lib/format.js`).
- **Noms sur les anneaux.** Comme sur la page Envelopes, chaque catégorie a son nom au centre, et chaque détail assez large pour être lisible a le sien sur l'anneau extérieur (`withLabels` de `lib/charts/sunburst.js`). Les autres se lisent au survol, dans la légende et dans la vue Tableau.
- Pour accepter un autre nom de colonne, l'ajouter dans la liste `ATTRIBUTES` de `strategy.js`.

#### ETF : répartis selon la composition de leur indice

Un ETF n'a ni secteur, ni pays, ni moat à lui : sans rien de plus, il tombait en « Non renseigné » sur tous les anneaux. Les ETF et les actions restent ensemble, mais un ETF qui suit un **indice connu** est réparti selon la composition de cet indice :

- **Secteur, Localisation, carte du monde** : le montant de l'ETF est réparti entre les pays et les secteurs de l'indice. Un MSCI World de 10 000 € ajoute ainsi environ 7 000 € aux États-Unis et 2 500 € aux technologies de l'information ; sur l'anneau extérieur et au survol de la carte, cette part porte le nom de l'ETF. Les secteurs GICS et les pays sont écrits dans la langue du site et se regroupent avec ceux de ta feuille (`Technologie` et `Information Technology`, `usa` et `United States` : `sectorLabel` et `areaLabel` de `lib/funds.js`). Envelopes répartit ses ETF de la même façon dans « Zones géographiques par enveloppe ».
- **Moat, Note S&P, Business** : un indice n'en a pas ; les ETF forment la catégorie « ETF indiciel » (sauf si ta feuille leur donne une valeur). **Place de cotation** : celle de l'ETF (son ticker), pas celle des sociétés.
- **Indices connus** (`backend/funds/catalog.py`) : MSCI World, S&P 500, MSCI ACWI (aussi pour le FTSE All-World), MSCI Emerging Markets, MSCI Europe (aussi pour le Stoxx Europe 600) et CAC 40 (approché par MSCI France, presque les mêmes sociétés). Le Nasdaq 100 n'y est pas encore : iShares n'a pas d'ETF américain qui le suive.
- **Reconnaître l'indice d'une ligne** (`lib/funds.js`) : la colonne facultative **`Index`** (ou `Indice`, `Benchmark`) dans `portfolio` ou `stock`, qui l'emporte ; sinon l'`Instrument` ou le `Name` qui contient un nom de l'indice (`msci world`, `s&p 500`, `cac 40`…, sans accents ni ponctuation), mais pas une variante (`small`, `value`, `momentum`… : MSCI World Small Cap n'est pas le MSCI World) ; sinon un ticker connu (`CW8`, `EWLD`, `PE500`, `PAEEM`, `C40`… : l'`Instrument` entier, ou un mot du `Ticker`, `EPA:CW8`).
- **Où la composition est prise** : dans le fichier des positions d'un ETF iShares américain qui réplique l'indice (`https://www.ishares.com/us/products/<numéro>/x/latest-holdings.csv`, public, sans clé, mis à jour chaque jour de bourse par BlackRock). Seules les actions sont gardées (liquidités, futures et change écartés), ramenées à 100 % par pays (`Location`) et par secteur (`Sector`) ; rien des positions elles-mêmes n'est gardé. Gardée en base (`funds_fund`, `funds_fundexposure`), commune à tout le site.
- **Mise à jour** : le bouton **« Mettre à jour les ETF »**, en haut de la page à côté du menu « Enveloppe » (en bleu tant qu'un ETF de ta feuille attend sa composition), relit tous les indices (au plus une fois toutes les 10 minutes par indice). Sous le bouton, la date de la composition la plus récente. Une composition bouge peu : une fois par mois suffit, par exemple en cron : `0 7 1 * * cd ~/overfolio_web && docker compose exec -T backend python manage.py update_funds` (`--force` : même si elle vient d'être lue). iShares injoignable : la composition déjà en base reste, la page le dit. `FUNDS_FETCH=False` (.env) coupe tout téléchargement.
- **Notes en bas de la page** : les ETF répartis et la date de la composition de leur indice, ceux dont la composition n'est pas encore chargée, et les ETF (sous-type `etf`) qu'aucun indice connu ne décrit, avec la colonne `Index` à remplir.
- **Ajouter un indice** : trouver un ETF iShares américain qui le suit, recopier son numéro (adresse `ishares.com/us/products/<numéro>/…`) dans `FUNDS` de `catalog.py`, avec ses noms et les tickers sous lesquels on le trouve en Europe, puis « Mettre à jour les ETF ».

### Le PDF

« **Tout le site en PDF** », dans le menu du compte, fabrique un PDF de **tout le site** : une page web = une page PDF, à sa taille réelle, sans découpage en A4. Tout est dans `frontend/src/lib/pdfExport.js` :

- le site parcourt lui-même chaque page (`sitePages()`) : accueil, GoogleSheet, Snapshot, Flow, Month review, Annual review, Performance, Volatility, Envelopes, Strategy, la page de chaque graphique (`/charts/<nom>`, Budget compris, Volatility pour les périodes choisies), chaque page de Plan et chacune de ses méthodes (`PLAN_METHODS` de `lib/planMenu.js`), Macro et la page de connexion. Une nouvelle page du site y est à ajouter ;
- pour chaque page, il attend la fin du chargement (plus aucun élément `role="status"` dans le contenu pendant près d'une seconde, 25 s au plus), puis la photographie en entier telle qu'elle s'affiche (`html2canvas`) : mise en page, largeur de la fenêtre, mode clair ou sombre, brut ou net, langue, en-tête et pied de page compris ;
- les images sont assemblées en un PDF (`jsPDF`), téléchargé sous le nom `Overfolio AAAA-MM-JJ.pdf` ; la page de départ revient ensuite. Rien n'est envoyé au serveur ;
- pendant l'export, un bandeau (`components/PdfProgress.vue`) montre la progression et permet d'annuler ; il n'apparaît pas dans le PDF (`data-pdf-ignore`), et les graphiques ne sont pas animés (`BaseChart.vue`) ;
- `html2canvas` et `jspdf` (licence MIT) ne sont chargés qu'au clic sur le bouton.

Avec le bouton Privacy activé, le PDF montre les montants masqués : de quoi partager tes pourcentages sans tes montants.

Le PDF est fait d'images : le texte n'y est pas sélectionnable. Compter une quarantaine de secondes et quelques Mo pour tout le site.

**Une page seule** : Annual review a son propre bouton, « Télécharger le bilan en PDF » (`exportPage` de `lib/pdfExport.js`, le même code que tout le site). Il photographie la page telle qu'elle s'affiche, sans la recharger (année choisie, note en cours enregistrée d'abord), en un PDF d'une page nommé `Overfolio bilan 2025.pdf` (nom traduit). Le bouton lui-même n'y figure pas (`data-pdf-ignore`). Month review a le même bouton, pour le mois choisi et les sous-types dépliés à l'écran.

### Privacy

L'interrupteur **Masquer les montants** (Privacy) du menu du compte masque tous les montants du site pour montrer ton écran (ou le PDF) sans dévoiler ce que tu possèdes. Un clic de plus les affiche de nouveau. Connecté, le choix est gardé sur ton compte et retrouvé sur tous tes appareils ; sinon, par ton navigateur.

- **Ce qui est masqué** : les chiffres de tout montant écrit par `formatAmount` ou `money` de `lib/format.js` (« ••••• € » : le symbole reste à sa place, le signe disparaît), les étiquettes des axes de montants (sauf 0) et les infobulles. Cela couvre les pages, les graphiques, leurs vues Tableau et le PDF. Sur la page GoogleSheet, les colonnes de nombres du tableau sont floutées.
- **Ce qui reste visible** : pourcentages, dates, noms, et la forme des graphiques. Les champs que tu saisis toi-même (montants de ton plan, cible) aussi. La page de présentation n'utilise que des données fictives : sa courbe d'exemple ne change pas.
- **Fonctionnement** : `lib/privacy.js` en fait un réglage du profil (`privacySetting`, champ `privacy`, comme le mode sombre : navigateur pour un visiteur, préférence `privacy` ; profil pour un compte connecté) et expose l'état (`privacyMode`) ; `format.js` le lit à chaque montant, donc tout texte calculé dans un `computed` est refait au clic. `BaseChart.vue` redessine les graphiques pour leurs axes et infobulles.
- **Nouveau montant** : l'écrire avec `formatAmount` (ou `money`, `axisAmountFormatter`) suffit pour qu'il soit masqué.

### La rubrique Plan

La rubrique Plan (lien de l'en-tête, `/plan`, `views/PlanLayout.vue`) réunit depuis décembre 2026 les anciennes rubriques Simulation et Models  : « Your plan » pour saisir, puis quatre pages, **une question chacune**.

| Page | Question | Méthodes (onglets) |
|---|---|---|
| **Projection** (`/plan/projection`) | Où vas-tu arriver ? | Monte Carlo, Scenarios (`/scenarios`), Bootstrap (`/bootstrap`), Regimes (`/regimes`), Macro factors (`/macro-factors`) |
| **Risk** (`/plan/risk`) | Combien peux-tu perdre ? | Stress testing, Backtesting (`/backtesting`), Parametric (`/parametric`) |
| **FIRE** (`/plan/fire`) | Qu'est-ce que l'indépendance financière ? | — (du texte seul) |
| **Estate** (`/plan/estate`) | Que vas-tu transmettre ? | — (page à venir) |

- **Une page, de haut en bas**, toujours dans le même ordre : sa question et une phrase (rubrique `planPages` des fichiers de langue), les onglets des méthodes (`components/plan/MethodTabs.vue` : des liens, chaque méthode a son adresse ; la première est celle de la page), puis la méthode choisie.
- **Une seule source**, `lib/planMenu.js` (`PLAN_PAGES`, `PLAN_METHODS`) : menu, onglets, routes, PDF du site et Visibility. Ajouter une méthode : une ligne dans ce fichier, son nom dans `i18n/menu.js`, sa vue dans `PLAN_VIEWS` de `router/index.ts`, ses graphiques dans `PLAN_CHARTS` de `lib/chartCatalog.js`, et sa description dans ce README.
- **Anciennes adresses** (`/simulation/…`, `/models/…`) : redirigées vers la même page (`router/legacyPaths.js`, voir « Pages »).

### Ton plan

**Une information, un seul champ.** Tout ce que les pages de la rubrique te demandent se saisit sur **Plan > Your plan** (`/plan/your-plan`, `views/PlanInputsPage.vue`, `components/plan/PlanForm.vue`), en tête du menu. Sous les champs qui se combinent, une ligne « = » dit ce qu'ils donnent (rendement réel, patrimoine au début de la consommation) et comment, sans couleur ni cadre à part ; chaque champ dit **quelles pages l'utilisent** (`FIELD_PAGES` de `lib/planForm.js`, à tenir à jour avec les calculs).

| Carte | Champs | Gardés |
|---|---|---|
| Hypothèses de marché | un tableau par actif (dépliable en sous-types) : rendement, frais, net de frais ; inflation | hypothèses (`market`) ; plan |
| Portefeuille | portefeuille testé | plan |
| Phase de capitalisation | départ, versement par mois, sa hausse par an en plus de l'inflation, ① dernière année de versement, avec ce qu'ils donnent au début de la phase Consommation ; la **part de chaque actif** (saisie en % ou en montant) | plan (`goal`) ; cible (`model_target`) |
| Phase de consommation | dépenses par an, ② début de la consommation, âge jusqu'auquel l'argent doit durer ; quelques années en monnaie courante (besoin, pension, pris sur ton capital) | FIRE (`fire`) ; cible ; plan |
| Retraite | année de naissance ; la **pension par mois pour chaque âge de départ** (62 à 67 ans), avec son total par an, l'âge choisi étant le repère ③ ; **ce que tu toucherais au total, mois après mois** (voir ci-dessous) | FIRE (`fire`) |

#### Ton plan sur toute la vie

En haut de Your plan (`components/plan/LifePlan.vue`, textes `lifePlan`) :

- **Trois chiffres** : le capital au début de la retraite ; l'année jusqu'à laquelle ton argent dure, et ce qu'il manque pour l'âge visé (95 ans par défaut) ; la **dépense tenable** jusqu'à cet âge, avec « Appliquer » pour la prendre comme dépense.
- **Ton patrimoine financier, année par année** (`lib/charts/lifeWealth.js`, masquable : `plan-life-wealth`) : le scénario central, en pointillés les **marchés mauvais** (10e centile de 2 000 tirages de Monte Carlo sur les mêmes actifs et les mêmes mois, `badMarketParams`), les phases (accumulation, pause, consommation dès ②), le point « épuisé en » ; dessous, chaque année, les versements, la pension (dès l'année de la retraite ③, même avant la consommation) et ce qui est pris sur le patrimoine pour la compléter.
- **Quatre repères à déplacer** (`PlanMarkers.vue`, à la souris, au doigt ou aux flèches du clavier) : ① fin des versements, ② début de la consommation, ③ retraite (il change l'âge de départ, donc la pension), ④ décès estimé (`lastAge`, 95 ans par défaut) : fin du plan, jusqu'à laquelle l'argent doit durer. Les deux graphiques finissent à cette année ; pour la repousser, on tire ④ au-delà du bord droit (120 ans au plus). Au-dessus, un clic sur le nom d'un repère mène à son champ, encadré deux secondes ; sous le champ, « Voir sur le graphique » fait le chemin inverse (`lib/planJump.js`), et une pastille (`MarkerBadge.vue`) porte le même numéro des deux côtés. « (calculé) » : champ vide, l'année vient d'une autre. Sans année de naissance, un lien vers ce champ remplace ③, ④ n'apparaît pas et le plan s'arrête 30 ans après le début de la consommation.
- **D'où vient ton argent** (`lib/charts/targetGrowth.js`, masquable : `models-target-growth`) : en barres cumulées, le patrimoine d'aujourd'hui, les versements et les intérêts au-dessus de zéro, les retraits en dessous, et la ligne du capital restant. Mêmes années et mêmes marges que le graphique du dessus (`axisYears`, `CHART_SIDES`) : une année est au même endroit sur les deux.

**Simulation : à quel âge partir ?** (« Ce que tu toucherais au total, mois après mois » ; carte Retraite, `components/plan/PensionCurves.vue`, `pensionCurves` de `lib/firePensions.js`, `lib/charts/firePensions.js`, masquable : `models-fire-pensions`) : d'après les pensions du tableau, une courbe pleine par âge de départ (le total touché) et une en pointillés de la même couleur (ces pensions placées au fur et à mesure). Elle aide à choisir l'âge de départ (③), au-dessus, et ne change pas le plan : une phrase le dit. Chaque départ commence en janvier de l'année où tu as cet âge (`pensionStart`, le mois saisi autrefois, n'est plus lu ; l'API l'accepte encore). Deux réglages : **rendement des sommes placées** (vide : 3 % par an, au-delà de l'inflation), **jusqu'à quel âge** (vide : 90 ans). Une case à cocher par âge choisit les courbes tracées (`pensionHidden`). **Deux âges cochés seulement** : un trait vertical descend de chaque croisement jusqu'à l'abscisse, plein pour le total touché, en pointillés pour le total placé, avec l'âge où le départ tardif rattrape l'autre (`curveCrossing`) ; une phrase dessous le redit, ou dit qu'il ne le rattrape pas avant l'âge de fin. Gardés sur le profil (`fire`).

Règles du calcul (`composables/usePlanFlows.js`, `projectTotals` de `lib/target.js`, `lib/lifePlan.js`), mois par mois : chaque actif grandit d'un douzième de son rendement net de frais (composé), puis le retrait sort, puis le versement arrive, et rien ne descend sous zéro ; les versements sont répartis selon tes parts (sans saisie : ta cible si elle fait 100 %, sinon ta répartition d'aujourd'hui ; des parts qui ne font pas 100 % sont prises en proportion) ; à partir du début de la consommation (②), tes dépenses, constantes en monnaie d'aujourd'hui, sont prises sur chaque actif selon son poids, **moins la pension** à partir de l'année de la retraite ; la pension versée avant le début de la consommation (`paid`), ou au-delà des dépenses, est montrée mais ni placée ni ajoutée au patrimoine ; les impôts sur ce qui est pris ne sont pas comptés. Vides : la consommation commence l'année de la retraite (dans 15 ans sans année de naissance) et les versements s'arrêtent l'année d'avant.

Hors de Your plan, rien ne se saisit du plan. Sous le menu de Your plan, Projection, Risk et FIRE (pas Estate, à venir), une **synthèse** (`PlanSummary.vue`), présentée comme « Chiffres » sous le menu de Charts (titre repliable, une ligne par valeur ; sur petit écran, repliée au-dessus de la page), montre les valeurs en vigueur, carte par carte, et chaque titre mène à sa carte, comme les boutons des pages (`PlanLink.vue`). Les réglages propres à une méthode restent sur sa page (hypothèses par type d'actif, crise, période). Les valeurs du plan sont lues dans `lib/plan.js` (fonctions pures, testées dans `tests/plan.test.js`), leur état est dans `composables/usePlan.js`, les dépenses dans `composables/useExpenses.js`, les textes dans la rubrique `planBar`. Le PDF du site montre à la place de la synthèse une ligne par carte (`PlanPrint.vue`) ; la page de saisie n'y est pas.

| Champ | Si tu le laisses vide |
|---|---|
| Versement mensuel (négatif : un retrait) | La moyenne des 12 derniers mois complets de `inout` (`in - out - tax` ; un mois sans ligne compte pour zéro), sans les lignes d'usage si `inout` a une colonne `Wealth` (« Patrimoine ») : Plan ne projette que ton patrimoine financier |
| Rendement moyen | Ne se saisit pas : moyenne nette de frais de tes hypothèses de marché (voir ci-dessous) ; 5 % sans feuille lisible |
| Inflation | 2 % par an |
| Hausse du versement | 0 % par an, en plus de l'inflation que le versement suit déjà ; elle s'ajoute tous les douze mois (`monthlyGrowth`) |
| Départ | Ton **patrimoine financier net** d'aujourd'hui |
| Portefeuille testé | Ta répartition d'aujourd'hui ; sinon ta cible de Plan > Your plan ou un portefeuille modèle d’Explore > Allocation |

- **Hypothèses de marché** (`components/plan/MarketBox.vue`, `lib/market.js`, profil `market`) : le rendement et les frais annuels de chaque type d'actif, et de chacun de ses sous-types (colonne `Sub Asset`). Une case vide reprend la valeur proposée (celles de Monte Carlo ; 0,3 % de frais pour les actifs qui en ont), un sous-type vide reprend son type, et le net d'un type est la moyenne de ses sous-types selon leurs montants. Le **rendement moyen** du plan en découle : pondéré par ta cible si elle fait 100 % (par types d'actifs), sinon par tes montants d'aujourd'hui. Monte Carlo prend le même rendement net pour chaque actif de ta feuille ; seuls la volatilité, le lien avec les actions et les versements s'y règlent.
- **Patrimoine financier net partout** : les actifs de `portfolio` moins les dettes, sans le patrimoine d'usage (résidence, voiture et leurs prêts, `withoutUsage` de `lib/usageWealth.js` ; choix « Financier ou usage » sous le menu de Charts).
- **Monnaie d'aujourd'hui** : le versement et les dépenses suivent l'inflation ; les calculs prennent le rendement réel, (1 + rendement) / (1 + inflation) − 1. En haut du menu de Plan, à la place du bouton Brut / Net de Charts, un bouton (`components/plan/PlanUnitToggle.vue`) propose aussi la **valeur courante** (préférence `planUnit` du navigateur), pour Your plan et Projection ; sur Risk, qui ne projette rien, une phrase prend sa place, et FIRE et Estate, du texte seul, n'ont rien : les mêmes résultats, multipliés par la hausse des prix (`priceLevel`).
- **L'objectif ne se saisit pas** (`resolvePlan` de `lib/plan.js`) : sa date est le début de la phase **Consommation** (le 1er janvier de l'année ② ; vide : celle de ta retraite ③) et son montant, ton patrimoine à ce moment dans le scénario central, le même que « Capital au début de la consommation ». Projection, Flow (le triangle, seulement avec une année de naissance ou un début de la consommation à toi) et Annual review prennent cette date et ce montant. Leurs simulations avancent avec les mêmes versements (hausse par an `monthlyGrowth` comprise), mois par mois (`planSchedule`) : fin des versements ① comprise. La chance est donc celle de faire au moins aussi bien que le scénario central. Phase déjà commencée : pas d'objectif, et 15 ans de projection.
- **Enregistré · Annuler** : chaque changement est enregistré aussitôt et recalcule Projection et Risk. Une barre en bas de l'écran (`components/plan/PlanUndo.vue`, `lib/planHistory.js`) le dit, avec la carte concernée, sur Your plan, Projection et Risk. « Annuler » remet et enregistre la valeur d'avant, un changement à la fois (50 au plus) ; un geste qui touche plusieurs réglages, ou un curseur déplacé, compte pour un seul. Un changement refusé par le serveur est signalé (« Pas enregistré ») et n'est pas à annuler. La liste est oubliée au rechargement du site, à la connexion et à la déconnexion. Tout réglage du plan y passe par l'option `record` de `lib/profileSetting.js`. Pour tester une idée : change la valeur, regarde l'effet, annule.
- **Enregistrement** : sur le profil (`goal`, `lib/goal.js`), donc sur tous tes appareils. Versement et départ ne sont repris que dans la devise où ils ont été gardés. L'inflation réglée autrefois sur FIRE est lue en secours (`lib/planLegacy.js`) tant que le plan ne l'a pas. Le taux de retrait (`withdrawalRate`), qui ne donnait que le nombre FIRE, ne se saisit plus et n'est plus lu ; l'API l'accepte encore.
- **Trois niveaux de réglages** : Your plan, le choix propre à la page (une crise, une période, la taille des blocs), puis les réglages avancés, repliés.

### Projection et Risk

Les méthodes de Projection et de Risk lisent toutes ton plan (voir « Ton plan ») et partent de ton patrimoine financier net. Aucune ne redemande le portefeuille testé, le versement, la date ou l'objectif. Les méthodes historiques prennent des rendements de marché publics sur longue période, avec leur source.

| Page | Méthode | Ce qu'elle fait |
|---|---|---|
| Projection | Monte Carlo | Milliers de trajectoires aléatoires à partir de ton patrimoine et d'hypothèses de rendement et de volatilité |
| Projection | Scenarios | Analyse de scénarios déterministe : pessimiste, central, optimiste |
| Projection | Bootstrap | Rééchantillonnage par blocs des rendements historiques réels |
| Projection | Regimes | Modèles à régimes (Markov switching) : expansion et crise, volatilité faible et forte |
| Projection | Macro factors | Rendements liés aux taux, à la croissance et à l'inflation |
| Risk | Stress testing | Tests de résistance : chocs extrêmes (krach, inflation, hausse des taux, crise de liquidité) |
| Risk | Backtesting | Backtesting historique : rejouer une allocation sur des données réelles passées (rendements, pertes maximales, volatilité) |
| Risk | Parametric | Modèles paramétriques : VaR et frontière efficiente de Markowitz |

**Comparaison des méthodes** (`components/plan/ProjectionCompare.vue`, `lib/projectionCompare.js`, testé dans `tests/projectionCompare.test.js`) : au-dessus des onglets de Projection, un tableau donne pour les cinq méthodes la chance d'atteindre l'objectif, le mauvais cas (10 %), la médiane, le bon cas (90 %) et la date où l'objectif est atteint ; chaque ligne mène à sa méthode. Mêmes réglages et mêmes graines que les pages, calculés dans le Web Worker. Les pages ne répètent pas ces chiffres ; leurs « limites » sont repliées.

**Monte Carlo** (`views/ProjectionMonteCarloPage.vue`) tire 5 000 trajectoires mois par mois jusqu'à la date de l'objectif. Elle affiche la médiane, les fourchettes 25-75 % et 10-90 %, et la part des trajectoires qui atteignent l'objectif à sa date.

- **Point de départ** : le départ de ton plan, c'est-à-dire ton patrimoine financier net, réparti par type d'actif (`monteCarloStart` de `lib/monteCarloSettings.js`). Avec un autre portefeuille testé (cible, modèle), le même montant réparti comme lui, une hypothèse par classe d'actifs.
- **Hypothèses proposées** par type d'actif (rendement, volatilité, lien avec les actions) : des ordres de grandeur de long terme, dans `DEFAULT_ASSUMPTIONS` de `lib/simulation.js`.
- **Modèle** : rendements mensuels log-normaux, chocs de Student à 5 degrés de liberté (krachs plus fréquents qu'avec une loi normale) et corrélation par un facteur « marché actions ». Les versements sont répartis au prorata des actifs cochés, et les frais sont prélevés sur les actifs financiers. La dette baisse du capital remboursé chaque mois. Un versement négatif est un retrait, réparti de la même façon ; quand un placement est vide (un livret épuisé), ce qui manque est pris sur les autres placements en proportion (`takeShortfall`), jamais sur la résidence : le retrait reste entier tant qu'il reste de quoi le payer.
- **Limites** : ni impôt à la sortie ni rééquilibrage. Les résultats sont reproductibles : une graine fixe donne le même résultat pour les mêmes hypothèses.
- **Réglages avancés**, repliés sous les résultats : queues épaisses, volatilité, lien avec les actions et versements par type d'actif (le rendement, les frais et la hausse du versement se saisissent dans Your plan ; une dette financière est déduite à montant constant), gardés par le navigateur (préférence `simulation` de `lib/preferences.js`). Le calcul tourne dans un Web Worker (`composables/useMonteCarlo.js`), en 0,3 s environ.

**Backtesting** (`views/RiskBacktestPage.vue`) rejoue une répartition année par année sur les rendements réels du marché américain, de 1928 à 2025, et la compare à un portefeuille 100 % actions et à un 60/40 (60 % actions, 40 % obligations).

- **Portefeuille testé** : celui de ton plan. Ta répartition d'aujourd'hui (table `portfolio`, patrimoine financier net, regroupé par classe d'actifs comme pour ta cible ; une classe plus endettée que possédée compte pour 0), ta cible de Your plan (si elle fait 100 %) ou l'un des portefeuilles modèles d'Allocation. Sans feuille lisible ou sans cible, la page le dit et propose le 60/40. Il est commun à toutes les méthodes : `composables/useTestedPortfolio.js` (ce qui est testé, et le montant) et `components/plan/PortfolioUnavailable.vue`, textes dans la rubrique `testedPortfolio`.
- **Données** : `lib/backtestData.js`, rendements annuels publiés par Aswath Damodaran (NYU Stern, `histretSP`), en dollars, nominaux : actions américaines (S&P 500, dividendes réinvestis), petites capitalisations, bons du Trésor à 3 mois, obligations d'État à 10 ans, immobilier (prix des logements) et or. Mise à jour une fois par an : ajouter la ligne de l'année dans `RAW` et les valeurs cumulées publiées dans `tests/backtest.test.js`, qui vérifie qu'aucune année ne manque et que les séries recomposées retombent sur les valeurs publiées.
- **Classes d'actifs** : chaque classe d'Allocation suit une série (`CLASS_SERIES` de `lib/backtest.js`). Celles sans série propre sur toute la période suivent la plus proche et sont marquées « approchée » (actions internationales et émergentes → actions américaines, obligations longues et indexées → obligations à 10 ans, matières premières → or, private equity → petites capitalisations, stratégies trend et long vol → monétaire…). La part sans série (bitcoin et crypto, `NO_HISTORY` ; autres placements) est retirée et le reste ramené à 100 %, avec une phrase qui le dit.
- **Calcul** : rééquilibrage chaque 1er janvier (rendement de l'année = moyenne des rendements pondérée par la répartition), 100 investis au départ. Repères : rendement annualisé, moyenne des rendements annuels, volatilité (écart type), meilleure et pire année, années en perte, perte maximale sur les valeurs de fin d'année et temps pour revenir au plus haut.
- **Affichage** : quatre repères, un graphique (valeur en échelle logarithmique ou linéaire, ou baisse depuis le plus haut) avec sa vue Tableau, le tableau de comparaison et la répartition testée. Valeurs en base 100, pas en montants : le bouton Privacy n'a rien à masquer. Période (et ses raccourcis : tout l'historique, depuis 1970, depuis 2000, 20 dernières années) et courbe sont gardées par le navigateur (préférence `backtest` de `lib/preferences.js`).
- **Limites**, écrites dans la page : marché américain en dollars (ni change ni marchés européens), inflation non déduite, données annuelles (les baisses en cours d'année n'apparaissent pas), ni frais ni impôts ni versements, séries approchées.

**Stress testing** (`views/RiskStressPage.vue`) applique à une répartition six grandes crises, puis un choc que tu règles toi-même. Même portefeuille testé que Backtesting : celui de ton plan.

- **Crises** (`EPISODES` de `lib/stress.js`) : krach de 1929 (sept. 1929 – juin 1932), choc pétrolier (janv. 1973 – oct. 1974), bulle internet (mars 2000 – oct. 2002), crise financière (oct. 2007 – mars 2009), Covid-19 (19 févr. – 23 mars 2020), inflation de 2022 (janv. – oct. 2022). Chacune va du plus haut au plus bas du S&P 500, aux dates et cours de clôture des tables de Yardeni Research (source Standard & Poor's) : les actions prennent cette baisse, hors dividendes.
- **Autres séries** : obligations, monétaire, immobilier et or n'ont pas de cours quotidiens dans `lib/backtestData.js`. Leur rendement annuel (Damodaran) est réparti régulièrement sur l'année, au prorata des jours de la crise (`proratedReturn`) : leurs mouvements brusques sont lissés (en mars 2020, par exemple), ce que la page dit.
- **Classes d'actifs** : chaque classe suit la série de Backtesting (`CLASS_STRESS`), sauf les petites capitalisations, qui suivent ici les actions. Les classes approchées (actions internationales et émergentes, immobilier coté…) ont souvent baissé davantage que leur série : la page le signale.
- **Montants** : le départ de ton plan (ton patrimoine financier net, dans la devise d'affichage), sans la part sans historique ; pour une cible ou un modèle, le même montant réparti comme eux. Sans feuille lisible, les pertes sont en % seulement. Montants écrits avec `formatAmount` : masqués par le bouton Privacy.
- **Affichage** : trois repères (pire crise en % et en montant, choc sur mesure), un graphique en barres de chaque crise avec deux traits pour le 100 % actions et le 60/40 (`lib/charts/stress.js`) et sa vue Tableau, le détail d'une crise catégorie par catégorie (part, variation, effet sur le total, montant, série suivie), puis le choc sur mesure : une variation par classe d'actifs, de -100 % à +300 %, au départ celle de la crise de 2008 (bouton « Repartir de » pour une autre crise). Crise détaillée et choc sur mesure sont gardés par le navigateur (préférence `stress` de `lib/preferences.js`).
- **Tests** : `tests/stress.test.js` vérifie que chaque crise retrouve la baisse publiée du S&P 500, le calcul au prorata des jours, le 60/40 et les montants.

**Projeter jusqu'à un objectif** (Scenarios, puis les méthodes suivantes) : départ, versement, inflation et objectif viennent de ton plan (`composables/useProjection.js`). Le départ est placé selon le portefeuille testé, rééquilibré chaque 1er janvier ; le rendement de chaque année est réparti sur ses douze mois et le versement s'ajoute à la fin de chaque mois (`lib/projection.js`, option `inflation` : le rendement tiré est ramené au réel, le versement et l'objectif gardent leur pouvoir d'achat). Montants en monnaie d'aujourd'hui, ou courante si tu le demandes en haut du menu de Plan, sans frais ni impôts, dans la devise d'affichage (masqués par Privacy).

**Scenarios** (`views/ProjectionScenariosPage.vue`) projette ton patrimoine jusqu'à l'objectif dans trois scénarios sans hasard, chacun avec un rendement fixe par classe d'actifs.

- **Rendements proposés** (`lib/scenarios.js`), d'après la série historique de chaque classe (celle de Backtesting) : central, son rendement annualisé de 1928 à 2025 ; pessimiste et optimiste, les 10e et 90e centiles de ses rendements annualisés sur toutes les périodes de même durée que ton horizon (entre 5 et 30 ans). Chaque case se change ; « Revenir aux rendements proposés » efface tes saisies.
- **Rendement du portefeuille** (`scenarioReturns`) : la même règle sur **ses propres rendements annuels**, répartition rééquilibrée chaque année (`portfolioReturns` de `lib/backtest.js`), et non la moyenne des classes : leurs mauvaises périodes ne tombent pas ensemble, et la moyenne donnerait un pessimiste trop bas et un optimiste trop haut. Une case changée à la main le déplace de la part de la classe × (rendement saisi − rendement proposé). Une phrase sous le tableau le dit.
- **Affichage** : les trois courbes avec l'objectif en losange (`lib/charts/scenarios.js`) et leur vue Tableau, puis le tableau des rendements par classe. Les rendements saisis sont gardés par le navigateur (préférence `scenarios`).

**Parametric** (`views/RiskParametricPage.vue`) calcule par des formules, sans tirage au hasard, le risque du portefeuille testé (celui de ton plan).

- **Paramètres** (`lib/parametric.js`) : moyenne, volatilité (écart type) et corrélations des rendements annuels des six séries de Damodaran, sur la période choisie (depuis 1928, 1970, 2000, ou les 20 dernières années). Le portefeuille, exprimé en séries, a pour rendement attendu w·μ et pour volatilité √(w·Σ·w).
- **Value-at-Risk et CVaR** (loi normale) à 95 et 99 %, sur un mois (moyenne / 12, volatilité / √12) et sur un an, en % et en montant (le départ de ton plan sans la part sans historique, masqué par Privacy).
- **Frontière efficiente** sans vente à découvert : pour chaque rendement visé, la répartition de plus faible volatilité, calculée exactement (chaque sous-ensemble des six séries est essayé, solution des conditions de Lagrange aux poids positifs). Le graphique (`lib/charts/parametric.js`) place les séries seules, ton portefeuille et deux répartitions de la frontière : même risque (meilleur rendement pour ta volatilité) et même rendement (moindre volatilité) ; un tableau les compare à la tienne et à la variance minimale.
- La période est gardée par le navigateur (préférence `parametric`).

**Bootstrap** (`views/ProjectionBootstrapPage.vue`) fabrique 5 000 trajectoires de ton patrimoine jusqu'à l'objectif avec de vraies années de marché.

- **Tirage** (`lib/bootstrap.js`) : chaque trajectoire enchaîne des blocs d'années consécutives (1, 2, 3, 5 ou 10 ans, 5 par défaut) tirés au hasard dans 1928-2025 ; un bloc qui dépasse 2025 continue en 1928 (bootstrap circulaire). Les séries d'une même année restent ensemble. Graine fixe : mêmes réglages, mêmes résultats.
- **Chance d'atteindre l'objectif** : la part des tirages au-dessus de l'objectif **à sa date** (`goalChance` de `projectRuns`), la même définition que Monte Carlo, ici comme sur Regimes et Macro factors. La part de ceux qui l'atteignent au moins une fois d'ici là (`everChance`), plus élevée, est écrite à côté, sous son nom.
- **Comparaison** : la même projection avec des années tirées une à une, et avec des rendements tirés d'une loi normale de même moyenne et volatilité (ce que fait Monte Carlo) : chance d'atteindre l'objectif, 10e centile, médiane, 90e centile, date où la moitié des tirages atteint l'objectif.
- **Affichage** : l'éventail de Monte Carlo (`lib/charts/simulationFan.js` : médiane, fourchettes 25-75 % et 10-90 %, objectif) et sa vue Tableau, le tableau de comparaison. La taille des blocs est gardée par le navigateur (préférence `bootstrap`).

**Regimes** (`views/ProjectionRegimesPage.vue`) fait alterner le marché entre expansion et crise.

- **Estimation** (`lib/regimes.js`) : modèle de Hamilton à deux régimes, estimé par l'algorithme de Baum-Welch sur les rendements annuels des actions américaines (1928-2025) : moyenne et volatilité de chaque régime, matrice de transition, probabilité de crise de chaque année. Avec 98 années, plusieurs découpages sont possibles selon le point de départ de l'algorithme (années fastes contre années ordinaires, ou années 1930 contre le reste) : il part d'un régime de crise (moyenne -20 %) et aboutit à la séparation expansion / crise, de vraisemblance presque égale (vérifié par `tests/regimes.test.js`). Années classées en crise : 1929-1932, 1937, 1973-1974, 2001-2002, 2008.
- **Séries par régime** : moyennes et covariances des six séries pondérées par la probabilité de chaque régime ; la répartition testée a ainsi un rendement et une volatilité en expansion et en crise.
- **Trajectoires** : 5 000 tirages partent du régime de 2025, changent de régime chaque année selon la matrice de transition et tirent le rendement de l'année d'une loi normale du régime en cours ; projection jusqu'à l'objectif (`lib/projection.js`).
- **Affichage** : deux repères (temps moyen en crise, durée moyenne d'une crise), les années depuis 1928 en barres colorées par régime (`lib/charts/regimes.js`), le tableau des deux régimes, l'éventail de Monte Carlo et l'effet du temps passé en crise (tirages groupés par part d'années en crise : chance et médiane).

**Macro factors** (`views/ProjectionMacroPage.vue`) simule ensemble l'inflation, la croissance et les taux, et en tire les rendements des actifs.

- **Données** (`lib/macroData.js`, 1929-2025) : inflation de décembre à décembre (CPI-U du Bureau of Labor Statistics), croissance du PIB réel (Bureau of Economic Analysis) et taux à 10 ans de décembre (données de Robert Shiller), repris des jeux de données publics `cpi-us`, `gdp-us` et `s-and-p-500` de github.com/datasets. Mise à jour une fois par an : une ligne de plus ; `tests/macro.test.js` vérifie quelques années connues.
- **Sensibilités** (`lib/macro.js`) : chaque série de Damodaran est expliquée, de 1930 à 2025, par l'inflation, la croissance et la variation du taux à 10 ans (moindres carrés) ; la page montre chaque coefficient et la part expliquée (forte pour les obligations, faible pour les actions). Le portefeuille en hérite, pondéré, avec l'écart type de ses résidus.
- **Variables simulées** : VAR(1) sur inflation, croissance et niveau du taux à 10 ans (chaque variable dépend des trois de l'année précédente, chocs corrélés par décomposition de Cholesky), en partant de 2025. 3 000 tirages ; rendement de l'année = sensibilités × variables simulées + résidu normal ; projection jusqu'à l'objectif (`lib/projection.js`) et, à côté, patrimoine en monnaie d'aujourd'hui selon la hausse des prix simulée (au lieu de l'inflation de ton plan).
- **Situations** : chaque année, simulée ou passée, est rangée selon l'inflation (forte au-delà de 4 %), le taux à 10 ans (en hausse ou non) et la croissance (récession ou non) ; huit situations, de la pire à la meilleure selon le rendement moyen simulé de ton portefeuille, avec les années passées correspondantes et leur rendement réel.
- **Affichage** : deux repères (médiane avec l'inflation simulée, pire situation), l'éventail d'une variable au choix (`lib/charts/macro.js`), les sensibilités, les situations et l'éventail du patrimoine. Les écarts de crédit ne sont pas simulés (pas de série assez longue ici) : la page le dit. La variable affichée est gardée par le navigateur (préférence `macro`).

### La rubrique Macro

La rubrique Macro (lien de l'en-tête, entre Plan et Resources ; `views/MacroLayout.vue`) montre des indicateurs macroéconomiques publics, zone par zone : **zone euro, France, États-Unis, Chine, Thaïlande**, là où la source les couvre (une zone sans valeur est nommée sous le graphique). Un clic sur Macro (`/macro`) ouvre Overview. Ces chiffres décrivent l'économie, pas ton portefeuille, et ne sont pas des conseils : la page le dit.

- **Données** : app `backend/macro`. Chaque requête de `sources.py` (`JOBS`) interroge une source publique, sans clé : **OCDE** (`sdmx.oecd.org`, jeu `DF_FINMARK` : taux à 3 mois `IR3TIB`, à 10 ans `IRLT`, au jour le jour `IRSTCI`, moyennes du mois ; zones `EA20`, `FRA`, `USA`, `CHN` ; jeu `DF_PRICES_ALL` : inflation sur un an des États-Unis et de la Chine, d'ensemble `_T` et sous-jacente `_TXCP01_NRG` ; jeu `DF_IALFS_UNE_M` : taux de chômage mensuel, `EA`, `FRA`, `USA` ; jeu `DF_QNA_EXPENDITURE_GROWTH_OECD` : croissance du PIB en volume sur un an, trimestre par trimestre, `EA`, `FRA`, `USA`, `CHN` ; jeu `DF_CLI` : indicateur avancé composite `LI`, confiance des entreprises `BCICP` et des ménages `CCICP`, indices centrés sur 100 ; `EA20` pour la confiance de la zone euro et `G4E` (Allemagne, France, Italie, Royaume-Uni) pour son indicateur avancé, que l'OCDE ne calcule pas pour la zone euro), **BRI** (`stats.bis.org`, jeu `WS_CBPOL` : taux directeurs, valeur du dernier jour ouvré du mois ; `XM` pour la zone euro, `US`, `CN`, `TH`), **Eurostat** (jeu `prc_hicp_manr` : inflation harmonisée sur un an de la zone euro et de la France, d'ensemble `CP00` et sous-jacente `TOT_X_NRG_FOOD`) et **Banque mondiale** (`api.worldbank.org`, JSON : séries annuelles, `FP.CPI.TOTL.ZG` pour l'inflation de la Thaïlande et du monde, `SL.UEM.TOTL.ZS` pour le chômage (estimation de l'OIT) de la Chine, de la Thaïlande et du monde, `NY.GDP.MKTP.KD.ZG` pour la croissance de la Thaïlande et du monde, `NY.GDP.MKTP.CD` pour le PIB en dollars ; jeu 40 (estimations et projections de population, d'après les Nations unies) de 1960 à 2050 : `SP.POP.TOTL` population, `SP.POP.DPND.OL` personnes de 65 ans et plus pour 100 de 15 à 64 ans) et **FMI** (`imf.org/external/datamapper`, JSON `{values: {indicateur: {pays: {année: valeur}}}}`, prévisions des années à venir comprises : `GGXWDG_NGDP` dette publique brute en % du PIB, `PPPSH` part du PIB mondial en parité de pouvoir d'achat ; `EURO` pour la zone euro) ; `EMU` pour la zone euro, `WLD` pour le monde). Réponses SDMX-CSV lues par le nom des colonnes (`REF_AREA`, ou `geo` chez Eurostat, `TIME_PERIOD`, `OBS_VALUE`, et la colonne qui distingue les séries quand une requête en donne plusieurs : `MEASURE`, `EXPENDITURE`, `COICOP`), libellé éventuel après « : » ignoré ; une série peut venir de plusieurs sources, toutes relues ; une période quotidienne compte pour son mois, avec la valeur du dernier jour. Historique depuis janvier 2000. Gardées en base (`macro_macropoint`), communes à tout le site.
- **Mise à jour** : la page demande ses séries à `GET /api/macro/`, qui relit chaque source au passage, **au plus une fois par jour** (une fois par heure après un échec : `macro_macrofetch`). Les valeurs reçues remplacent les anciennes depuis la première période reçue : une valeur révisée par la source est corrigée. Source injoignable ou réponse illisible : les valeurs en base servent, une note le dit en haut de la page. Les séries reçues sont gardées pour la visite (`lib/macroBoard.js`) : changer de page ne redemande rien. Pour les tenir à jour sans visite : `docker compose exec -T backend python manage.py update_macro` en cron (les cours de Markets compris) (`--force` : même si elles ont été lues aujourd'hui). `MACRO_FETCH=False` (.env) coupe tout téléchargement (et dans les tests).
- **Période affichée** : 5 ans, 10 ans (par défaut) ou depuis 2000, la même pour toutes les pages, gardée par le navigateur (préférence `macroBoard`).
- **Graphiques** : une courbe par zone (`lib/charts/macroBoard.js`, `components/macro/MacroChartCard.vue`), chacune avec sa nuance de bleu et son tracé, les mêmes sur toutes les pages ; un taux s'écrit en % (« 4,25 % »), un écart en points (« +0,70 pt » : pente, règle de Sahm), un indice centré sur 100 sans partir de 0 (« 100,94 » : indicateur avancé, confiance) ; bouton Graphique | Tableau ; chacun masquable pour tous (rubrique Visibility, `macro-<page>-<graphique>`).

| Page | Ce qu'elle montre |
|---|---|
| Overview (`/macro/overview`, `views/MacroOverviewPage.vue`) | La conjoncture en un coup d'œil, sans choix de période. **Horloge du cycle** (`cycleClockOption`, masquable : `macro-overview-clock`), comme celle de l'OCDE : chaque zone selon son indicateur avancé, écart à 100 en abscisse, variation sur un mois en ordonnée, avec ses six derniers mois en traînée (`cycleTrail`) et le dernier en gros point ; la croix découpe quatre quarts nommés dans leurs coins (reprise, expansion, ralentissement, contraction). **Zone par zone** : une carte par zone avec la phase du cycle, le voyant du baromètre (lien vers Leading), le taux directeur (la France : celui de la BCE), l'inflation, le chômage et la croissance (annuels à défaut de mensuels ou trimestriels ; la période au survol ; chaque nom mène à sa page). **Ce qui a changé récemment** : les taux directeurs qui ont bougé dans les 3 derniers mois (`lastMove`), les phases qui viennent de changer (`phaseChange`), la règle de Sahm au-dessus du seuil. **Pour aller plus loin** : Projection > Regimes et Macro factors |
| Rates (`/macro/rates`, `views/MacroRatesPage.vue`) | **Les derniers chiffres** : un tableau par zone, taux directeur (la France prend celui de la BCE) et sa variation sur un an (en points), taux au jour le jour, à 3 mois, à 10 ans, et la **pente** (10 ans moins 3 mois, en rouge sous 0) ; le mois de chaque valeur au survol. Trois graphiques : **taux directeurs** (`macro-rates-policy`), **taux d'État à 10 ans** (`macro-rates-long`), **pente de la courbe** avec un trait à 0, en points (`macro-rates-slope` : sous 0, courbe inversée). **Ce que ça veut dire pour toi** : ce que rapporte à peu près une épargne en euros sans risque (le taux au jour le jour de la zone euro), les zones où la courbe est inversée, et le rendement d'un emprunt d'État à 10 ans en France et aux États-Unis, à comparer avec tes obligations. La Thaïlande n'a que son taux directeur (l'OCDE ne publie pas ses taux de marché) |
| Inflation (`/macro/inflation`, `views/MacroInflationPage.vue`) | **Les derniers chiffres** : par zone, le mois, l'inflation sur un an et sa variation en un an, l'inflation sous-jacente, la moyenne des 120 derniers mois et le **taux directeur réel** (taux directeur moins inflation du même mois ; la France : taux de la BCE moins inflation française), en rouge sous 0. La Thaïlande en moyenne annuelle (Banque mondiale), avec l'inflation du monde dans la note. Trois graphiques : **inflation** avec la cible de 2 % en pointillés et un trait à 0 (`macro-inflation-headline`), **inflation sous-jacente** (`macro-inflation-core`), **taux directeurs réels** (`macro-inflation-real`). **Ce que ça veut dire pour toi**, avec la zone de ta devise d'affichage (`zoneOfCurrency` : euro → zone euro, dollar → États-Unis, baht → Thaïlande, yuan → Chine, autre → zone euro) : ce que perdent tes liquidités en pouvoir d'achat sur un an si elles ne rapportent rien (`liquidAssets` de Budget, montants masqués par Privacy), ton hypothèse d'inflation de FIRE face à la moyenne des 10 dernières années (à moins d'un demi-point : proche), et en combien d'années les prix doublent à ce rythme |
| Labor (`/macro/labor`, `views/MacroLaborPage.vue`) | **Les derniers chiffres** : par zone, le taux de chômage (le mois au survol) et sa variation en un an, la **règle de Sahm** (`sahmPoints` : moyenne du chômage sur 3 mois moins la plus basse de ces moyennes sur les 12 mois d'avant ; en rouge à partir de 0,5 point ; un mois manquant coupe le calcul, qui reprend 15 mois plus tard) et la croissance du PIB sur un an (dernier trimestre, en rouge sous 0). La Chine et la Thaïlande en annuel (chômage estimé par l'OIT ; croissance annuelle pour la Thaïlande), le monde dans la note. Trois graphiques : **chômage** (`macro-labor-unemployment`), **règle de Sahm** en points avec le seuil de 0,5 en pointillés (`macro-labor-sahm`), **croissance du PIB** trimestre par trimestre, trait à 0 (`macro-labor-growth`). **Ce que ça veut dire pour toi** : les zones qui passent le seuil, et les mois de dépenses que couvrent tes liquidités, comme sur Budget (`budgetSavings`, `liquidAssets`, `monthsCovered` : moins de 3, de 3 à 6, plus de 6) ; sans les onglets `portfolio` et `budget`, une phrase le dit |
| Markets (`/macro/markets`, `views/MacroMarketsPage.vue`) | Cours de Yahoo Finance (`backend/macro/markets.py`, `MARKETS` : S&P 500 `^GSPC`, Euro Stoxx 50 `^STOXX50E`, CAC 40 `^FCHI`, Shanghai Composite `000001.SS`, SET `^SET.BK`, VIX `^VIX`, or `GC=F`, Brent `BZ=F`, dollar `DX-Y.NYB`), lus comme les ETF de comparaison (`update_symbol` de `benchmarks/yahoo.py`, même table, même pause après un 429 ou un 403) et coupés par `MACRO_FETCH`. **Les derniers chiffres** (`marketStats`) : dernière clôture (le jour au survol), variation sur un an (dernier cours connu il y a un an ou plus), **tendance** (écart à la moyenne des 200 dernières séances), écart au **plus haut** depuis 2000 (en rouge au-delà de −10 %), **place sur un an** entre le plus bas et le plus haut (petite jauge). **La peur sur les marchés** : le VIX, son humeur (`vixMood` : calme sous 15, normal sous 25, tendu sous 35, panique au-delà) et la part des semaines depuis 2000 où il était plus bas (`shareBelow`). Deux graphiques ramenés à 100 au début de la période (`rebased`, une clôture par semaine) : **indices boursiers** aux couleurs de leur zone (`macro-markets-equities`), **or, pétrole et dollar** en nuances de bleu à eux (`macro-markets-others`). **Et la valorisation ?** : pas de CAPE ni de PER, aucune source libre et sans clé ne les publie chaque jour (la page le dit) ; lien vers Risk > Stress testing |
| Megatrends (`/macro/megatrends`, `views/MacroMegatrendsPage.vue`) | Les tendances lentes, de 1960 aux projections pour 2050, sans choix de période. **Démographie** : par zone et pour le monde, population cette année et en 2050 (en millions), son évolution, et personnes de 65 ans et plus pour 100 de 15 à 64 ans aujourd'hui et en 2050 (`populationIn`). Quatre graphiques annuels : **population ramenée à 100 en 2000** (`macro-megatrends-population`), **personnes âgées pour 100 en âge de travailler** (`macro-megatrends-ageing`), le monde en gris de contexte ; **poids dans l'économie mondiale** en parité de pouvoir d'achat (`macro-megatrends-weight`) et **dette publique** en % du PIB avec un repère à 100 % (`macro-megatrends-debt`), prévisions du FMI comprises. **Tes actions face au poids de chaque zone** (`lib/macroExposure.js`) : les lignes de `portfolio` dont le type est une action (`EQUITY` de `lib/strategy.js`), un ETF dont l'indice est connu réparti entre les pays de son indice comme sur Strategy (`fundMatcher`, `exposuresOf`, composition lue une fois : `lib/knownFunds.js`), sinon sa colonne `Area` (`countryCode`) ; six cases (`bucketOf`) : États-Unis, France, reste de la zone euro (`EURO_COUNTRIES`), Chine, Thaïlande, le reste (autres pays, régions, Area vide) ; face au poids de chaque case dans le PIB mondial en dollars, la dernière année où toutes les zones sont connues (`gdpShares`, zone euro sans la France), et l'écart en points. Total des actions masqué par Privacy |
| Calendar (`/macro/calendar`, `views/MacroCalendarPage.vue`) | Les dates des décisions de taux, sans choix de période ni graphique. Dates dans `lib/macroCalendar.js` (`DECISIONS`), **recopiées des calendriers officiels** de la BCE, de la Réserve fédérale et de la Banque de Thaïlande (liens dans `CENTRAL_BANKS`, en bas de la page) et vérifiées le `CALENDAR_CHECKED` : le jour de l'annonce (le second jour d'une réunion sur deux jours), les réunions avec de nouvelles projections, et la réunion de la Réserve fédérale d'octobre 2027, consacrée à la stratégie, sans décision (calendrier révisé du 12 novembre 2026). **Prochaines décisions** (`nextDecisions`, `daysUntil`) : une carte par banque, avec la date, les jours restants, le taux directeur actuel et son dernier mouvement (`lastMove`, série `policy_rate`). **Toutes les décisions** (`decisionsByMonth`), mois par mois depuis le mois en cours, les passées en retrait ; la Chine en une phrase (taux LPR publiés le 20 de chaque mois, pas de calendrier). Quand toutes les dates sont passées (`calendarOutdated`), la page dit que le calendrier est à mettre à jour. **À mettre à jour chaque année** : ajouter dans `DECISIONS` les dates de l'année suivante, quand les banques les publient (en général avant l'été), et changer `CALENDAR_CHECKED` |
| Leading (`/macro/leading`, `views/MacroLeadingPage.vue`) | **Baromètre de récession** (`recessionSignals`), une carte par zone (zone euro, France, États-Unis, Chine) : quatre signaux, rouge allumé, vert éteint, gris sans donnée : indicateur avancé en contraction (sous 100 et en baisse), règle de Sahm à 0,5 point ou plus, courbe des taux inversée (10 ans sous 3 mois), confiance des ménages sous 100 ; aucun : Calme, un : À surveiller, deux ou plus : Alerte. **Les derniers chiffres** : indicateur avancé, sa variation sur un mois, la **phase du cycle** (`cyclePhase`, la lecture de l'OCDE : au-dessus de 100 et en hausse, expansion ; au-dessus et en baisse, ralentissement ; en dessous et en baisse, contraction ; en dessous et en hausse, reprise), confiance des entreprises et des ménages (en rouge sous 100). Trois graphiques avec la moyenne de long terme (100) en pointillés : **indicateur avancé** (`macro-leading-cli`), **confiance des entreprises** (`macro-leading-business`), **confiance des ménages** (`macro-leading-consumer`). La Thaïlande n'a pas ces indicateurs à l'OCDE |

### Les portefeuilles modèles

Page **Allocation** d'Explore, onglet Classic (`/explore/classic`, portefeuilles modèles ; les autres onglets sont Legends, voir « Les investisseurs légendaires », et Compare, voir « Ton patrimoine comparé » ; `views/AllocationClassicPage.vue`, dans `views/ExploreLayout.vue`). Son contenu est plus large que Macro et Resources (jusqu'à 88 rem), pour laisser la place à son tableau à côté du menu. La page présente dix-sept portefeuilles modèles (lazy portfolios), dont deux de prix Nobel, deux avec du bitcoin, un family office et un fonds souverain. Pas de modèle de trust : c'est une structure juridique, sans répartition type publiée. Données et calculs dans `frontend/src/lib/models.js`, textes dans la rubrique `modelsPage` des fichiers de langue.

| Bloc | Contenu |
|---|---|
| Les portefeuilles | Cinq groupes : 4 saisons et macroéconomiques (All Weather, Permanent Portfolio, Golden Butterfly, Dragon), classiques et indiciels (60/40, Three-Fund, Buffett 90/10, Swensen, Coffeehouse, Ivy, Larry), prix Nobel d'économie (Markowitz 50/50, son partage de départ ; Global Market Portfolio, le portefeuille de marché de Sharpe avec les poids de Doeswijk, Lam et Swinkels à fin 2023), avec du bitcoin (60/40 + Bitcoin : 2 %, le haut de la fourchette de BlackRock, 2024 ; All Weather + Bitcoin : variante du site, 2 % de bitcoin pris sur la part d'or, d'après Dalio), family offices et fonds souverains (Family Office : moyenne du UBS Global Family Office Report 2025 ; Norway GPFG : indice de référence de 70 % d'actions et 30 % d'obligations). Sources dans la ligne sous le créateur (`modelsPage.models.<clé>.note`). Pour chacun : dessin (`components/models/PortfolioIcon.vue`), créateur (lien Wikipédia en français s'il existe et si le site est en français, sinon en anglais ; pas de lien sans page), objectif, explication, camembert ECharts (`lib/charts/modelPie.js`) avec le nom court de l'actif sur chaque part (`modelsPage.short`) ; au survol, l'infobulle du site donne le nom complet, la part, la famille et l'enveloppe où la loger en France. Familles cochées à droite (4 saisons, Équilibré, Indiciel, Actives). Filtre par famille au-dessus. Tableau à partir de 1280 px (colonnes resserrées à côté du menu), une carte par portefeuille en dessous. |
| Les répliquer en France | PEA, compte-titres, assurance-vie (ce qu'on peut y mettre, fiscalité de 2026), puis où loger chaque brique avec des exemples d'ETF. Taux et produits datés : à revoir quand ils changent (rubrique `modelsPage.france`) |

**Couleurs des camemberts** : chaque classe d'actifs prend la couleur d'un type d'actif du site, celle choisie dans « Couleurs des actifs », sous le menu de GoogleSheet : actions = `public equity`, obligations et liquidités = `fiat`, or et matières premières = `commodity`, immobilier = `real estate`, suivi de tendance et volatilité longue = `managed futures`, bitcoin et crypto = `crypto`. Les sous-classes (dont le private equity, une nuance foncée des actions) en sont des nuances plus foncées ou plus claires (`shade()` de `palette.js`, réglage `CLASSES` de `models.js`). Les dessins (`PortfolioIcon.vue`) sont en formes géométriques pleines, sans contour, sur une grille de 48 : parapluie demi-cercle (All Weather), quatre quarts de cercle (Permanent), les mêmes en ailes dorées (Golden Butterfly), dragon en demi-cercles (Dragon), balance (60/40), trois barres (Three-Fund), boule de neige qui grossit en dévalant une pente, la métaphore de Buffett pour les intérêts composés (Buffett 90/10), toque de Yale (Swensen), tasse (Coffeehouse), feuille (Ivy), bouclier (Larry), deux moitiés égales (Markowitz 50/50), globe (Global Market Portfolio), maison (Family Office), montagnes et fjord (Norway GPFG) ; les modèles avec du bitcoin reprennent leur dessin avec une pièce orange. Leurs teintes viennent de `ILLUSTRATION` de `palette.js`.

**Ajouter un portefeuille** : une entrée dans `MODELS` de `lib/models.js` (clé, nom, groupe, familles, personnes, répartition), ses textes dans `modelsPage.models.<clé>` des trois fichiers de langue (`goal`, `detail`, `note`, `icon`), et son dessin dans `PortfolioIcon.vue`.

### Les investisseurs légendaires

Page **Allocation** d'Explore, onglet **Legends** (`/explore/legends`, bêta, `views/AllocationLegendsPage.vue`) : ce que huit grands investisseurs détiennent en actions cotées aux États-Unis.

- **Investisseurs** (`backend/legends/investors.py`) : Warren Buffett (Berkshire Hathaway), Chris Hohn (TCI), Bill Ackman (Pershing Square), Terry Smith (Fundsmith), David Tepper (Appaloosa), Seth Klarman (Baupost), Li Lu (Himalaya) et Mohnish Pabrai (Pabrai Investments). En ajouter un : une ligne avec son identifiant (CIK) à la SEC.
- **Source** : les déclarations 13F à la SEC (`sec.gov`), publiques et réutilisables en citant la SEC. Pas Dataroma, dont les conditions interdisent la republication : la page y renvoie par un lien.
- **Mise à jour** : quatre fois par an, jusqu'à 45 jours après la fin du trimestre. À l'ouverture de la page, la liste des déclarations de chacun est relue au plus une fois par jour (une fois par heure après un échec) et les nouvelles sont enregistrées ; pas plus de 12 secondes par affichage, la suite à l'affichage suivant. La SEC demande une adresse de contact : `SEC_CONTACT` dans le `.env`. Sans elle, la page montre les positions livrées avec le site (`legends/seed.json`, trimestres de juin et septembre 2026). `docker compose exec backend python manage.py update_legends` relit tout de suite (`--force` pour ignorer le délai).
- **Positions** : une par société (les actions A et C d'Alphabet sont réunies), sans les options ni les obligations. La part est celle du portefeuille déclaré.
- **Mouvements** : nombres d'actions comparés à ceux du trimestre précédent, jamais les valeurs ; une division d'action n'est pas un achat. Sous 1 %, le mouvement n'est pas dans « Ce qui a changé ».
- **« Chez toi »** (`lib/legends.js`) : tes lignes de patrimoine financier, reconnues par leur ticker s'il est coté aux États-Unis, sinon par le nom (une cotation européenne est donc reconnue). Calculé dans le navigateur : rien de ton patrimoine n'est envoyé. Les actions détenues par un ETF ne sont pas comptées.
- **Limites**, écrites en bas de la page : ni liquidités, ni obligations, ni actions d'autres places ; une photo de fin de trimestre ; une information, pas un conseil.

### Ton patrimoine comparé

Page **Allocation** d'Explore, onglet **Compare** (`/explore/compare`, bêta, `views/AllocationComparePage.vue`) : ton patrimoine financier face aux portefeuilles des deux autres onglets. Sans table `portfolio`, la page invite à synchroniser.

- **Face aux portefeuilles modèles** : à gauche, ta répartition (l'anneau de Snapshot, `components/AssetRing.vue`, avec la liste des montants), sur ton patrimoine financier **net** : chaque dette est retirée de son type d'actif, et un type dont les dettes dépassent les actifs est écarté, avec une note. À droite, les dix-sept modèles du plus proche au plus éloigné (cinq, puis tous). Celui qui est choisi est comparé dessous famille par famille (`components/models/ShareTwins.vue`, `familyRows()`).
- **Écart** (`gap()` de `lib/models.js`) : la part qu'il faudrait déplacer pour avoir la même répartition, par grande famille (actions ; obligations et liquidités ; or et matières premières ; immobilier ; stratégies alternatives ; crypto ; autres). Types reconnus : `public equity` → actions, `fiat` (et tout type qui contient *bond* ou *oblig*) → obligations et liquidités, `commodity` → or et matières premières, `real estate` → immobilier, `managed futures` → stratégies alternatives, `private equity` → actions, `crypto` (ou *bitcoin*, *btc*) → crypto ; les autres (objets, exotiques…) vont dans « autres ».
- **Face aux investisseurs légendaires** : la SEC ne publie que leurs actions américaines. Ils sont donc comparés à tes **actions en direct** (`yourStocks()` de `lib/legends.js` : type actions, sans les sous-types ETF, fonds, options…), jamais à tout ton patrimoine. Une ligne d'ETF dont le Sub Asset ne le dit pas compte comme une action et fait baisser la part commune.
- **Part commune** (`compareLegends()`) : pour chaque société que vous avez tous les deux, la plus petite des deux parts, additionnées. 100 % : mêmes sociétés, mêmes poids. Le détail montre les sociétés communes, puis ses plus grosses lignes. Calculé dans le navigateur : rien de ton patrimoine n'est envoyé.

### Ta cible (Plan > Your plan)

En bas de **Your plan** (`components/plan/PlanTarget.vue`), tu vises une répartition pour l'année de ton plan et tu la compares avec aujourd'hui. Calculs dans `frontend/src/lib/target.js`, cible dans `lib/modelTarget.js`, textes dans la rubrique `targetPage`. La synthèse sous le menu reprend les parts visées, et les montants suivent le bouton Valeur d'aujourd'hui / Valeur courante, en haut du menu ; une ligne au-dessus des anneaux rappelle le choix.

| Bloc | Contenu |
|---|---|
| Ta cible | **Année visée, versement, rendement et inflation sont ceux de ton plan** (voir « Ton plan ») ; la somme finale est celle de ton plan à rendement constant (`composables/usePlanFlows.js`), la même que dans le graphique de Your plan. **Répartition visée** : « Régler par » (tes types d'actifs, colonne `Asset`, les types habituels du site puis ceux de ta feuille ; ou les classes des modèles d'Allocation : actions, obligations longues, or…, plus « autres »), « Partir de ma répartition actuelle », modèle de départ (en classes), « Tout effacer », puis un pourcentage par catégorie, au curseur ou au clavier (pas de 0,5), total affiché en vert à 100 %, sinon en rouge avec « Ramener à 100 % ». Les deux bases ont chacune leur réglage, gardé même quand on passe de l'une à l'autre. **Avec du patrimoine d'usage, la répartition est en deux**, d'après « Financier ou usage » (sous le menu de Charts) : **Patrimoine financier**, ce que la cible répartit à 100 % (les curseurs ; en base types, un type d'actif qui a aussi de l'usage s'appelle « Real estate · financier », partout sur la page), puis **Patrimoine d'usage**, hors plan d'actions (tes versements ne vont qu'au financier) : pour chaque type d'actif d'usage (« Real estate · usage », « Depreciating · usage », avec ses sous-types), son montant d'aujourd'hui, le **montant visé en monnaie d'aujourd'hui** (champ ; vide = celui d'aujourd'hui) et ce montant **ajusté de l'inflation** de ton plan jusqu'à son année ; une ligne de total (aujourd'hui, visé, ajusté) ; « Revenir aux montants d'aujourd'hui » ; lien vers le choix sous le menu de Charts (`/charts/snapshot#patrimoine-usage`) (`usageGoal` de `lib/target.js` ; profil `usageTargets`). Depreciating n'est jamais dans la partie financière (sauf choisi en financier dans Snapshot et détenu) : une ancienne part gardée sur le profil n'est plus comptée. Dès que quelque chose est réglé pour l'usage, dans « Aujourd'hui et ta cible », sous l'anneau Cible, le patrimoine d'usage est le total visé, et un second tableau, **Patrimoine d'usage**, suit celui du financier |
| Aujourd'hui et ta cible (fin de la page) | Sur le patrimoine financier : sans le patrimoine d'usage (résidence, voiture…, `withoutUsage` de `lib/usageWealth.js`, sous-types choisis sous le menu de Charts), qu'on ne rééquilibre pas ; une phrase sous le titre le rappelle. Deux anneaux, celui de Snapshot (`components/AssetRing.vue`), tous deux sur le patrimoine financier : **Aujourd'hui** (total du patrimoine financier au centre) et **Cible** de l'année visée (somme finale au centre, chaque part à son montant cible), par catégorie, dans l'ordre et aux couleurs du tableau dessous, qui leur sert de légende ; au survol, montant et part de chaque catégorie. Avec du patrimoine d'usage, le centre dit « Financier aujourd'hui » et « Financier, cible 2040 », et sous chaque anneau, alignés d'une colonne à l'autre (`components/WealthSides.vue`, `wealthSides` de `lib/target.js`) : **patrimoine financier** (l'anneau, ce que la cible répartit), **patrimoine d'usage** (hors cible ; pour l'année visée, gardé à sa valeur d'aujourd'hui, sans projection) et **total**. Anneaux masqués (Visibility), ces montants restent. Puis le tableau des écarts : part d'aujourd'hui, part visée, écart en points, montant d'aujourd'hui, **montant cible** (part visée × **somme finale** à l'année visée : patrimoine d'aujourd'hui plus les versements mensuels et les intérêts composés jusque-là, moins les retraits, comme le plan) et **à investir ou vendre d'ici l'année visée** (montant cible − montant d'aujourd'hui : + à investir, − à vendre ; `targetAmounts` de `lib/target.js`). Ligne Total (« Total financier » avec du patrimoine d'usage) : total d'aujourd'hui, somme finale, et ce qu'ajoutent les versements et les intérêts, moins les retraits (la somme de la dernière colonne). En net. En base classes, ta feuille est rangée par type (`public equity` → actions, `fiat` → liquidités, type contenant *bond* ou *oblig* → obligations moyennes, `real estate` → immobilier coté, `managed futures` → suivi de tendance, `private equity` → private equity, `crypto` → bitcoin et crypto) ; `commodity` va dans l'or si son sous-type (`Sub Asset`) est *gold*, sinon dans les matières premières ; le reste dans « autres » |
| Frontière avec un actif diversifiant | Déplacée dans Risk > Parametric : voir « Un actif diversifiant (Risk > Parametric) » ci-dessous |

### FIRE et Estate : du texte

`guide: true` dans `lib/planMenu.js` : ces deux pages n'ont ni chiffre, ni graphique, ni synthèse du plan, et ne sont ni dans le PDF du site ni dans Visibility.

- **FIRE** (`views/FirePage.vue`, textes `fireGuide`) explique ce que veut dire FIRE, le nombre FIRE et la règle des 4 %, les formes de FIRE (Lean, Fat, Coast, Barista), ce qui rapproche la date et les limites. Tes chiffres sont dans Your plan.
- **Estate** (`views/EstatePage.vue`, textes `estateSoon`) est à venir : un paragraphe dit à quoi elle servira. Une phrase donne l'année du décès estimé et le patrimoine financier prévu alors, ceux du graphique de Your plan (`lifePath` de `composables/usePlanFlows.js`), ou l'année où il serait épuisé ; sans année de naissance ou sans dépenses, elle invite à les indiquer. Les calculs déjà écrits l'attendent, avec leurs tests : succession et droits (`lib/estate.js`), régime de chaque ligne (`lib/estateAssets.js`), donations (`lib/estateGifts.js`), risques (`lib/estateRisks.js`), pays (`lib/estate/countries/`), montages (`lib/estateStructures.js`), durabilité (`lib/estateDurability.js`, `lib/withdrawals.js`). Les réglages déjà gardés sur le profil (`estate`) ne sont pas touchés. Les anciens écrans sont dans l'historique git.

**Règles datées** (`lib/estateRules.js`) : chaque montant, barème ou taux est une règle avec sa source (article du CGI ou du Code civil), et au besoin ses dates de début et de fin et son statut, « en vigueur » ou « en discussion » (votée par une seule chambre, projet de loi). `rule(id, { date, proposed })` donne celle qui s'applique à une date ; une règle en discussion ne s'applique que si on le demande ; `proposedRules` les liste. En discussion aujourd'hui : l'abattement de l'assurance vie à 100 000 € par bénéficiaire (vote du Sénat du 25 novembre 2026) et le don familial d'argent à 50 000 € (projet de loi de finances pour 2027). `RULES_CHECKED` : le jour où elles ont été vérifiées. À vérifier sur legifrance.gouv.fr, impots.gouv.fr ou service-public.fr avant d'en changer une.


### Un actif diversifiant (Risk > Parametric)

Sur la page `/plan/risk/parametric` (`views/RiskParametricPage.vue`), juste après la frontière efficiente, la carte `components/models/DiversifierFrontier.vue` (autrefois en bas de l'ancienne page Allocation, puis de Charts > Volatility : les deux frontières sont maintenant côte à côte ; elle teste le portefeuille de ton plan ; `/models/diversifier` y mène ; en mode démo de Charts, elle lit le portefeuille de la feuille de démo) (calculs `lib/diversifier.js`, graphique ECharts `lib/charts/diversifier.js`, textes dans la rubrique `diversifierPage`) répond à une question : avec **les actifs de ton portefeuille**, et un actif en plus, quelle répartition rapporte le plus pour le risque pris, et que donne-t-elle avec du levier ?

- **Portefeuille** : le portefeuille testé de ton plan (`composables/useTestedPortfolio.js`) : ta répartition d'aujourd'hui en patrimoine financier net (dettes déduites classe par classe, une classe plus endettée que possédée compte pour 0 ; `sheetClasses` de `lib/backtest.js`), ta cible ou un portefeuille modèle. Ses classes d'actifs sont exprimées en séries de Damodaran (`testable()` de `lib/backtest.js`) ; la part sans historique (cryptos…) est mise de côté et le reste ramené à 100 %, ce que dit la ligne de composition sous le choix.
- **Ses actifs, séparément** : chaque série détenue (actions, immobilier, monétaire, or…) est un actif du calcul, avec sa moyenne, sa volatilité et ses corrélations sur la période choisie (depuis 1928, 1970, 2000, les 20 ou les **10 dernières années** ; `DIVERSIFIER_PERIODS` et `periodStats` de `lib/diversifier.js`, mêmes calculs que `seriesStats` de `lib/parametric.js`).
- **Bitcoin sur les 10 dernières années** : ses rendements annuels depuis 2014 sont dans `lib/bitcoinData.js` (source : ChartRow, « Bitcoin returns by year », cours de fin d'année en dollars ; à compléter chaque année avec `lib/backtestData.js`). Quand chaque année de la période a un rendement, le bitcoin devient une série du calcul : l'onglet Bitcoin prend ses paramètres de l'historique, et la part en cryptos de ta répartition d'aujourd'hui (type d'actif `crypto`) compte comme du bitcoin au lieu d'être mise de côté (`portfolioWeights`). Il est compté en **rendements logarithmiques**, ln(1 + r) : sa moyenne arithmétique, tirée par 2017 (+1 328 %), dépasserait 200 % par an ; la moyenne logarithmique (environ 53 %) correspond à une croissance composée d'environ 70 % par an. Une phrase sous la composition le signale. Les autres périodes, et les autres méthodes, restent sans bitcoin. Pas d'actions ni d'obligations imposées : seulement ce que contient le portefeuille.
- **Actif ajouté**, choisi par **onglet** (flèches du clavier, Début et Fin) :
  - Or, Immobilier, Monétaire : rendement moyen, volatilité et corrélation avec chacun de tes actifs, tirés de l'historique de la période ;
  - Bitcoin : historique sur les 10 dernières années (voir ci-dessus), hypothèse de départ sur une période plus longue ;
  - Managed futures (et Bitcoin hors des 10 dernières années) : le site n'en a pas d'historique long, ce sont des **hypothèses de départ** écrites dans `DIVERSIFIERS` (`lib/diversifier.js`) et signalées comme telles ; corrélation supposée avec les actions pour tes actions, avec les obligations pour tes obligations et ton monétaire, nulle pour le reste ;
  - Sur mesure : 4 % de rendement, 10 % de volatilité, corrélations nulles.

  Si l'actif ajouté est déjà dans le portefeuille (de l'or dans un portefeuille qui en a), c'est le même actif : ses réglages valent aussi pour la part déjà détenue. Curseurs : rendement, volatilité, puis une corrélation par actif du portefeuille ; un lien remet les valeurs préremplies (recalculées aussi quand le portefeuille ou la période change). Si les corrélations réglées ne peuvent pas exister ensemble (matrice non semi-définie positive : la factorisation de Cholesky échoue), la page le dit.
- **En tête de la carte**, trois ratios de Sharpe : ton portefeuille tel quel, la meilleure répartition de ses actifs (sans l'actif ajouté ; au moins ton portefeuille lui-même), puis avec l'actif ajouté, et la part de celui-ci dans la meilleure répartition (ou qu'il ne l'améliore pas). Le titre « Frontière avec un actif diversifiant » et son explication sont juste au-dessus du graphique.
- **Graphique** :
  - nuage de 1 500 répartitions tirées au hasard entre tous ces actifs (graine fixe : les mêmes points à chaque calcul), sans vente à découvert, colorées par ratio de Sharpe ((rendement − taux sans risque) ÷ volatilité, du bleu pâle au bleu nuit, échelle à droite) ; infobulle avec la répartition ;
  - frontière efficiente exacte avec l'actif ajouté (trait foncé ; `frontier` de `lib/parametric.js`) et sans lui (gris pointillé, avec son portefeuille tangent) ;
  - **portefeuille tangent** (épingle orange) : la répartition de la frontière au meilleur Sharpe ; ses chiffres et ses poids, actif par actif, sous le graphique ;
  - **ton portefeuille** tel quel (rond bleu), et chaque actif seul (points gris).
- **Portefeuilles à levier** (case à cocher) : droite qui part du taux sans risque (prêt, levier < 1) et prolonge le portefeuille tangent en empruntant au **taux sans risque + spread** (levier > 1). Taux sans risque prérempli par la moyenne des bons du Trésor de la période, spread de 0,3 % ; les deux se règlent, le taux d'emprunt est écrit dessous. En rouge, la partie de la droite qui passe sous la frontière (emprunter y rapporte moins qu'une répartition plus risquée sans levier). Losange : le portefeuille tangent à la **même volatilité** que ton portefeuille, avec son rendement dans la phrase à gauche ; triangle : au **même rendement**.
- **Vue tableau** (bouton Graphique / Tableau) : ton portefeuille, puis la frontière, avec risque, rendement, Sharpe et répartition actif par actif.
- Période, onglet, levier et spread sont gardés par le navigateur (préférence `diversifier`).
- Limites (écrites sous le graphique) : rendements annuels et loi normale ; le levier suppose un emprunt sans limite au taux affiché, sans appel de marge. Pas un conseil en investissement.

### Réglages du profil

Onze réglages sont gardés sur le profil en base. Tous passent par `createProfileSetting` (`lib/profileSetting.js`), avec un seul comportement :

- **Affichage :** le choix s'affiche tout de suite.
- **Enregistrement :** les envois à `PUT /api/profile/` partent un par un, dans l'ordre ; un choix remplacé avant son envoi n'est pas envoyé.
- **Refus du serveur :** retour à la dernière valeur acceptée par le serveur, et message d'erreur (`error`). Les réglages des pages affichent ce message à côté de leur bouton ; ceux du menu du compte (mode clair / sombre, devise d'affichage, Privacy), en bas à gauche de l'écran (`components/SettingErrors.vue`), jusqu'au prochain choix réussi ou au bouton Fermer.
- **Réponses périmées :** la réponse d'un choix dépassé ne change plus rien, et un profil appliqué entre-temps (connexion, déconnexion) n'est pas défait.

`lib/profile.js` les applique tous, dans l'ordre de `SETTINGS`, au démarrage et après une connexion ou une déconnexion. Un réglage en erreur n'empêche pas les autres.

| Réglage | Module | Gardé par | Par défaut |
|---|---|---|---|
| Couleurs des types d'actifs | `lib/palette.js` | profil (site ou compte) | `{}` (couleurs par défaut) |
| Devises de « Patrimoine par devise » | `lib/currencies.js` | profil (site ou compte) | `[]` (EUR, USD, CHF, THB) |
| Actifs de « Patrimoine par devise » | `lib/chartAssets.js` | profil (site ou compte) | `null` (bitcoin et or) |
| Cible de Plan > Your plan | `lib/modelTarget.js` | profil (site ou compte) | aucune (`{}` sur le profil) |
| Sous-types de patrimoine d'usage | `lib/usageWealth.js` | profil (site ou compte) | Residence, Main residence, Résidence principale, Vehicle, Véhicule, Car, Voiture (`null` sur le profil) |
| Ton plan | `lib/goal.js`, lu par `lib/plan.js` (Plan, « Patrimoine et tendance » de Flow, Annual review) | profil (site ou compte) | rien de réglé (`{}` sur le profil) |
| Mode clair / sombre | `composables/useTheme.js` | navigateur ; profil aussi pour un compte connecté | suivre le système |
| Devise d'affichage | `lib/displayCurrency.js` | navigateur ; profil aussi pour un compte connecté | EUR |
| Privacy (montants masqués) | `lib/privacy.js` | navigateur ; profil aussi pour un compte connecté | montants visibles |
| Langue | `lib/language.js` | navigateur ; profil aussi pour un compte connecté | celle du navigateur, sinon le français |
| Axe de « Patrimoine par devise » (depuis 0 ou depuis le minimum) | `lib/currencyAxis.js` | navigateur | depuis 0 |
| Tendance de Volatility : moyenne ou droite de régression | `lib/trendMode.js` | navigateur | moyenne |
| Courbes d'« Évolution par type d'actif » (types et sous-types) | `lib/assetLines.js` | navigateur | tous les types |
| « Ta feuille vers Overfolio » replié (menu de GoogleSheet) | `components/ConnectionSteps.vue` | navigateur | ouvert sur grand écran |
| Périodes de Volatility | `lib/volatilityWindows.js` (`lib/windows.js`) | navigateur ; profil aussi pour un compte connecté | 1, 3 et 12 mois |
| Périodes de Snapshot | `lib/performanceWindows.js` (`lib/windows.js`) | navigateur ; profil aussi pour un compte connecté | 30, 90 et 365 jours |

**Première connexion.** À la création d'un compte, le serveur lui crée un profil vide. Ensuite, chaque réglage gardé aussi par le navigateur, encore vide sur le nouveau profil, y reprend le choix de ce navigateur. Cela vaut pour le mode, la devise d'affichage, la langue, Privacy et les périodes.

**Anciennes couleurs.** Les couleurs gardées autrefois par le navigateur sont recopiées une fois sur un profil qui n'en a pas, puis effacées du navigateur.

**Ajouter un réglage :**
1. Un champ sur `Profile`, et sa validation dans `PUT /api/profile/`.
2. Un `createProfileSetting({ field, default, validate, serialize?, preference?, toPreference?, onlyWhenSignedIn? })` dans son module.
3. Une ligne dans `SETTINGS`.

### Pages légales

Une seule vue (`views/LegalPage.vue`) pour `/legal`, `/privacy` et `/terms`. Rubriques et date des textes : `lib/legalPages.js` ; textes : rubrique `legal` des fichiers de langue (une ligne par paragraphe, « - » devant pour une liste ; la version française fait foi). Éditeur, hébergeur, médiateur et adresse de contact viennent du `.env` (`LEGAL_*`, `CONTACT_EMAIL`), par `/api/auth/me/` : rien de personnel dans le dépôt. Tant qu'il en manque, la page le dit.

**À tenir à jour** : une nouvelle donnée gardée, un nouveau cookie, un nouveau service extérieur ou une autre durée de sauvegarde (`BACKUP_KEEP_DAYS`, 14 jours dans le texte) change la page Confidentialité ; modifier aussi `LEGAL_DATE`.

### Rubriques à menu

Charts, Plan, Macro, GoogleSheet et Resources partagent `components/SectionLayout.vue` : menu en colonne à gauche, page choisie à droite ; sur petit écran, une rangée d'onglets au-dessus de la page, qui défile, et l'onglet actif y est ramené au milieu à chaque changement de page. Les pages réunies sous une même entrée (Performance et Strategy de Charts, Macro et Resources d'Explore) sont en onglets en haut de la page (`components/PageTabs.vue`). Chaque rubrique ne déclare que ce qui lui est propre :

| Rubrique | Entrées | Entrée active | Largeurs (colonne, contenu) | Au-dessus / sous le menu |
|---|---|---|---|---|
| Charts (`views/GraphiquesLayout.vue`) | `MENU` de `lib/charts/index.js` | `menuKeyFor` : un graphique ouvert seul allume l'entrée de son groupe | `lg:w-56`, `page-container` | Brut / Net ; patrimoine d'usage |
| Plan (`views/PlanLayout.vue`) | `PLAN_PAGES` de `lib/planMenu.js` : Your plan (ajouté par le layout), puis Projection, Risk, FIRE, Estate | `active-key` : la page de la méthode ouverte | `lg:w-64`, `max-w-[88rem]` (tableaux) | valeur d'aujourd'hui / courante ; synthèse du plan ; pastille « Bêta » sur Projection, Risk, FIRE et Estate (`beta` de `lib/planMenu.js`) ; question et onglets des méthodes en haut de la page |
| GoogleSheet (`views/SheetLayout.vue`) | Connection, Monthly copy, Demo, Tutorial | adresse de la page | `lg:w-56` (grille des teintes), `max-w-[88rem]` (tableau des onglets) | couleurs des actifs |
| Explore (`views/ExploreLayout.vue`, `MacroLayout.vue`, `ResourcesLayout.vue`) | `EXPLORE_MENU` de `lib/explore.js` : Allocation, Macro, Resources | `active-key` (pages en onglets) | `lg:w-56`, `page-container` (Allocation : `max-w-[88rem]`) | pastille « Bêta » sur Macro et Resources |
| Resources (`views/ResourcesLayout.vue`) | `RESOURCE_ASSETS` de `lib/resources.js` (13 actifs) | adresse de la page | `lg:w-56`, `page-container` | — |

Le bouton Brut / Net est `components/AmountModeToggle.vue`. Pour une nouvelle rubrique : une vue qui passe `title` (nom de `MENU_NAMES`), `items` (`[{ key, to, title, beta? }]`), `width` (`{ column, content }`, classes Tailwind écrites en entier) et, si besoin, `active-key` et les emplacements `above-menu` / `below-menu`.

### Ajouter un graphique

1. Copier `frontend/src/lib/charts/budgetFlow.js` sous un nouveau nom (c'est le plus simple à lire).
2. Renseigner `slug` (l'adresse), `title`, `summary` (une phrase), `table` (l'onglet lu, dont les lignes arrivent lues par le serveur : noms canoniques, nombres, dates ISO ; voir « Colonnes reconnues »), `explain` (un ou deux paragraphes) et `source` (les colonnes utilisées). Ajouter `thumb` (miniature de la carte : `line`, `donut`, `sunburst` ou `sankey`) si le graphique a sa propre carte.
3. Écrire `build(table)` : `requireColumns(table, …)` retrouve les colonnes et lève un message clair si l'une manque, puis la fonction renvoie `{ subtitle, summary, option, height, table: { columns, numeric, rows } }`, ou `{ empty: 'message' }` quand il n'y a rien à afficher.
4. L'ajouter à `frontend/src/lib/charts/index.js` : `import` et tableau `CHARTS` (la page `/charts/<slug>` apparaît seule). Pour une entrée dans le menu de la rubrique Graphiques, ajouter aussi une entrée à `MENU` ; pour l'intégrer à une page qui en réunit plusieurs, l'ajouter à `FLOW_CHARTS`, `ENVELOPE_CHARTS` ou `VOLATILITY_CHARTS` (liste `GROUPS`). Sur Flow, il suit l'année et le curseur des mois ; `allMonths: true` le soustrait au curseur des mois (seule l'année s'applique).

Couleurs : n'en écrire aucune en dur. Celles des séries viennent de `lib/palette.js` (`BLUE`, `blues(n)`, `NEGATIVE`, `assignAssetColors`…) et sont les mêmes dans les deux modes. Encres, filets, axes et infobulles viennent du thème ECharts du mode actif (`lib/echartsThemes.js`, choisi par `BaseChart.vue`) : l'option n'en écrit pas. Pour s'écarter du thème (un texte en encre plutôt qu'en gris, un filet de la couleur du fond autour d'un point de courbe), appeler `chartInk()` de `palette.js`, qui donne les couleurs du mode actif ; l'option est reconstruite au changement de mode tant qu'elle est calculée dans un `computed` (c'est le cas avec `usePageModel`). Le HTML des infobulles (`tooltipHtml`) prend les variables CSS du mode. Le build signale une couleur écrite en dur ; une couleur voulue fixe (texte blanc sur une couleur de série) porte le commentaire « couleur fixe ».

Deux cas particuliers : un type ECharts encore inutilisé (par exemple `radar`) doit être enregistré dans `lib/echartsSetup.js` (actuellement : barres, courbes, secteurs, Sankey, nuage de points, anneaux à deux niveaux, carte, carte de chaleur, ligne de repère, textes posés sur le graphique : `graphic`, pour les quarts de l'horloge du cycle de Macro > Overview).

### Couleurs des graphiques

Toutes dans `frontend/src/lib/palette.js`, dans l'esprit des couleurs Google :

- **Types d'actifs** (colonne `Asset`) : une teinte vive par type, la même dans tous les graphiques (anneau, barres empilées, volatilité, Snapshot). Les teintes proposées sont `ASSET_SWATCHES` : 8 teintes Google (bleu, rouge, jaune, vert, orange, rose, violet, cyan) plus brun et ardoise (bleu-gris), en vif et en clair. Par défaut : public equity bleu, real estate brun, fiat vert, crypto jaune, commodity cyan, managed futures violet, exotic rose, depreciating ardoise ; un autre type prend une teinte restée libre, jamais rouge ni orange (`SENSE_HUES`). Le rouge et l'orange restent au choix sous GoogleSheet, et une couleur déjà choisie reste ; mais aucun type ne les prend d'office : ce sont les couleurs du sens (voir « Montants négatifs »). Jusqu'ici, real estate avait l'orange des impôts et depreciating le rouge des baisses : une barre rouge pouvait vouloir dire « baisse » ou « voiture ». Sous le menu de GoogleSheet, « Couleurs des actifs » liste les types habituels et ceux de la feuille (table `portfolio`) : un clic sur un type ouvre ses teintes. Si la teinte est déjà prise, les deux types échangent leurs couleurs. Le choix est **enregistré en base, sur le profil** (`GET /api/profile/`, `PUT /api/profile/ {"asset_colors"}`, app `backend/profiles`) : il se retrouve sur tous les navigateurs et appareils. Les couleurs sont chargées au démarrage et à chaque connexion ou déconnexion (`lib/profile.js`, puis `applyProfileAssetColors` de `lib/palette.js`), affichées tout de suite à chaque clic, et remises comme avant avec un message si l'enregistrement échoue. « Couleurs par défaut » efface le choix. Les couleurs gardées par le navigateur avant ce changement sont recopiées une fois sur le profil, puis effacées du navigateur.
- **Profil et comptes** : chaque compte a son propre profil (`current_profile` dans `backend/profiles/services.py`) ; il est créé vide avec le compte.
- **Tout le reste** (devises, enveloppes, catégories de Strategy, courbes du patrimoine, simulation, carte, budget) : des nuances de bleu (`BLUES`, de la plus marquée à la plus discrète). `blues(n)` donne `n` nuances bien séparées, la plus marquée pour la plus grosse catégorie ; `BLUE` est le bleu principal, `NAVY` le repère posé sur du bleu (tendance, objectif), `PALE_BLUE` le bleu discret des barres sous une tendance.
- **Clair et sombre** : les bleus, les rouges et l'orange des séries sont dans `lib/theme.js` (`SERIES_COLORS`), chaque couleur claire avec sa **jumelle sombre** au même rang ; toutes atteignent **3:1** sur le fond de leur mode (une forme pleine se voit). En clair elles vont du bleu nuit à un bleu moyen ; en sombre, du bleu très clair (le plus marqué) au bleu moyen. Les graphiques sont construits avec les couleurs claires ; en sombre, `BaseChart.vue` passe l'option par `forMode()` (`lib/palette.js`) : chaque couleur de série claire, où qu'elle soit (séries, légendes, échelles, HTML des infobulles, couleurs renvoyées par une fonction, aplats en `rgba`), devient sa jumelle. Hors ECharts, une pastille ou une barre passe par `seriesColor()` (pont du mois, barres des crédits, légendes de Strategy, anneau commun, Target, Allocation, démos). Un texte posé sur une couleur prend l'encre ou le blanc, celui qui contraste le plus avec la couleur dessinée dans le mode (`textOn` : carte de chaleur de Performance, noms sur les anneaux de Strategy, petits camemberts) ; un texte qui parle d'une série reste en encre, avec une pastille de sa couleur (infobulles). Les teintes des types d'actifs ne changent pas d'un mode à l'autre, sauf le bleu, le rouge et l'orange vifs, qui sont aussi des couleurs de série. Avant : les mêmes couleurs dans les deux modes, avec un bleu nuit à 2,2:1 sur le fond sombre et un bleu pâle à 1,7:1 sur le blanc.
- **Montants négatifs** (baisse d'un mois sur l'autre, sorties d'argent, dettes) : rouge `NEGATIVE`, et orange `NEGATIVE_2` pour un second montant négatif (impôts). Avec le bleu des hausses, ce sont les couleurs du **sens** ; elles ne se croisent pas avec celles des **catégories** (types d'actifs, enveloppes, ETF). Seule exception, l'orange du bitcoin dans « Patrimoine par devise », qui n'a ni montant négatif ni type d'actif.
- **Patrimoine financier et patrimoine d'usage** : le financier en bleu d'accent, l'usage en **jaune**, partout où les deux sont côte à côte (Snapshot, Annual review, Month review, « Financier ou usage » sous le menu de Charts) : `usage` (barre, pastille), `usage-ink` (texte, icône) et `usage-wash` (bouton choisi) de `lib/theme.js`.
- **ETF de comparaison** (Performance) : gris, en pointillés, un tracé par ETF (`BENCHMARK_COLOR`, `BENCHMARK_DASHES`).
- **Zones de la rubrique Macro** : une nuance de bleu et un tracé par zone, les mêmes sur toutes les pages (`ZONE_COLORS`, `ZONE_DASHES` de `lib/macroBoard.js`) ; la légende dessine le trait de chaque courbe.
- « Autres » reste gris (`CONTEXT`), « Non renseigné » gris clair.

### Graphiques sur téléphone

Sous **560 px** de large, `BaseChart.vue` remet chaque graphique en page pour qu'il tienne dans l'écran, sans défilement horizontal (`forWidth` de `lib/phoneLayout.js`, d'après la largeur réelle du graphique, suivie au redimensionnement). Les options de `lib/charts/` restent écrites pour un écran large :

- la **légende du haut** passe sous le graphique, sur une ligne qui défile (flèches), au-dessus du curseur de zoom ; la grille récupère sa place en haut ;
- les **petits graphiques** (Flow : évolution par type d'actif, Tes crédits) s'empilent sur une colonne ;
- un graphique qui le demande (`phone: { horizontal: true, rowHeight }` dans sa spécification) passe en **barres horizontales**, plus haut d'autant de lignes : « Variation par sous-type » de Snapshot ;
- une **grille de taille fixe** est ramenée à la largeur de l'écran : le triangle de Snapshot, qui n'écrit alors que le nom des familles détenues (`trianglePhone`, `phone.option`) ;
- le **diagramme de flux** de Budget resserre sa marge et ses noms ;
- des **barres trop fines** pour leur filet de séparation le perdent (sinon le filet de la couleur du fond les effacerait : 48 mois sur un téléphone).

Plus aucune largeur minimale (`minWidth`), sauf pour les **cartes de chaleur** (corrélations de Volatility, performance mois par mois), des grilles de cases lues comme un tableau : elles défilent sur téléphone, comme les tableaux.

### Installer le site sur un téléphone

Le site s'installe comme une application, sans Play Store ni APK : icône sur l'écran d'accueil, plein écran, page « hors ligne ».

- **Android** : ouvrir le site dans Chrome, menu ⋮ > « Ajouter à l'écran d'accueil » > « Installer ». **iPhone** : dans Safari, Partager > « Sur l'écran d'accueil ». Il faut une adresse en HTTPS.
- **Mises à jour** : celles du site, sans rien réinstaller. Après un changement de nom de domaine, désinstaller puis réinstaller depuis la nouvelle adresse.
- **Manifeste et page hors ligne** : `frontend/scripts/pwa.js`, écrits au build (`manifest.webmanifest`, `offline.html`) par le plugin `installable` de `vite.config.ts`, avec les couleurs de `theme.js` et les textes de `src/i18n` (rubrique `offline`).
- **`frontend/public/sw.js`** : ne garde sur le téléphone que la page hors ligne et le logo, **jamais une page du site ni une donnée du compte**. Il ne touche ni à `/api/` (connexion Google comprise), ni à `/admin/`. Après un changement de `offline.html` ou du logo, augmenter le numéro de `CACHE`.

### Apparence

| Où | Quoi |
|---|---|
| `frontend/src/lib/theme.js` | **Seule source des couleurs du site, en clair et en sombre** (`paper`, `wash`, `ink`, `line`, `accent`, `on-accent`, `danger`, `success`, `warning`…), ombres des graphiques et couleurs des séries par mode (`SERIES_COLORS`, chaque couleur claire avec sa jumelle sombre). Changer une couleur ici change le site, les graphiques et la barre du navigateur |
| `frontend/public/logo.svg` | **Logo** : la rosace, cinq disques pleins en cercle (un par grande classe d'actifs). Là où deux disques se superposent, la droite qui part du centre de la rosace partage la zone, chaque disque garde sa couleur de son côté (chaque disque est coupé à son secteur de 72° par un `clipPath`). Sert d'icône d'onglet et, à gauche du logo-texte, dans l'en-tête et le pied de page. Seul fichier hors `theme.js` à porter ses couleurs (image fixe, pas suivie par le mode sombre) |
| `frontend/public/icons/` | Icônes du site installé, tirées de `logo.svg` : `icon-192.png` et `icon-512.png` (fond transparent), `icon-maskable-512.png` (fond blanc et marge, pour la découpe d'Android), `apple-touch-icon.png` (iPhone). À refaire si le logo change |
| `frontend/public/tutorial/google-drive-access.png` | Capture de l'écran d'autorisation de Google (page Tutorial, étape « Brancher la feuille » ; encadré d'erreur de Connection après `google_drive_denied`) : la case de l'accès aux fichiers Google Drive, décochée au départ, est entourée en rouge. Adresse du compte remplacée par `monmail@gmail.com` : ne jamais y laisser une vraie adresse (dépôt public) |
| Logo-texte | « overfolio » en **Major Mono Display**, écrit en minuscules (un « O » majuscule y a un autre dessin que les autres lettres) (classe `font-logo`), servie par le site via `@fontsource/major-mono-display` (importée dans `main.ts`) : aucun chargement externe |
| `frontend/tailwind.config.js` | Crée une classe Tailwind par couleur de `theme.js` et génère les variables CSS `:root` (clair) et `html.dark` (sombre). Tailles de texte (`text-body`, `text-lead`, `text-h2`, `text-display`), ombres |
| `frontend/vite.config.ts` | Plugin `theme` : injecte la clé du thème (`preferences.js`) et les couleurs de fond de `theme.js` dans `index.html`, et signale au build toute couleur écrite en dur dans `src/lib/` (à faire passer par `palette.js`, ou à commenter « couleur fixe ») |
| `frontend/src/lib/palette.js` | Les couleurs des séries (voir « Couleurs des graphiques » ci-dessous), et `chartInk(mode)` : fond, encres, filets et ombres des graphiques dans un mode, lus dans `theme.js` |
| `frontend/src/lib/echartsThemes.js` | Thèmes ECharts `overfolio-light` et `overfolio-dark`, faits de `chartInk` et enregistrés par `echartsSetup.js`. `BaseChart.vue` prend celui du mode actif ; changer de mode redessine les graphiques avec l'autre |
| `frontend/src/assets/tailwind.css` | Base : focus clavier visible, animations réduites si le système le demande, largeur du contenu. Aucune couleur |
| `frontend/src/components/charts/ChartHeader.vue` | **En-tête de tout cadre qui a une vue Graphique et une vue Tableau** : titre, phrase, et le bouton Graphique / Tableau **toujours en haut à droite du cadre**, même avec un titre long ou sur téléphone (il y est plus petit). Un autre choix propre au graphique (slot `extra`) est à gauche du bouton sur grand écran, sous le titre sinon. Tout nouveau cadre de ce type passe par lui ; la page d'un graphique (`ChartView.vue`) et la frontière avec un actif diversifiant, sans cet en-tête, mettent le bouton au même endroit |
| `frontend/src/composables/useTheme.js` | Mode sombre : suit le réglage du système ; l'interrupteur « Mode sombre » du menu du compte (`components/AccountSettings.vue`) force clair ou sombre et s'en souvient (préférence `theme` de `lib/preferences.js`). Connecté, le choix est aussi enregistré sur le profil (`PUT /api/profile/`) et repris sur les autres appareils (`applyProfileTheme`). `index.html` pose la classe `dark` avant le premier affichage |
| `frontend/src/lib/sample.js` | Données **fictives** de la page d'accueil : la courbe d'exemple (`sampleHistory`). Ce ne sont pas les tiennes |

Accessibilité : lien « Aller au contenu », menu mobile utilisable au clavier (fermeture avec Échap), focus visible, animation de la courbe d'accueil désactivée avec `prefers-reduced-motion`, et chaque graphique a une version tableau.

### Langues

Le site est proposé en **français** (langue par défaut et de secours), **anglais** et **thaï**. Tous les textes sont dans `frontend/src/i18n/`, un fichier par langue, avec exactement les mêmes clés.

**Chargement** : seul le français est dans le fichier principal du site. L'anglais (`en-*.js`, 42 kB gzip) et le thaï (`th-*.js`, 51 kB gzip) sont des fichiers à part, chargés à la demande. `main.ts` attend les textes de la langue de départ avant le premier affichage, et `applyLocale` (`i18n/index.js`) charge ceux d'une nouvelle langue **avant** de basculer : jamais de passage par le français. Gain : le fichier principal passe de 1 567 à 1 187 kB (492 → 400 kB gzip), le worker de simulation de 605 à 225 kB. Dans les tests, `await localeReady()` attend la fin d'un changement de langue.

```
              i18n/index.js                          i18n/fr.json · en.json · th.json
   (liste des langues, langue de départ)              (mêmes clés, un texte chacune)
                     └─────────────────┬───────────────────┘
                                       ▼
          vue-i18n : langue active (lib/language.js : navigateur, profil du compte)
      ┌──────────────────┬─────────────┴──────┬──────────────────────┐
      ▼                  ▼                    ▼                      ▼
composants Vue      routeur              lib/format.js          LanguageSelect.vue
t('nav.charts')     titre de l'onglet    nombres et dates       (menu de l'en-tête)
                                         dans la langue active
```

| Où | Quoi |
|---|---|
| `frontend/src/i18n/index.js` | `LANGUAGES` : code, nom dans la langue elle-même, réglage des nombres et dates (`intl`). Le thaï impose le calendrier grégorien (sinon 2026 s'écrirait 2569). Langue de départ : choix enregistré par le navigateur, sinon celle du navigateur, sinon le français |
| `frontend/src/lib/language.js` | Langue choisie dans le menu du compte (`languageSetting`) : gardée par le navigateur (préférence `locale`) et, pour un compte connecté, sur son profil (`language`) ; `''` = langue du navigateur. La langue active de vue-i18n la suit |
| `frontend/src/i18n/fr.json`, `en.json`, `th.json` | Les textes, rangés par rubrique (`nav`, `footer`, `chartsMenu`, `pages`…). Un texte avec une valeur : `"legal": "© {year} Overfolio…"`, appelé par `t('footer.legal', { year })` |
| `frontend/src/lib/format.js` | Montants, pourcentages et dates dans la langue active. Le « 1er » du mois et l'écriture « 12,5 k€ » ne s'appliquent qu'en français **Variations** : toujours par `formatChange` (pourcentage) et `formatAmountChange` (montant) : signe toujours écrit, vrai signe moins (« − »), une décimale (« +3,0 % »), deux sous 1 % (« −0,12 % »), pas de signe pour un zéro ; l'écart en montant est masqué par Privacy, signe compris |
| `frontend/src/App.vue` | Au changement de langue, la page est réaffichée (`<router-view :key="locale">`) pour que tout soit refait dans la nouvelle langue |
| `frontend/vite.config.ts` | Plugin `langues` : le build s'arrête si une clé existe dans une langue et pas dans une autre, ou si une clé écrite dans le code (`t('…')`, `tList('…')`, `keypath="…"`) n'existe pas |

**Écrire un texte** : jamais de phrase en dur dans un composant ou un graphique. Ajouter la clé dans les **trois** fichiers, puis `{{ t('rubrique.cle') }}` dans le template (`const { t } = useI18n()`), ou `t()` importé de `i18n/index.js` hors composant. Les données de ta feuille (instruments, types d'actifs, colonnes) ne sont pas traduites.

**Ajouter une langue** : une entrée dans `LANGUAGES` et un fichier `<code>.json` avec toutes les clés.

**Couverture** : tout le site est traduit, pages, graphiques (titres, explications, légendes, infobulles, vues tableau, textes pour les lecteurs d'écran), messages d'erreur du serveur, nombres, dates et pourcentages. Restent tels quels : les données de ta feuille, les noms de colonnes et d'onglets, les noms des menus et les messages destinés aux développeurs (console, ligne de commande). Les traductions thaïes sont à faire relire par une personne qui parle thaï.

**Menus** : leurs noms sont toujours en anglais, dans toutes les langues : en-tête et pied de page (Sheet, Charts, Plan, Explore, et Tutorial, Connection, Demo, Admin dans le pied de page), menu de la rubrique Charts (Snapshot, Flow, Performance, Strategy, Budget) et ses onglets (Month review, Annual review, Taxes, Performance, Volatility ; Strategy, Envelopes), menu de la rubrique Plan (Your plan, Projection, Risk, FIRE, Estate) et ses méthodes (Monte Carlo, Scenarios, Bootstrap, Regimes, Macro factors, Stress testing, Backtesting, Parametric), menu d'Explore (Allocation, Macro, Resources) et onglets d'Allocation (Classic, Legends, Compare) et de Macro, menu de la rubrique Sheet (Connection, Monthly copy, Demo, Tutorial), menu de la rubrique Resources (General, Stocks, ETFs & funds, Bonds, Cash & savings, Real estate, Bitcoin, Crypto, Commodities, Private equity, Alternatives, Derivatives, Taxes & envelopes) et, pour le propriétaire, les liens Admin et Visibility du menu du compte, et le menu de la rubrique Visibility (Charts, Plan, Macro, Resources). Ils sont dans `frontend/src/i18n/menu.js` (`MENU_NAMES`), pas dans les fichiers de langue. Tout le reste est traduit, titres des pages compris (« Historique du patrimoine » sous le menu Flow, « Patrimoine aujourd’hui » sous Snapshot…). Une phrase qui renvoie à un menu reprend son nom anglais (« la page Charts »). La mention **Bêta** (clé `nav.beta`, traduite : Bêta, Beta, เบต้า) n'est plus dans l'en-tête : elle est dans les menus de gauche (`components/SectionLayout.vue`), à côté des pages en bêta de Plan (`beta` de `lib/planMenu.js`) et des entrées Macro et Resources d'Explore (`beta` de `lib/explore.js`), et dans les onglets de Charts (`components/PageTabs.vue`), à côté de Taxes (`beta` de `PAGE_TABS`).

**Dans le code** : un graphique déclare son titre, son résumé, son explication et sa source par des getters (`get title() { return t('charts.<nom>.title') }`), lus au moment de l'affichage ; les paragraphes sont des listes (`tList()`). Un texte au pluriel s'écrit « un | plusieurs » et s'appelle `t('cle', { count }, count)`. Un paragraphe qui contient un lien utilise `<i18n-t keypath="…">` avec un emplacement par lien, pour que le lien tombe au bon endroit dans chaque langue.

**Glossaire** : les mêmes mots partout, dans chaque langue.

| Français | Anglais | Thaï |
|---|---|---|
| patrimoine / patrimoine net / patrimoine brut | wealth / net worth / gross assets | ทรัพย์สิน / ทรัพย์สินสุทธิ / ทรัพย์สินรวม |
| actifs / dettes | assets / debts | สินทรัพย์ / หนี้สิน |
| Brut / Net (bouton de Charts) | Gross / Net | รวม / สุทธิ |
| type d'actif | asset type | ประเภทสินทรัพย์ |
| accumulation / consommation (phases de Your plan) | accumulation / consumption | ช่วงสะสม / ช่วงใช้จ่าย |
| enveloppe (de placement) | (investment) envelope | บัญชีลงทุน |
| instrument / placement | instrument / investment | ตราสาร / การลงทุน |
| relevé | record | บันทึก |
| onglet / table | tab / table | แท็บ / ตาราง |
| Tout actualiser / synchroniser | Refresh all / sync | รีเฟรชทั้งหมด / ซิงค์ |
| entrées / sorties / impôts | inflows / outflows / taxes | เงินเข้า / เงินออก / ภาษี |
| versement | contribution | เงินลงทุน |
| plus-value latente / montant investi | unrealized gain / invested amount | กำไรที่ยังไม่รับรู้ / เงินลงทุน |
| impôt estimé / flat tax / barème / tranche / revenu imposable / parts | estimated tax / flat tax / brackets / bracket / taxable income / household shares | ภาษีโดยประมาณ / อัตราคงที่ (flat tax) / ขั้นบันได / ขั้น / เงินได้ที่ต้องเสียภาษี / จำนวนส่วน |
| plafond / date clé / reste à verser | ceiling / key date / left to pay in | เพดาน / วันสำคัญ / เหลืออีก |
| frais de tes placements / frais annuels / taux moyen pondéré | fees on your investments / annual fees / weighted average rate | ค่าธรรมเนียมการลงทุน / ค่าธรรมเนียมรายปี / อัตราเฉลี่ยถ่วงน้ำหนัก |
| revenus de tes placements / dividendes / loyers / intérêts et coupons / rendement en revenus | income from your investments / dividends / rents / interest and coupons / income yield | รายได้จากการลงทุน / เงินปันผล / ค่าเช่า / ดอกเบี้ยและคูปอง / อัตราผลตอบแทนจากรายได้ |
| bilan de l'année / pont de l'année | annual review / where the year's change came from | สรุปประจำปี / การเปลี่ยนแปลงของปีมาจากไหน |
| bilan du mois / effet des prix / autres mouvements | month review / price effect / other movements | สรุปประจำเดือน / ผลจากราคา / การเคลื่อนไหวอื่น |
| objectif / tendance | goal / trend | เป้าหมาย / แนวโน้ม |
| ton plan / enregistré / annuler, annulé / calculé | your plan / saved / undo, undone / calculated | แผนของคุณ / บันทึกแล้ว / เลิกทำ, เลิกทำแล้ว / คำนวณแล้ว |
| intérêts composés / montant projeté / méthode | compound interest / projected amount / method | ดอกเบี้ยทบต้น / มูลค่าที่คาดการณ์ / วิธีการ |
| médiane / trajectoire | median / path | ค่ามัธยฐาน / เส้นทาง |
| Autres / Non renseigné | Others / Not specified | อื่น ๆ / ไม่ระบุ |
| mentions légales / confidentialité / conditions | legal notice / privacy policy / terms | ข้อมูลทางกฎหมาย / นโยบายความเป็นส่วนตัว / ข้อกำหนด |
| Bêta (mention des menus de Plan et d'Explore) | Beta | เบต้า |
| pays / carte du monde | country / world map | ประเทศ / แผนที่โลก |
| Connexion / se connecter / se déconnecter | Sign in / sign in / sign out | เข้าสู่ระบบ / เข้าสู่ระบบ / ออกจากระบบ |
| compte / profil | account / profile | บัญชี / โปรไฟล์ |
| abonnement / essai gratuit / résilier / moyen de paiement | subscription / free trial / cancel / payment method | การสมัครสมาชิก / ทดลองใช้ฟรี / ยกเลิก / วิธีการชำระเงิน |
| sélecteur de fichiers (de Google) / autoriser l'accès | (Google) file picker / allow access | ตัวเลือกไฟล์ (ของ Google) / อนุญาตการเข้าถึง |
| devise / taux de change / taux de la BCE | currency / exchange rate / ECB rate | สกุลเงิน / อัตราแลกเปลี่ยน / อัตรา ECB |
| devise (menu du compte) / valeur d'aujourd'hui / valeur courante | currency / today's value / nominal value | สกุลเงิน / มูลค่าปัจจุบัน / มูลค่าในอนาคต |
| portefeuille modèle / actions / obligations / liquidités | model portfolio / stocks / bonds / cash | พอร์ตการลงทุนต้นแบบ / หุ้น / พันธบัตร / เงินสด |
| simulation de Monte-Carlo / backtesting historique / tests de résistance | Monte Carlo simulation / historical backtesting / stress testing | การจำลองแบบมอนติคาร์โล / การทดสอบย้อนหลัง / การทดสอบภาวะวิกฤต |
| analyse de scénarios / modèles à régimes / facteurs macroéconomiques | scenario analysis / regime-switching models / macroeconomic factors | การวิเคราะห์สถานการณ์ / แบบจำลองสลับสภาวะ / ปัจจัยเศรษฐกิจมหภาค |
| perte maximale (drawdown) / volatilité / bientôt | maximum loss (drawdown) / volatility / soon | การขาดทุนสูงสุด (drawdown) / ความผันผวน / เร็ว ๆ นี้ |
| inflation / croissance / taux à 10 ans / sensibilité / part expliquée / monnaie d'aujourd'hui | inflation / growth / 10-year rate / sensitivity / share explained / today's money | เงินเฟ้อ / การเติบโต / อัตราดอกเบี้ย 10 ปี / ความอ่อนไหว / ส่วนที่อธิบายได้ / เงินของวันนี้ |
| régime / expansion / crise / durée moyenne | regime / expansion / crisis / average length | สภาวะ / ขยายตัว / วิกฤต / ระยะเวลาเฉลี่ย |
| rendement / sécurité / liquidité / barycentre | return / safety / liquidity / center of gravity | ผลตอบแทน / ความปลอดภัย / สภาพคล่อง / จุดศูนย์ถ่วง |
| actif diversifiant / portefeuille tangent / levier / spread de financement / taux d'emprunt | diversifying asset / tangent portfolio / leverage / financing spread / borrowing rate | สินทรัพย์ช่วยกระจายความเสี่ยง / พอร์ตแทนเจนต์ / เลเวอเรจ / ส่วนต่างต้นทุนการกู้ยืม / อัตราการกู้ยืม |
| bootstrap par blocs / taille des blocs / loi normale | block bootstrap / block size / normal distribution | บูตสแตรปแบบบล็อก / ขนาดบล็อก / การแจกแจงปกติ |
| Value-at-Risk / perte moyenne au-delà (CVaR) / frontière efficiente / corrélation | Value-at-Risk / expected loss beyond it (CVaR) / efficient frontier / correlation | Value-at-Risk / การขาดทุนเฉลี่ยที่เกินกว่านั้น (CVaR) / เส้นพรมแดนที่มีประสิทธิภาพ / สหสัมพันธ์ |
| départ / versement mensuel / objectif / scénario pessimiste, central, optimiste | start / monthly contribution / goal / pessimistic, central, optimistic scenario | จุดเริ่มต้น / เงินลงทุนรายเดือน / เป้าหมาย / สถานการณ์แง่ร้าย กลาง แง่ดี |
| crise / choc sur mesure / effet sur le total | crisis / custom shock / effect on the total | วิกฤต / สถานการณ์ช็อกที่คุณกำหนด / ผลต่อทั้งพอร์ต |
| rendement annualisé / rééquilibrage / série historique / approchée | annualized return / rebalancing / historical series / proxy | ผลตอบแทนเฉลี่ยต่อปี (ทบต้น) / ปรับสมดุล / ข้อมูลย้อนหลัง / ใช้ข้อมูลใกล้เคียง |
| investi / gain / retraits | invested / gain / withdrawals | เงินที่ลงทุน / กำไร / เงินที่ถอนออก |
| performance (TWR) / rendement annuel (IRR) / performance cumulée | performance (TWR) / annual return (IRR) / cumulative performance | ผลตอบแทน (TWR) / ผลตอบแทนต่อปี (IRR) / ผลตอบแทนสะสม |
| ratio de Sharpe / taux sans risque | Sharpe ratio / risk-free rate | อัตราส่วนชาร์ป / อัตราผลตอบแทนที่ไม่มีความเสี่ยง |
| propriétaire / membre / bloqué / dernière activité (page Admin) | owner / member / blocked / last activity | เจ้าของ / สมาชิก / ถูกบล็อก / ใช้งานล่าสุด |
| feuille de démo / mode démo / profil / données fictives | demo sheet / demo mode / profile / made-up data | ชีตตัวอย่าง / โหมดสาธิต / โปรไฟล์ / ข้อมูลสมมติ |
| taux directeur / taux au jour le jour / taux à 3 mois / pente de la courbe / courbe inversée / point (de pourcentage) / zone euro | policy rate / overnight rate / 3-month rate / yield curve slope / inverted curve / point / euro area | อัตราดอกเบี้ยนโยบาย / อัตราข้ามคืน / อัตรา 3 เดือน / ความชันของเส้นอัตราผลตอบแทน / เส้นอัตราผลตอบแทนกลับหัว / จุด / ยูโรโซน |
| vieillissement : personnes de 65 ans et plus pour 100 en âge de travailler / poids dans l'économie mondiale / parité de pouvoir d'achat / dette publique | ageing: people aged 65+ per 100 of working age / weight in the world economy / purchasing power parity / government debt | การสูงวัย: ผู้มีอายุ 65+ ต่อวัยทำงาน 100 คน / น้ำหนักในเศรษฐกิจโลก / ความเสมอภาคของอำนาจซื้อ / หนี้สาธารณะ |
| calendrier des banques centrales / décision de taux / nouvelles projections / Réserve fédérale / Banque de Thaïlande | central bank calendar / rate decision / new projections / Federal Reserve / Bank of Thailand | ปฏิทินธนาคารกลาง / การตัดสินใจเรื่องอัตราดอกเบี้ย / การคาดการณ์ใหม่ / ธนาคารกลางสหรัฐ / ธนาคารแห่งประเทศไทย |
| tendance (200 séances) / écart à la moyenne / droite de régression / écart-type (σ) / écart au plus haut / VIX : calme, normal, tendu, panique / ramené à 100 | trend (200 sessions) / gap to the average / regression line / standard deviation (σ) / from the high / VIX: calm, normal, tense, panic / set to 100 | แนวโน้ม (200 วันทำการ) / ส่วนต่างจากค่าเฉลี่ย / เส้นถดถอย / ส่วนเบี่ยงเบนมาตรฐาน (σ) / จากจุดสูงสุด / VIX: สงบ ปกติ ตึงเครียด ตื่นตระหนก / ปรับให้เป็น 100 |
| horloge du cycle / la conjoncture | cycle clock / the economy | นาฬิกาวัฏจักร / ภาวะเศรษฐกิจ |
| indicateur avancé / confiance des entreprises / confiance des ménages / phase du cycle : expansion, ralentissement, contraction, reprise / baromètre de récession | leading indicator / business confidence / consumer confidence / cycle phase: expansion, slowdown, contraction, recovery / recession barometer | ตัวชี้วัดล่วงหน้า / ความเชื่อมั่นภาคธุรกิจ / ความเชื่อมั่นครัวเรือน / ช่วงของวัฏจักร: ขยายตัว ชะลอตัว หดตัว ฟื้นตัว / มาตรวัดภาวะถดถอย |
| chômage / règle de Sahm / croissance du PIB / épargne de précaution | unemployment / Sahm rule / GDP growth / emergency fund | การว่างงาน / กฎของ Sahm / การเติบโตของ GDP / เงินสำรองฉุกเฉิน |
| inflation sous-jacente / taux directeur réel / cible de 2 % / pouvoir d'achat | core inflation / real policy rate / 2% target / purchasing power | เงินเฟ้อพื้นฐาน / อัตราดอกเบี้ยนโยบายที่แท้จริง / เป้าหมาย 2% / อำนาจซื้อ |
| succession / donation / héritier / droits de succession / abattement | estate / gift / heir / inheritance tax / allowance | มรดก / การให้ / ทายาท / ภาษีมรดก / ค่าลดหย่อน |
| usufruit / nue-propriété / pleine propriété | usufruct / bare ownership / full ownership | สิทธิเก็บกิน / กรรมสิทธิ์ที่ไม่มีสิทธิเก็บกิน / กรรมสิทธิ์เต็ม |
| réserve héréditaire / quotité disponible / donation au dernier vivant / notaire | reserved portion / disposable portion / gift to the surviving spouse / notary | ส่วนสงวนของทายาท / ส่วนที่ยกให้ได้อย่างอิสระ / การให้แก่คู่สมรสที่มีชีวิตอยู่ / โนตารี |

## Tests

```bash
# Backend (Django, base PostgreSQL de test créée puis supprimée)
docker compose exec backend python manage.py test

# Frontend (Vitest, sous Node, sans navigateur)
cd frontend && npm test          # une fois
cd frontend && npm run test:watch # relance à chaque modification

# Alertes de la surveillance (promtool, dans l'image de Prometheus)
docker run --rm -v "$PWD/monitoring/prometheus:/p" --entrypoint promtool prom/prometheus:v3.5.0 test rules /p/alerts.test.yml
```

`npm run build` lance aussi les tests du frontend, après le contrôle des types et le build Vite : un test en échec arrête le build, y compris celui de l'image Docker.

**Ce que couvrent les tests du frontend** (`frontend/tests/`) : les calculs de `src/lib/`, des fonctions pures, et le contrat des droits des pages ouvertes aux membres (`memberPages.test.js`, sous happy-dom).

**Contrat des droits** (`backend/core/member_routes.json`) : la liste des routes qu'un compte connecté sans abonnement peut appeler (`member`) et des lectures qui lui restent fermées (`full_only`). Le serveur vérifie qu'il les ouvre et les ferme bien (`core/tests_member_routes.py`), le site que ses pages ouvertes aux membres n'appellent rien d'autre (`memberPages.test.js`). Une nouvelle route utilisée par la rubrique GoogleSheet s'ajoute dans ce fichier, et doit être ouverte aux membres côté serveur (`SignedIn`).

| Fichier | Module | Ce qui est vérifié |
|---|---|---|
| `correlation.test.js` | `lib/charts/correlation.js` | Pearson (1, −1, moins de 6 mois), placements qui bougent ensemble ou en sens contraire, liquidités écartées, ordre par montant |
| `legalPages.test.js` | `views/LegalPage.vue`, `lib/legalPages.js` | Pages légales : ouvertes sans compte, toutes les rubriques, éditeur et hébergeur du serveur, « à compléter » s'il en manque, paragraphes et listes |
| `trendGap.test.js` | `lib/charts/trendGap.js` | Une barre par instrument, enveloppes additionnées, du plus bas au plus haut ; patrimoine d'usage et liquidités écartés ; part couverte ; deux titres de même nom ; message sans cours ; titre trop récent gardé sans barre, deux noms pour un même cours ; droite de régression : écarts en σ, repères, instruments au-delà de 2 σ, historique de moins de 20, 15 et 10 ans |
| `aggregate.test.js` | `lib/aggregate.js` | Montant vide ou illisible compté pour 0, colonnes cherchées sous leur nom canonique, message des colonnes manquantes, groupes négatifs écartés |
| `amounts.test.js` | `lib/amounts.js`, `lib/simulation.js` | Montant négatif dans les actifs compté en dette (net, brut, départ de Monte Carlo), dettes écrites en positif nommées |
| `monthClosings.test.js` | `lib/dates.js` (`closingMonth`, `monthClosings`), `lib/returns.js`, `lib/annualReview.js`, `lib/snapshot.js`, `lib/monthBridge.js`, `lib/flowSummary.js` | Début du mois et de l'année : un relevé du 1er au 15 clôt le mois précédent, aucun relevé perdu tant qu'un mois est libre ; même bilan annuel avec des relevés du 1er, du 5 ou de fin de mois ; même départ sur toutes les pages |
| `dates.test.js` | `lib/dates.js` | Dates ISO, numéros de série Google Sheets (page GoogleSheet), dates impossibles |
| `flowAssets.test.js` | `lib/charts/flowAssets.js`, `lib/assetLines.js`, `components/charts/AssetLinePicker.vue` | Évolution par type d'actif : une courbe par type au départ, sous-types ajoutés (tirets, nuance), prêt retiré du plus gros sous-type, noms en double, choix absent de la feuille, dernière courbe gardée ; petits graphiques de Tes crédits |
| `inoutScale.test.js` | `lib/charts/inout.js` | Entrées, sorties et impôts : hauteur en racine carrée, graduations rondes et espacées, bornes de l'axe, mois sans sortie |
| `bottomBar.test.js` | `components/BottomBar.vue`, `lib/mainMenu.js` | Barre du bas des téléphones : rubriques et compte, rubrique ouverte marquée, panneau du compte (ouverture, Échap, changement de page), visiteur, démo |
| `compare.test.js` | `lib/models.js`, `lib/legends.js`, `views/AllocationComparePage.vue` | Page Compare : écart famille par famille, actions en direct sans ETF ni fonds, part commune, choix d'un portefeuille |
| `legends.test.js` | `lib/legends.js`, `views/AllocationLegendsPage.vue`, `views/ExploreLayout.vue` | Page Legends : lignes en commun sans confusion de symboles, mouvements, sociétés partagées, prochaine échéance, onglets d'Allocation |
| `exploreMenu.test.js` | `lib/explore.js`, `components/PageTabs.vue`, layouts de Macro et de Resources | Menu d'Explore : trois entrées au même niveau, pages de Macro et de Resources en onglets, page active ; Taxes en bêta dans les onglets de Performance |
| `menuIcons.test.js` | `lib/menuIcons.js` | Menus de gauche : une icône par entrée, jamais deux fois la même |
| `chartHeader.test.js` | `components/charts/ChartHeader.vue` | En-tête des cadres : titre, phrase, bouton Graphique / Tableau dans la dernière colonne de la première ligne avec ou sans autre choix, absent quand il n'y a rien à montrer |
| `keyFigures.test.js` | `lib/charts/envelopes.js` (`envelopeFigures`), `lib/charts/volatility.js` (`volatilityFigures`), `lib/strategy.js` (`figures`), `components/KeyFigures.vue` | Chiffres clés : enveloppes (total, part du patrimoine, la plus grosse, écart sur 12 mois, brut ou net, rien sans enveloppe), Volatility (variation pondérée, meilleur et moins bon, période sans départ laissée de côté), Strategy (actions, lignes, premier pays, part hors carte, premier secteur), composant (une case par chiffre, négatif en rouge, rien sans chiffre) |
| `installable.test.js` | `scripts/pwa.js`, `public/sw.js`, `lib/serviceWorker.js` | Site installé sur téléphone : manifeste et taille des icônes, page hors ligne dans les trois langues, rien d'intercepté sous `/api/`, activation en ligne seulement |
| `phoneLayout.test.js` | `lib/phoneLayout.js` (`forWidth`) | Graphiques sur téléphone : rien ne change sur un écran large, légende sous le graphique (et au-dessus du zoom), petits graphiques empilés, barres couchées et arrondis tournés, triangle ramené à la largeur, flux resserré, filet retiré des barres trop fines ; seule la carte de chaleur des corrélations garde une largeur minimale |
| `seriesModes.test.js` | `lib/theme.js` (`SERIES_COLORS`), `lib/palette.js` (`forMode`, `seriesColor`, `seriesText`, `textOn`, `familyShade`) | Couleurs des séries par mode : une jumelle sombre par couleur claire, 3:1 au moins sur le fond de chaque mode, plus de bleu à 1,7:1 ni à 2,2:1 ; conversion vers le sombre partout (séries, données, échelles, aplats en rgba, HTML des infobulles), rien en clair, option d'origine intacte, autres couleurs laissées ; texte sur une couleur : le plus contrasté des deux ; nuances des sous-types (la première est la couleur du type, plus foncée d'abord, jumelle sombre nuancée de la même façon) |
| `senseColors.test.js` | `lib/palette.js`, `lib/charts/returns.js` (`comparisonChart`) | Couleurs du sens et des catégories : aucun type habituel ni inconnu ne prend d'office le rouge ou l'orange, couleurs par défaut toutes différentes et parmi les teintes proposées, une couleur choisie reste (même rouge), ETF en gris avec un tracé chacun, légende qui dessine le trait |
| `chartAssets.test.js` | `lib/chartAssets.js`, `lib/assetPrices.js`, `lib/charts/flowCurrency.js` | Actifs de « Patrimoine par devise » : quantité = patrimoine ÷ dernier prix connu, prix absent ou trop vieux, courbe à la hauteur de la barre du premier mois, noms qui ne se recouvrent pas, quantités masquées par Privacy, choix du profil, prix demandés une seule fois, erreur du serveur, ligne du bas |
| `benchmarks.test.js` | `lib/benchmarks.js` | ETF de comparaison : choix enregistré (inconnus et doublons écartés, MSCI World par défaut), dernier cours connu à chaque relevé, ETF plus récent que la période, aucun cours |
| `flowWealth.test.js` | `lib/flowWealth.js`, `lib/returns.js` (`scopeFlows`), `lib/simulation.js` | Colonne « Patrimoine » de `inout` : libellés reconnus, case vide financière, colonne absente ou vide ; versements de chaque patrimoine, avant la première ligne de `inout`, prêt de l'usage qui n'est plus un gain ; versement de Plan sans l'usage ; choix du graphique de Flow, part de chaque patrimoine dans les bilans et les chiffres clés |
| `flowSummary.test.js` | `lib/flowSummary.js` | Chiffres clés de Flow : mêmes chiffres que Performance sur toute la période, départ d'une année au relevé qui clôt celle d'avant, sans `inout`, sans relevés |
| `flowOrder.test.js` | `lib/charts/index.js`, `lib/charts/flowCurrency.js` | Ordre de Flow (« Patrimoine et tendance » d'abord, « Patrimoine par devise » juste après) ; « Patrimoine par devise » remplacé par une phrase avec une seule devise et aucun actif, choix des devises et des actifs gardé |
| `credits.test.js` | `lib/charts/flowDebts.js` | Tes crédits : affichés en brut comme en net, un graphique par prêt, capital restant dû au dernier mois, sans crédit |
| `funds.test.js` | `lib/funds.js`, `lib/strategy.js` | ETF de Strategy : indice reconnu par le nom (pas une variante), le ticker ou la colonne Index ; secteurs et pays dans la langue du site, regroupés avec ceux de la feuille ; MSCI World réparti par pays, secteur et sur la carte ; « ETF indiciel » sur Moat ; composition pas encore chargée signalée |
| `envelopeAreas.test.js` | `lib/charts/envelopes.js` | Zones par enveloppe : ETF réparti selon son indice (la France regroupe l'action et la part de l'ETF), pays regroupés, sans composition la colonne `Area` |
| `returns.test.js` | `lib/returns.js` | Page Performance : patrimoine net de `history` (objectifs écartés, dernier relevé du mois, positions actuelles à leur date, patrimoine financier ou d'usage avec le prêt qui suit son bien, choix proposé seulement avec les deux), versements de `inout`, mensualité de prêt (intérêts = coût), début de période, XIRR, TWR indépendant des versements, Dietz modifiée, perte maximale et retour au sommet, volatilité et Sharpe à partir de 6 rendements, années incomplètes ; financier seul : achats et ventes lus dans les lignes (parts achetées au cours du relevé, livret sans quantité, ligne nouvelle ou vendue), performance égale à celle du cours quels que soient les versements, rien sans colonne Quantity ni pour tout le patrimoine |
| `budgetSavings.test.js` | `lib/budgetSavings.js` | Budget : blocs d'épargne reconnus par leur nom, revenus, épargne sans double compte, liquidités de portfolio, mois couverts |
| `memberPages.test.js` | `App.vue`, routeur, rubrique GoogleSheet | **Contrat des droits** : le site entier est monté (happy-dom, `@vue/test-utils`) avec un compte membre et un faux serveur ; GoogleSheet (Connection, Tutorial, Demo) et `/abonnement` s'ouvrent sans renvoi, et chaque requête est une route « member » de `backend/core/member_routes.json`. Sauté dans l'image Docker du frontend (fichier hors contexte) |
| `language.test.js` | `lib/language.js` | Langue du profil d'un compte connecté appliquée, vide = langue du navigateur, profil du site ignoré pour un visiteur, langue inconnue refusée |
| `formatChange.test.js` | `lib/format.js` | Écriture des variations : une décimale, deux sous 1 %, signe moins, zéro sans signe, écart en montant masqué par Privacy |
| `creditDetails.test.js` | `lib/credits.js` | Détail des prêts : taux en % ou en fraction, mensualité constante, remboursement mois par mois (et mensualité trop faible), mois restants, fin ou mensualité déduites, mensualité qui contredit la date de fin ou ne rembourse jamais, prêt sans détail, sans colonne de détail |
| `fees.test.js` | `lib/fees.js`, `lib/annualReview.js` (`dates`) | Frais de l'année : colonne en % ou en fractions (format pourcentage), taux par instrument et enveloppe, par instrument, par ticker (portfolio avant stock, taux impossibles écartés), relevés de la période, frais au prorata du temps, lignes sans frais laissées de côté, plus gros frais d'abord, taux moyen pondéré, colonne `Fees` de history d'abord ; rien sans taux ni relevés |
| `income.test.js` | `lib/income.js`, `lib/charts/income.js` | Revenus de l'année : type lu dans la colonne Type (majuscules, accents, thaï, autres), lignes sans date ou sans montant écartées, source (instrument, sinon enveloppe), total, année d'avant, par type, mois, sources, rendement ; sans revenu avant, sans base, sans colonne ; graphique empilé de douze mois (coins du segment du haut), une couleur par type présent, sans légende sur téléphone |
| `envelopeAccounts.test.js` | `lib/envelopeAccounts.js` | Plafonds et dates clés : type lu dans le nom ou la colonne Type, années pleines et ajout d'années (29 février), plafond connu et reste à verser, date clé atteinte ou à venir, plafond de la feuille avant celui du site, versements absents, conversion des plafonds, rien sans onglet ni colonne Envelope |
| `unrealized.test.js` | `lib/unrealized.js` | Plus-values latentes : chaque ligne face à son montant investi (lignes identiques additionnées), regroupement par enveloppe, total, dettes et lignes sans montant investi écartées, part des actifs couverte ; rien sans colonne `Invested` |
| `monthReviewAlerts.test.js` | `lib/monthReviewAlerts.js`, `components/MonthReviewAlerts.vue` | Alertes de Month review : rien un mois ordinaire ; relevé manquant, ligne suspecte, versement oublié (pas pour le mois en cours), prix figé, sous-type agité, plus haut signalé une seule fois, pire et meilleur mois, palier ; phrases, lien vers Sheet et liste des contrôles |
| `monthReview.test.js` | `lib/monthReview.js`, `lib/annualReview.js` (`periodReview`), onglets de Performance, `lib/pdfExport.js` | Month review : mois proposés et mois ouvert, mois en cours, relevé manquant ; même variation nette à chaque niveau (financier et usage, sous-types, tickers), enveloppes d'un ticker additionnées, effet du prix et reste, sous-types de même nom ; ce qui a aidé ou pesé, achats et ventes ; gain partagé entre prix et reste, sans `inout` ; rang du mois ; onglet et page du PDF |
| `annualReview.test.js` | `lib/annualReview.js`, menu de Charts, `lib/pdfExport.js` | Annual review : années proposées, départ et arrivée de l'année, net, brut et financier (résidence et prêt écartés, objectif ignoré), versements, retraits et impôts séparés, gain, barres du pont, performance ; sans `inout`, sans départ, année en cours (positions actuelles) ; entrée de menu après Performance et page dans le PDF |
| `taxRules.test.js` | `lib/taxes/rules.js`, `lib/taxSettings.js` | Taxes : barème, décote, demi-parts plafonnées, 10 % ou frais réels, revenu imposable ; réglages valables |
| `taxSales.test.js` | `lib/taxes/sales.js` | Taxes : ventes repérées, prix d'achat connu ou encadré, cours rejetés, divisions de titres, cryptos, transferts, échanges, enveloppes sans impôt |
| `taxEstimate.test.js` | `lib/taxes/estimate.js` | Taxes : flat tax ou barème, seuil des cryptos, pertes, total et reste à payer, dividendes, impôt latent par enveloppe |
| `freedomMonths.test.js` | `lib/freedomMonths.js` | Annual review : hausse du patrimoine financier en mois de dépenses, dont le gain ; sans dépenses ou sans hausse |
| `annualNotes.test.js` | `lib/annualNotes.js` | Décisions pour l'année suivante : une note par année sans note vide, notes non valables refusées, enregistrement sur le profil (ajout, autre année, note vidée retirée), réglage du profil |
| `pagePdf.test.js` | `lib/pdfExport.js` (`exportPage`) | PDF d'une page seule : la page affichée est photographiée sans être rechargée, un PDF d'une page au nom donné, état de l'export remis à zéro |
| `lifeCharts.test.js` | `lib/charts/lifeWealth.js`, `lib/charts/targetGrowth.js` | Your plan : les deux graphiques de la vie du plan ont les mêmes années et les mêmes marges |
| `lifePlan.test.js` | `lib/lifePlan.js`, `lib/target.js`, `lib/plan.js`, `lib/planSheet.js` | Plan sur toute la vie : années et phases, pension versée dès la retraite, besoin moins la pension pris selon le poids des actifs, épuisement et dépense tenable, monnaie courante, parts des versements, marchés mauvais sur les mêmes mois |
| `market.test.js` | `lib/market.js`, `lib/planSheet.js` | Hypothèses de marché : valeurs proposées, sous-types, moyenne par la cible ou tes montants, valeurs refusées, rendement et hypothèses donnés au plan |
| `monteCarloSettings.test.js` | `lib/monteCarloSettings.js` | Réglages de Monte Carlo : hypothèses proposées par type d'actif, réglages retenus par le navigateur repris, mêmes paramètres et même chance d'une page à l'autre, objectif du profil proposé d'abord |
| `monthBridge.test.js` | `lib/monthBridge.js` | Pont du mois : même départ que « Ce mois-ci », versements et gain séparés, lignes de `inout` jusqu'à la date des positions, sans `inout`, position des barres |
| `usageWealth.test.js` | `lib/usageWealth.js`, `wealthAt` de `lib/annualReview.js` | Patrimoine d'usage : liste par défaut, noms sans doublon, financier et usage en brut et en net (prêt de la résidence), rien de coché (seul depreciating, sauf choisi en financier), portfolio sans l'usage, sous-types de portfolio, cocher et décocher ; lignes qui suivent le bien (prêt, plus-value et crédit de la voiture rangés sous « euro » dans le compte du bien, pas le livret), ancien relevé sans `Sub Asset` reconnu d'après les suivants, sous-type large (« euro ») limité au type d'actif de ses enveloppes, enveloppe vide |
| `fire.test.js` | `lib/fire.js` | Rendement réel et valeurs par défaut |
| `firePensions.test.js` | `lib/firePensions.js` | Your plan, carte Retraite : âges remplis, mois décalés, cumul touché (rien avant le départ, puis chaque mois), placé = touché sans rendement, âge où le départ tardif rattrape le plus jeune, rattrapage plus tardif avec placement ; graphique sans les âges décochés, chaque âge gardant sa couleur |
| `estate.test.js` | `lib/estate.js`, `lib/estateRules.js`, `lib/estateSettings.js` | Plan > Estate : règle en discussion ou datée appliquée seulement quand il le faut ; barème en ligne directe (100 000 € taxables → 18 194,35 € ; 400 000 € à un enfant unique → 58 194,35 € ; 45 % tout en haut) ; réserve, usufruit selon l'âge, options du conjoint, parts selon la famille ; 600 000 € entre 4 enfants, conjoint en usufruit, résidence principale, handicap, rien à transmettre, droits selon le nombre d'enfants ; réglages (part, âges, mineurs), résidence nette de son prêt, schéma des réglages |
| `estatePage.test.js` | `views/EstatePage.vue`, `composables/usePlanFlows.js` | Plan > Estate : l'année du décès estimé et le patrimoine prévu alors, ceux de Your plan ; argent épuisé avant ; année de naissance ou dépenses à indiquer |
| `estateAssets.test.js` | `lib/estateAssets.js`, `lib/estate.js` | Plan > Estate : régime par défaut (assurance vie, résidence, succession), lignes regroupées (le prêt de la maison avec la maison), régime choisi, totaux (ta part, l'assurance vie en entier, par contrat) ; bénéficiaires d'un contrat ; assurance vie avant 70 ans (152 500 €, 20 %, 31,25 % au-delà de 700 000 €), conjoint exonéré, primes après 70 ans (30 500 € puis dans la part taxée) ; pacte Dutreil (75 %) ; droits répartis par ligne (au prorata, somme égale au total) |
| `estateGifts.test.js` | `lib/estateGifts.js`, `lib/estate.js` | Plan > Estate : bénéficiaires (enfants puis petits-enfants), retirer quelqu'un renumérote ses donations ; disponible aujourd'hui (abattement, don familial, logement tant qu'il est en vigueur), petit-enfant mineur (ni don familial ni logement), donateur de 80 ans ou plus, donation de moins de 15 ans puis recharge, abattement pris (sans les dons exonérés) ; calendrier (aujourd'hui, majorité, recharges, plus de don familial à 90 ans, dans la limite du budget), nue-propriété, comparaison avec le décès (droits en moins, abattement pris au décès) |
| `estateRisks.test.js` | `lib/estateRisks.js`, `lib/estateRules.js` | Plan > Estate : voyants (liquidité, indivision, concentration, cryptos), un seul enfant, accès aux cryptos noté, état des démarches (manquante, à revoir, faite), testament en PACS, clause avec de l'assurance vie, donation au dernier vivant ; règles en discussion listées et appliquées seulement si on le demande (assurance vie, don familial) |
| `estateDossier.test.js` | `lib/estateSettings.js`, `lib/estateAssets.js` | Plan > Estate : un texte qui ressemble à un secret (phrase de récupération, clé) n'est jamais gardé, une phrase ordinaire et des coordonnées le sont ; interlocuteurs ; lignes regroupées par enveloppe |
| `estateCountries.test.js` | `lib/estate/countries/` | Plan > Estate : pays connus, droits en France (ceux de la succession), Thaïlande (5 % au-delà de 100 millions de bahts, conjoint exonéré, partenaire à 10 %), qui taxe selon où vit chacun |
| `estateStructures.test.js` | `lib/estateStructures.js` | Plan > Estate : nue-propriété des parts (usufruit selon l'âge, droits de donation, succession sans les parts et sans l'abattement pris, droits économisés), sans enfant, âge ou montant, années que l'économie paie |
| `estateDurability.test.js` | `lib/estateDurability.js` | Plan > Estate : deux générations (droits qui s'ajoutent), rendement réel nécessaire (sans rendement, annuité, hors d'atteinte), niveau de vie de chaque enfant (durée jusqu'à 90 ans, années couvertes, simulation entre 0 et 1) |
| `plan.test.js` | `lib/plan.js`, `lib/planSheet.js`, `lib/planLegacy.js` | Ton plan : priorité de tes valeurs sur celles de la feuille puis sur les valeurs par défaut, objectif au début de la phase Consommation (versements arrêtés, retraits avant la retraite, phase déjà commencée), départ en patrimoine financier net, anciens réglages de FIRE et de Target lus en secours, monnaie courante |
| `planHistory.test.js` | `lib/planHistory.js` | Annuler un changement du plan : un à la fois, un geste sur deux réglages, curseur déplacé, changement ou annulation refusés, barre fermée, carte concernée |
| `planForm.test.js` | `components/plan/PlanForm.vue`, `PlanSummary.vue`, `PlanUndo.vue`, `composables/usePlan.js`, `composables/useExpenses.js` | Your plan et synthèse : un seul champ par information, résultat sous les champs, pages qui les utilisent, modification valable partout, enregistrée puis annulée, champ calculé, réglages de simulation et dépenses |
| `goal.test.js` | `lib/goal.js` | Ce que tu as réglé dans ton plan : valeurs valables et bornes, devise des montants, objectif d'autrefois ignoré |
| `goalTargetFlow.test.js` | `lib/charts/flowTrend.js` | « Patrimoine et tendance » trace les objectifs de `history` et celui de ton plan ; bornes de l'axe du temps |
| `monthAlerts.test.js` | `lib/monthAlerts.js`, `lib/alertsSeen.js`, `components/MonthReviewAlerts.vue` | Alertes du mois : rien à signaler, rien d'antérieur au mois, ligne oubliée, sous-type qui fait le mois ; « Vu » masque, revient si l'alerte s'aggrave ou le mois suivant |
| `priceMoves.test.js` | `lib/priceMoves.js` | Mouvement inhabituel par rapport aux mois d'avant (achat, division de titres, effet trop petit, moins de 6 mois, départ jamais estimé), baisse depuis le plus haut de 12 mois, indice de prix d'un groupe |
| `recordCompare.test.js` | `lib/recordCompare.js` | Argent mis et gain de chaque ligne depuis le relevé, lignes suspectes : disparue, apparue, qui saute, prix aberrant ; vente, virement et versement noté ne le sont pas |
| `notesPage.test.js` | `lib/amounts.js` | Notes d'une page de plusieurs graphiques : écrites une fois par la page, la carte garde les siennes (dettes) |
| `privacy.test.js` | `lib/privacy.js`, `lib/format.js` | Bouton Privacy : montants et axes masqués (symbole gardé, signe retiré, zéro visible), pourcentages et données fictives intacts, retour aux montants ; profil d'un compte connecté suivi, pas celui du site pour un visiteur |
| `triangle.test.js` | `lib/charts/triangle.js` | Familles dans le triangle (parts qui font 1), rangement des lignes (PER, SCPI, obligations court et long terme, or, véhicules écartés), barycentre pondéré par les montants, brut et net (dettes déduites par famille, famille négative écartée), aucun montant dans le modèle |
| `assetRing.test.js` | `lib/snapshot.js` (`assetRing`), `lib/charts/assetDonut.js` (`ringLegend`), `components/AssetRing.vue` | Anneau commun : Allocation reçoit exactement l'anneau de Snapshot (parts, total, infobulle, liste) en brut et en net, type négatif écarté et relevé, rien sans table ni montant positif, liste du plus gros au plus petit, liste masquable (Target) |
| `snapshot.test.js` | `lib/snapshot.js` | Page Snapshot en brut et en net : totaux, parts, vue Tableau (total du type puis positions, prêt négatif en net), variations sur l'année, le mois, 24 h (et son détail : prix des placements cotés, le reste), `history` absente ; anneau par sous-type (couleur du type pour le plus gros, nuances ensuite, homonymes précisés, type sous le nom, prêt retiré du bien de sa même enveloppe en net, dette d'un bien rangée sous un sous-type qui a aussi des actifs (plus-value) comptée avec le bien par le compte commun, en net comme en brut, livret d'un autre type à part, total égal à l'anneau par type, sans colonne Sub Asset : pas de choix) |
| `usageRings.test.js` | `lib/usageRings.js` | Snapshot, financier et usage : montants, parts du total et un anneau par type d'actif pour chacun en net ; par sous-type, la maison nette de ses prêts (même compte) côté usage, ETF et actions séparés côté financier ; maison entière en brut ; rien de coché (pas d'anneau d'usage) ; usage négatif sans part ni anneau ; sans `Sub Asset` |
| `usageTable.test.js` | `lib/usageTable.js`, paires de `lib/usageWealth.js` | Choix par paire (une paire ne touche que son type d'actif, un sous-type seul tous), remplacement d'un sous-type seul par ses paires, tableau type d'actif puis sous-type (chaque sous-type sur sa ligne, dettes et plus-value qui suivent leur bien et le disent, ordre des montants), bien repassé en financier (ses dettes aussi), type mixte, sous-type qui suit un autre du même compte puis détaché par un choix en financier (marque « ! », retirée en le remettant en usage), sous-type en partie rattaché (mixte, montants), remarque sur un choix inhabituel, montants bruts ; ticker (devise ou vide : pas de cotation ; real estate sans cotation d'usage par défaut, SCPI financière ; choix explicite avant le ticker dans les deux sens ; deux sous-types choisis du même compte, l'un sorti en un clic ; sans colonne Ticker, pas de règle) ; depreciating d'usage par défaut, et sorti en le mettant en financier |
| `usageMenuSettings.test.js` | `components/UsageMenuSettings.vue` | « Financier ou usage » sous le menu de Charts : deux boutons par type d'actif et par sous-type (résidence et prêt qui la suit en usage, livret et ETF en financier), montants et barre en tête, remarque dépliée et triangle, mettre un sous-type en financier le détache, un type d'actif choisit pour ses sous-types, type partagé sans bouton allumé, montants nets sur Performance, ouvert par un lien vers `#patrimoine-usage` |
| `target.test.js` | `lib/target.js` | Ta cible : bases types et classes ; depreciating écarté s'il n'est pas détenu ; montants cibles (somme finale = aujourd'hui + versements, cible % × somme finale, différences dont la somme vaut les versements, retraits déduits) ; intérêt composé moyen (projection mois par mois, même somme que Scenarios, première et dernière lignes, sans taux, même somme finale pour le montant visé, et la projection) ; libellés et écarts en points ; financier, usage et total d'aujourd'hui et de l'année visée (`wealthSides` : usage gardé à sa valeur d'aujourd'hui ou montant visé, usage négatif, pas de cible) ; patrimoine d'usage visé (`usageGoal` : montants en monnaie d'aujourd'hui, sinon ceux d'aujourd'hui, ajustés de l'inflation à l'année cible ; sans inflation, la valeur d'aujourd'hui) |
| `backtest.test.js` | `lib/backtestData.js`, `lib/backtest.js` | Backtesting : aucune année manquante et séries recomposées égales aux valeurs cumulées publiées par Damodaran ; chaque classe d'Allocation a sa série ; part sans série retirée, cible incomplète refusée ; 60/40 de 2008, krach de 1929 (creux 1932, retour au plus haut fin 1936), perte pas encore effacée ; période ramenée aux années disponibles ; répartition d'aujourd'hui en brut et en net (classe négative comptée pour 0) |
| `macroBoard.test.js` | `lib/macroBoard.js`, `lib/charts/macroBoard.js` | Rubrique Macro : dernier point, valeur d'une période, décalage de mois ; moyenne des dernières valeurs, zone d'une devise, années pour doubler les prix ; règle de Sahm (première valeur, saut du chômage au-dessus du seuil, mois manquant) ; phase du cycle (quatre phases, stable compte comme une hausse) ; baromètre (signaux allumés, inconnus, niveau) ; traînée de l'horloge, dernier mouvement d'un taux, changement de phase ; repères d'un marché (un an, tendance, plus haut, place sur un an), humeur et historique du VIX, courbes ramenées à 100 ; tes actions par case (ETF réparti selon son indice, liquidités écartées), poids dans le PIB mondial (dernière année complète, zone euro sans la France), population d'une année ; calendrier (dates triées, banques connues, prochaine décision sans la réunion sans décision, jours restants, groupes par mois, calendrier périmé) ; variation sur un an (absente sans la valeur d'il y a douze mois) ; écart entre deux séries sur les périodes communes ; début de la période affichée ; écriture des taux, des écarts en points et des trimestres ; une couleur et un tracé par zone ; courbes alignées sur les mêmes périodes, trait à 0, repère (cible de 2 %), axe sous 0, axe d'un indice sans 0 ; horloge du cycle (gros point, croix, quarts, axes symétriques) ; tableau, la période la plus récente en premier, en % ou en points |
| `macro.test.js` | `lib/macroData.js`, `lib/macro.js` | Macro factors : années sans trou, valeurs connues (inflation de 1974, 1980, 2022, récessions, taux de fin 2020) ; obligations sensibles aux taux et bien expliquées, or et immobilier liés à l'inflation ; VAR stable ; Cholesky ; sensibilité pondérée ; huit situations ; tirages reproductibles, monnaie d'aujourd'hui sous la monnaie courante |
| `regimes.test.js` | `lib/regimes.js` | Regimes : expansion de moyenne la plus forte, crise négative ; 1929-1932, 1974, 2002 et 2008 classées en crise ; vraisemblance proche du découpage sans crise ; durée et part du temps ; probabilités de somme 1 ; 60/40 moins bon en crise ; tirages reproductibles ; groupes de temps en crise |
| `bootstrap.test.js` | `lib/bootstrap.js` | Bootstrap : blocs d'années consécutives et circulaires, dernier bloc coupé ; rendements historiques du portefeuille ; résultats reproductibles, centiles ordonnés, chance entre 0 et 1 ; loi normale de mêmes moyenne et volatilité |
| `connectionStepsMenu.test.js` | `components/ConnectionSteps.vue` | « Ta feuille vers Overfolio » se replie : ouvert sur grand écran, replié sur petit écran, état gardé dans le titre, choix retenu par le navigateur |
| `connectionSteps.test.js` | `lib/connectionSteps.js` | Étapes de la connexion : rien d'enregistré, feuille enregistrée sans lecture, tout fait, réglages changés après la lecture, onglet pas encore en base, autre mode choisi, nom du fichier Excel ; chargement d'un jour d'avant (plus à jour, date du plus ancien onglet), autre feuille avant « pas à jour », même jour du calendrier |
| `diversifier.test.js` | `lib/diversifier.js` | Chaque série détenue est un actif (pas d'obligations ajoutées), actif ajouté déjà détenu qui reprend sa part, portefeuille tel quel, une corrélation préremplie par actif (historique ou hypothèse), meilleur Sharpe avec l'actif ≥ sans lui ≥ portefeuille tel quel, corrélations impossibles signalées, levier et repères ; 10 dernières années : bitcoin en rendements logarithmiques, seulement si chaque année est couverte, cryptos comptées comme du bitcoin |
| `parametric.test.js` | `lib/parametric.js` | Parametric : moyenne et écart type de chaque série, corrélations symétriques ; VaR et CVaR (formules, un mois, gain sans perte) ; frontière aux poids positifs de somme 1, rendement visé atteint, variance minimale imbattable par 500 répartitions au hasard, courbe croissante ; 60/40 face à la frontière |
| `scenarios.test.js` | `lib/projection.js`, `lib/scenarios.js` | Projection mois par mois (rendement réparti sur l'année, versement en fin de mois, dernier mois, objectif atteint, jamais sous zéro), centiles et chance d'atteindre l'objectif ; rendements annualisés et périodes glissantes ; durée des périodes comparées ; pessimiste ≤ central ≤ optimiste ; rendement du portefeuille d'après ses propres périodes, classe modifiée à la main ; trois projections à rendement fixe |
| `stress.test.js` | `lib/stress.js` | Stress testing : baisse publiée du S&P 500 retrouvée pour chaque crise, dates dans l'ordre et couvertes par les données ; rendement annuel au prorata des jours (année entière, moitié d'année, à cheval sur deux ans) ; petites capitalisations sur les actions ; 60/40 égal à son repère ; montants ligne par ligne ; part sans historique écartée ; choc sur mesure borné, case vide |
| `withdrawals.test.js` | `lib/withdrawals.js` | Monte Carlo après l'objectif, sans hasard : montant fixe qui tient ou non, part du capital jamais à zéro, garde-fous, revenus en monnaie d'aujourd'hui, accumulation puis retraits sur le seul capital placé, taux sûr (1/30 sur 30 ans sans rendement) ; avec hasard : reproductible, centiles ordonnés, risque de séquence, capital de départ indépendant de la durée |
| `simulation.test.js` | `lib/simulation.js` | Monte Carlo : mêmes résultats avec la même graine, centiles ordonnés, rendement moyen égal à `mu`, cas sans hasard (versements, dette, frais, objectif, retrait entier quand un placement est vide, ruine) |
| `echartsThemes.test.js` | `lib/echartsThemes.js`, `chartInk` | Thèmes clair et sombre faits des couleurs de `theme.js` ; aucune couleur claire dans le thème sombre |
| `api.test.js` | `lib/api.js` | Les pages demandent les lignes lues par le serveur sans paramètre ; GoogleSheet demande `values=raw` ; feuilles de démo : mêmes paramètres sous `/api/demo/<profil>/data/` ; une réponse 401 `login_required` ou 403 `email_not_allowed` renvoie vers `/newpage` ; 402 `subscription_required` renvoie vers `/abonnement` |
| `resources.test.js` | `lib/resources.js` | Rubrique Resources : identifiants uniques, actifs, formats, niveaux et langues connus ; liens en https sans paramètre d'affiliation ; description de chaque ressource et textes de chaque actif dans les trois langues ; ordre des sections, sous-parties d'Alternatives, filtres |
| `visitorPages.test.js` | `App.vue`, routeur, Tutorial, Demo, Charts en démo | **Contrat des droits**, sans compte : ces pages s'ouvrent sans renvoi et n'appellent que les routes `visitor` de `backend/core/member_routes.json` ; Connection mène à la connexion |
| `access.test.js` | `lib/access.js` | Garde du routeur : pages publiques, membres (GoogleSheet, Tutorial, Demo, abonnement ; Charts en mode démo), accès complet ; démo en cours : Plan et Explore (Allocation, Macro, Resources) fermés à tout compte connecté (page Demo avec `?locked=`), Charts, GoogleSheet et Visibility ouverts, connexion demandée à un visiteur pour tout Explore ; retour sur la page demandée |
| `chartsMenu.test.js` | `lib/charts/index.js`, `lib/chartCatalog.js`, `lib/pdfExport.js` | Charts s'ouvre sur Snapshot : Snapshot en tête du menu, de Visibility et du PDF ; PDF pendant la démo sans Plan, Macro ni Resources |
| `chartCatalog.test.js` | `lib/chartCatalog.js`, `lib/planMenu.js` | Graphiques de Visibility : identifiants uniques, une carte par méthode de Plan dans l'ordre du menu, identifiants d'avant la réunion de Simulation et de Models gardés ; chaque graphique du site est dans Visibility (compte par composant : en ajouter un sans interrupteur fait échouer le test) |
| `demo.test.js` | `lib/demo.js` | Mode démo : profils connus seulement ; Charts seul passe en démo ; page conseillée ; choix gardé par le navigateur puis effacé en quittant |
| `sheetTutorial.test.js` | `lib/sheetTutorial.js` | Tutorial : lien de copie du modèle (Google Sheets seulement, sur le compte connecté) ; les sept onglets, portfolio seul indispensable ; colonnes connues et exemples complets ; menus cités existants ; chaque onglet et chaque colonne expliqués en français, anglais et thaï |
| `subscription.test.js` | `lib/subscription.js` | Page `/abonnement` : situation selon l'abonnement (essai, actif, résilié, paiement refusé, accès gratuit, membre) ; seules les adresses de Stripe en https sont suivies ; attente de l'activation (accès ouvert, abandon, page quittée) ; résiliation proposée seulement pour un abonnement en cours, attente de son enregistrement |
| `redirects.test.js` | `router/legacyPaths.js`, `scripts/redirects.js` | Chaque ancienne adresse mène à une page ou un graphique qui existe (ou à la page qui l'a remplacé : variation mensuelle → Performance ; Simulation et Models → Plan), en une seule redirection ; périodes de Volatility gardées ; redirections nginx à jour |
| `recordRows.test.js` | `lib/charts/flowData.js` (`recordRows`, `monthlyRows`), `lib/returns.js`, `lib/snapshot.js`, `lib/annualReview.js` | Relevé étalé sur plusieurs jours, même à cheval sur deux mois : entier sur Performance, Snapshot et Annual review ; ligne corrigée le lendemain comptée une fois ; deux relevés complets proches et positions actuelles jamais mélangés |
| `lineKeys.test.js` | `lib/lineKeys.js`, `lib/charts/volatility.js`, `lib/charts/subAssetPerformance.js`, `lib/snapshot.js` (`dayBreakdown`) | Deux ETF de même nom dans la même enveloppe : chacun sa variation, même après un achat ; ETF remplacé par un autre ; anciens relevés et prix gardés sans ticker encore reliés |
| `splits.test.js` | `lib/splits.js`, `lib/returns.js`, `lib/charts/volatility.js`, `lib/charts/correlation.js`, `lib/snapshot.js` (`dayBreakdown`) | Division par 10, regroupement, parts fractionnées ; un achat, une vente ou une chute restent ce qu'ils sont ; performance, prix, corrélations et 24 h inchangés par une division |
| `flow.test.js` | Graphiques de Flow, `columnNames`, `currencyColumn`, `monthsOf`, `filterByMonths`, `monthlyRows`, `selectedCurrencies` | Graphiques construits à partir des lignes lues par le serveur ; messages avec les noms de la feuille ; mois sans trou, filtre des mois bornes comprises, « Patrimoine et tendance » hors curseur ; devise d'affichage toujours cochée ; relevé étalé sur plusieurs jours (lignes de la veille comprises, une même ligne comptée une fois) |
| `cleanPages.test.js` | Snapshot, Envelopes, Volatility, Strategy, Allocation, départ du plan | Pages construites à partir des lignes lues par le serveur ; Strategy cite les colonnes sous le nom de la feuille |

- **Données** : `tests/fixtures/` contient de petites tables inventées (`history.clean.json`, `inout.clean.json`, `portfolio.clean.json`) telles que `GET /api/data/<onglet>/` les renvoie, lues par `normalize_rows` du serveur. `tests/fixtures/index.js` en donne une copie à chaque appel : un test peut la modifier sans gêner les autres.
- **Hors de `src/`** : le contrôle des traductions du build lit tout `src/` ; des tests rangés là y seraient lus comme du code du site.
- **Langue** : les messages sont vérifiés en français (`tests/setup.js`), quelle que soit la langue de la machine.
- **Hasard** : la simulation prend une graine (`seed`, 42 par défaut) ; les tests la fixent.
- **Bugs connus** : un test marqué `it.skip` décrit un comportement faux pas encore corrigé, avec son explication. Le corriger, c'est retirer le `.skip` dans la même PR que le correctif.
- Une PR qui change un calcul de `src/lib/` ajoute ou adapte ses tests.

**Côté serveur**, `googlesheet/tests_schema.py` teste la lecture de la feuille, que le site ne fait plus lui-même : nombres, dates et noms de colonnes. Séparateurs : avec une virgule et un point, le dernier des deux est la décimale (`1.234,56`, `1,234.56`) ; un séparateur répété sépare les milliers par groupes de 3 chiffres (`1.234.567`) ; seul, il est la décimale (`12,5`, et donc `1,234` = 1,234).

## Types

Le frontend est en JavaScript. Seuls `main.ts`, `router/index.ts` et `vite.config.ts` sont en TypeScript. `src/lib/` est **typé en JSDoc** et vérifié par `vue-tsc` à chaque `npm run build` (`tsconfig.lib.json`, `checkJs`) : un appel qui ne respecte pas un type arrête le build.

- **Mode souple** (`strict: false`) : un paramètre sans annotation vaut `any`, rien n'oblige à tout annoter. On annote ce qui circule entre plusieurs fichiers, et ce qui porte à confusion.
- **Types partagés** : `src/lib/types.js` (`Table` : un onglet tel que l'envoie `GET /api/data/<onglet>/`, `Row`, `TooltipRow`). Ailleurs, on les importe en tête de fichier : `/** @import { Table } from './types.js' */`.
- **Exemple** : `requireColumns(table, { date: ['Date'], value: ['Valeur'] })` renvoie un objet dont le build connaît les clés (`date`, `value`). Une faute de frappe sur `cols.vlaue` est signalée.
- **Hors vérification** : les composants `.vue` (leurs `<script setup>` sont en JS non vérifié).
- **Variables et imports inutilisés** : signalés (`noUnusedLocals`), comme dans les fichiers TypeScript.

## Sauvegardes

Le service `backup` (`backup/backup.sh`, lancé avec les autres) sauvegarde la base **une fois par jour** dans le dossier `backups/` à la racine du projet : `overfolio-AAAA-MM-JJ.dump` (format compressé de `pg_dump`, date UTC). Il vérifie toutes les heures : la première sauvegarde est faite à son démarrage, puis une par jour. Il garde les **14 dernières** (`BACKUP_KEEP_DAYS` dans `.env` pour changer). Un échec est écrit dans son journal et réessayé une heure plus tard.

```bash
docker compose logs backup          # sauvegardes faites, supprimées, échecs
ls -l backups/                      # fichiers (lisibles par root seulement : sudo)
docker compose run --rm backup --once   # sauvegarde tout de suite (si celle du jour manque)
```

Les fichiers contiennent **tout le patrimoine** : lisibles par leur seul propriétaire, exclus de git (`.gitignore`). Ils restent sur la même machine que la base : copie-les régulièrement ailleurs (disque externe, cloud chiffré). Garde aussi une copie du `.env` en lieu sûr : sans la même `FIELD_ENCRYPTION_KEY`, les accès du mode compte Google restaurés ne se déchiffrent plus (il suffit alors de les autoriser de nouveau).

**Restaurer** une sauvegarde (remplace tout le contenu de la base) :

```bash
docker compose stop backend
docker compose exec -T db sh -c 'pg_restore --clean --if-exists -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < backups/overfolio-2026-11-29.dump
docker compose start backend
```

Sur une machine neuve : `./init.sh` (base vide, migrations), puis ces trois commandes.

**Surveillance** : avec `docker-compose.monitoring.yml`, `backup.sh` écrit après chaque passage l'heure et la taille de la sauvegarde la plus récente dans `backup.prom` (volume `node_textfile`, lu par node_exporter). Une alerte part si aucune sauvegarde n'a réussi depuis 26 heures (voir « Surveillance »).

## Ressources

La rubrique **Resources** (`/resources`, dans Explore) rassemble des ressources pour apprendre et investir, **rangées par actif** : une entrée du menu par actif (noms en anglais, `MENU_NAMES`), et dans chaque page une section par format, dans cet ordre : livres, vidéos, plateformes, logiciels et portefeuilles, sites et guides. Une section vide n'est pas affichée. La page Alternatives a deux sous-parties : objets de collection (cartes, vin, montres, voitures) et droits d'auteur.

- **Données** : `frontend/src/lib/resources.js` (`RESOURCES`). Une ligne par ressource : identifiant, actifs (une ressource peut figurer sur plusieurs pages), format, titre, auteur, lien, langue de la ressource (`en`, `fr`), niveau (débutant, intermédiaire, avancé) et, pour Alternatives, sous-partie. Titres, auteurs et liens ne sont pas traduits ; la description courte l'est, clé `resources.items.<id>` dans `fr.json`, `en.json` et `th.json` (vérifié par `tests/resources.test.js`).
- **Liens** : les livres renvoient à leur fiche Open Library (catalogue libre, sans lien d'achat) ; les autres au site officiel. Aucun lien d'affiliation ni paramètre de suivi (vérifié par les tests). Ils s'ouvrent dans un nouvel onglet (`rel="noopener noreferrer"`).
- **Filtres** en haut de page : format (seulement ceux de la page), niveau, langue. Remis à zéro en changeant d'actif.
- **Avertissements** : Derivatives (effet de levier : perte possible au-delà de la mise), Alternatives (pas de revenu, frais, contrefaçons, revente lente, fiscalité à part) ; en bas de chaque page, un rappel : information, ni conseil en investissement, ni recommandation d'un intermédiaire. Taxes & envelopes renvoie à la page Envelopes.
- **Accès** : comme le reste du site, accès complet.
- **Ajouter une ressource** : une ligne dans `RESOURCES`, sa description dans les trois fichiers de langue. **Ajouter un actif** : une entrée dans `RESOURCE_ASSETS`, son nom dans `MENU_NAMES` (`res_<clé>`), son titre et sa présentation (`resources.assets.<clé>`) dans les trois langues ; la route est créée seule.


`docker-compose.monitoring.yml` ajoute la surveillance du serveur : **Prometheus** lit toutes les 15 secondes les chiffres de chaque service, **Grafana** les montre, **Alertmanager** envoie les alertes par mail ou Telegram. Le fichier est facultatif : sans lui, rien ne change. Aucun port n'est publié sur l'hôte.

### Mise en route

`.env` du serveur (voir aussi `.env.example`) :

```env
COMPOSE_FILE=docker-compose.yml:docker-compose.prod.yml:docker-compose.monitoring.yml
GRAFANA_ADMIN_PASSWORD=...        # long et unique : compte admin de Grafana
POSTGRES_MONITOR_PASSWORD=...     # long et unique : utilisateur PostgreSQL de postgres_exporter, lecture seule
# Notifications (l'un, l'autre ou les deux ; vides : alertes visibles dans Grafana seulement)
ALERT_EMAIL_TO=toi@gmail.com
ALERT_SMTP_HOST=smtp.gmail.com:587
ALERT_SMTP_USER=toi@gmail.com
ALERT_SMTP_PASSWORD=...           # mot de passe d'application Google (Compte Google → Sécurité), pas celui du compte
ALERT_TELEGRAM_BOT_TOKEN=...      # @BotFather → /newbot
ALERT_TELEGRAM_CHAT_ID=123456789  # écrire au bot, puis https://api.telegram.org/bot<jeton>/getUpdates → chat.id
```

En ligne, avec HTTPS : ajouter `docker-compose.https.yml` **puis** `docker-compose.monitoring-https.yml`, et le sous-domaine de Grafana. Avec DuckDNS, tout nom sous ton sous-domaine pointe déjà vers ta box : rien à créer.

```env
COMPOSE_FILE=docker-compose.yml:docker-compose.prod.yml:docker-compose.https.yml:docker-compose.monitoring.yml:docker-compose.monitoring-https.yml
DOMAIN=overfolio-toi.duckdns.org
GRAFANA_DOMAIN=grafana.overfolio-toi.duckdns.org
```

```bash
docker compose up -d --build     # backend reconstruit (django-prometheus) ; la base redémarre une fois (pg_stat_statements)
docker compose ps                # db-monitoring et grafana-dashboards en Exited (0) : normal, ils ont fini
docker compose logs grafana-dashboards   # tableaux de grafana.com téléchargés, et leurs révisions
```

Puis ouvrir Grafana (voir « Accès ») : le tableau **Vue d'ensemble** s'ouvre directement, rien à cliquer.

### Services

| Service | Rôle | Image | Mémoire (ordre de grandeur) |
|---|---|---|---|
| `prometheus` | Lit les métriques de chaque cible, garde l'historique (`PROMETHEUS_RETENTION`, 15 jours ; volume `prometheus_data`), évalue les alertes | `prom/prometheus:v3.5.0` | 150 à 300 Mo |
| `grafana` | Tableaux de bord ; source de données et tableaux créés au démarrage (`monitoring/grafana/provisioning`), inscription fermée, pas de compte anonyme (volume `grafana_data`) | `grafana/grafana:12.1.1` | 100 à 200 Mo |
| `alertmanager` | Envoie les alertes (mail, Telegram), les regroupe, permet de les mettre en sourdine (volume `alertmanager_data`) | `prom/alertmanager:v0.28.1` | 20 à 40 Mo |
| `node-exporter` | Hôte : processeur, mémoire, disques ; fichier de la dernière sauvegarde (collecteur textfile, volume `node_textfile`) | `prom/node-exporter:v1.9.1` | 15 à 30 Mo |
| `cadvisor` | Chaque conteneur : processeur, mémoire, réseau, démarrages | `gcr.io/cadvisor/cadvisor:v0.52.1` | 50 à 120 Mo |
| `postgres-exporter` | PostgreSQL : connexions, taille de la base, requêtes lentes (`pg_stat_statements`), avec l'utilisateur `overfolio_monitor` en lecture seule | `quay.io/prometheuscommunity/postgres-exporter:v0.17.1` | 15 à 30 Mo |
| `nginx-exporter` | nginx : connexions et requêtes, lues sur `stub_status` (port 8080, réseau Docker seulement : `nginx/stub-status.conf`) | `nginx/nginx-prometheus-exporter:1.4.2` | 10 à 20 Mo |
| `blackbox` | Avec `docker-compose.monitoring-https.yml` : le site et Grafana répondent en HTTPS, date d'expiration des certificats | `prom/blackbox-exporter:v0.27.0` | 15 à 25 Mo |
| `db-monitoring` | Tâche : crée ou met à jour `overfolio_monitor` (rôle `pg_monitor`, transactions en lecture seule) et l'extension `pg_stat_statements` (`monitoring/postgres/setup.sh`), puis s'arrête | `postgres:15-alpine` | — |
| `grafana-dashboards` | Tâche : télécharge les tableaux de référence de grafana.com (`monitoring/grafana/fetch-dashboards.sh`), puis s'arrête | `curlimages/curl:8.11.1` | — |

**Coût total** : environ **400 à 750 Mo de mémoire** en plus, et quelques % d'un cœur (surtout Prometheus et cAdvisor). Disque : 1 à 2 Go pour 15 jours d'historique. Côté site : `backend` reçoit `METRICS_ENABLED=True` et un dossier tmpfs de 64 Mo (`/tmp/prometheus`), `nginx` le port interne 8080, `db` charge `pg_stat_statements`, `backup` écrit `backup.prom`.

Les versions sont fixées : pour les monter, changer l'étiquette dans `docker-compose.monitoring.yml` (notes de version de chaque projet), puis `docker compose up -d`.

### Schéma

Même légende que « Schéma d'ensemble » ; **bord épais** : service de la surveillance. La hauteur est encore la distance à toi : tu consultes Grafana, qui interroge Prometheus, qui lit les collecteurs, qui lisent les services du site. Seules les notifications remontent vers Internet.

```mermaid
flowchart TB
  subgraph S1["1 · Internet"]
    you["Toi (navigateur)"]
    notif["Mail / Telegram"]
    gcom["grafana.com"]
  end
  subgraph S2["2 · Entrée : ports 80 et 443"]
    caddy["caddy<br/>GRAFANA_DOMAIN"]
  end
  subgraph S3["3 · Consultation"]
    grafana["grafana :3000"]
    gdash["grafana-dashboards<br/>tableaux de grafana.com"]
  end
  subgraph S4["4 · Collecte et alertes"]
    prometheus["prometheus :9090<br/>historique, alertes"]
    alertmanager["alertmanager :9093"]
  end
  subgraph S5["5 · Collecteurs"]
    node["node-exporter :9100"]
    cadvisor["cadvisor :8080"]
    pgexp["postgres-exporter :9187"]
    nginxexp["nginx-exporter :9113"]
    blackbox["blackbox :9115"]
  end
  subgraph S6["6 · Services du site"]
    backend["backend :8000/metrics"]
    nginx["nginx :8080/stub_status"]
    db[("db :5432")]
    backup["backup"]
    textfile[("node_textfile")]
    caddym["caddy :2020/metrics"]
  end

  you -->|HTTPS| caddy -->|HTTP| grafana -->|PromQL| prometheus
  gdash -.->|télécharge| gcom
  prometheus -->|alertes| alertmanager -->|SMTP, API| notif
  prometheus --> node & cadvisor & pgexp & nginxexp & blackbox
  prometheus --> backend
  prometheus --> caddym
  pgexp -->|SQL, lecture seule| db
  nginxexp --> nginx
  blackbox -->|HTTPS| caddy
  backup -.->|écrit backup.prom| textfile -.->|lu par| node

  classDef service fill:#EEEDFE,stroke:#534AB7,color:#26215C
  classDef surv fill:#EEEDFE,stroke:#534AB7,color:#26215C,stroke-width:3px
  classDef job fill:#F1EFE8,stroke:#5F5E5A,color:#2C2C2A
  classDef jobsurv fill:#F1EFE8,stroke:#5F5E5A,color:#2C2C2A,stroke-width:3px
  classDef donnees fill:#E1F5EE,stroke:#0F6E56,color:#04342C
  classDef externe fill:#FFFFFF,stroke:#888780,color:#2C2C2A
  classDef https stroke-dasharray:5 4
  class backend,nginx,caddy,caddym service
  class grafana,prometheus,alertmanager,node,cadvisor,pgexp,nginxexp,blackbox surv
  class backup job
  class gdash jobsurv
  class db,textfile donnees
  class you,notif,gcom externe
  class caddy,caddym,blackbox https
```

Sans `docker-compose.monitoring-https.yml` (pas de Caddy) : ni `caddy`, ni `blackbox`, ni les métriques de Caddy ; Grafana se consulte par un tunnel SSH.

### Accès

- **Grafana** (HTTPS) : `https://GRAFANA_DOMAIN`, compte `admin` (ou `GRAFANA_ADMIN_USER`) et `GRAFANA_ADMIN_PASSWORD`. Ce mot de passe n'est lu qu'au **premier** démarrage ; pour le changer ensuite : `docker compose exec grafana grafana cli admin reset-admin-password '<nouveau>'`. Caddy pose HSTS, cookies `Secure`. Le `/metrics` de Grafana est fermé (`GF_METRICS_ENABLED=false`) : rien d'autre n'est visible sans connexion.
- **Prometheus et Alertmanager** ne sont **jamais exposés**. On les consulte depuis son PC par un **tunnel SSH** vers l'adresse du conteneur dans le réseau Docker (elle peut changer à chaque recréation : relancer la commande) :

```bash
# Prometheus sur http://localhost:9090 (Alertmanager : remplacer par alertmanager et 9093 ; Grafana sans HTTPS : grafana et 3000)
IP=$(ssh moi@serveur "docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' prometheus")
ssh -N -L 9090:$IP:9090 moi@serveur
```

- **Mettre une alerte en sourdine** (maintenance) : Alertmanager → Silences → New silence, par le tunnel.
- **Option : connexion à Grafana avec Google**, en plus du compte admin. Dans Google Cloud, le client OAuth du site (ou un autre) reçoit l'adresse de retour `https://GRAFANA_DOMAIN/login/google`. Puis dans le `.env` :

```env
GRAFANA_GOOGLE_ENABLED=true
GRAFANA_GOOGLE_CLIENT_ID=...apps.googleusercontent.com
GRAFANA_GOOGLE_CLIENT_SECRET=...
# Adresses acceptées : celles de OWNER_EMAILS, recopiées ici (toute autre adresse est refusée)
GRAFANA_GOOGLE_ROLE_PATH=contains(['toi@gmail.com'], email) && 'Admin'
```

  `GF_AUTH_GOOGLE_ROLE_ATTRIBUTE_STRICT=true` (posé par le fichier) refuse toute adresse que la règle n'accepte pas ; sans règle, toute connexion avec Google est refusée.

### Ce que mesure le backend

- **django-prometheus** (`backend/core/metrics.py`, `settings.py`) : requêtes, temps de réponse, statuts et requêtes à la base, **par nom de vue** (`wealth.views.table_detail` pour `/api/data/<onglet>/`) : jamais l'adresse, donc ni nom d'onglet, ni paramètre, ni identifiant. Seuils des temps de réponse : de 10 ms à 30 s, 2 s compris (`PROMETHEUS_LATENCY_BUCKETS`).
- **Workers gunicorn** : `overfolio_gunicorn_workers` (démarrés) et `overfolio_gunicorn_busy_workers` (en train de traiter une requête ; la lecture de Prometheus ne compte pas).
- **Trois workers, un seul total** : avec `PROMETHEUS_MULTIPROC_DIR` (tmpfs), chaque worker écrit ses compteurs dans ce dossier et `/metrics` additionne ceux de tous. `backend/gunicorn.conf.py` vide le dossier au démarrage (les chiffres de `migrate` ne comptent pas) et retire des jauges un worker arrêté. Sans ce mode, chaque lecture ne verrait qu'un worker au hasard.
- **`/metrics` fermé** : 404 sans `METRICS_ENABLED=True`, et 404 pour toute requête passée par nginx (en-têtes `X-Forwarded-For` ou `X-Real-IP`). nginx ne transmet que `/api/`, `/admin/` et `/static/`, et répond lui-même 404 sur `/metrics` (`nginx/default.conf`, vérifié par `core/tests_metrics.py`). Prometheus le lit sur `backend:8000` : avec `METRICS_ENABLED`, Django accepte aussi le nom d'hôte `backend`.

### Alertes

Dans `monitoring/prometheus/alerts.yml`, chacune avec un résumé en français (texte de la notification, `monitoring/alertmanager/templates/overfolio.tmpl`) ; une notification aussi quand l'alerte est résolue, rappel toutes les 4 heures tant qu'elle dure. Testées par `monitoring/prometheus/alerts.test.yml` (voir « Tests »).

| Alerte | Quand | Gravité |
|---|---|---|
| `ProcesseurSature` | processeur de l'hôte > 85 % pendant 10 min | attention |
| `MemoireBasse` | mémoire disponible < 10 % pendant 5 min | critique |
| `DisquePresquePlein` | un disque > 85 % pendant 15 min | attention |
| `ConteneurArrete` | `backend`, `db` ou `nginx` absent de cAdvisor pendant 2 min (pas si cAdvisor lui-même est arrêté) | critique |
| `ConteneurRedemarreEnBoucle` | `backend`, `db` ou `nginx` démarré 3 fois ou plus en 15 min | critique |
| `DonneesLentes` | p95 de `/api/data/<onglet>/` > 2 s pendant 5 min | attention |
| `Erreurs5xx` | plus de 1 % de réponses 5xx pendant 5 min (avec au moins 3 requêtes par minute) | critique |
| `Reponses429EnHausse` | plus de 0,1 réponse 429 par seconde, et deux fois plus que l'heure précédente, pendant 10 min (limites de Django) | attention |
| `WorkersSatures` | tous les workers gunicorn occupés pendant 5 min | critique |
| `ConnexionsPostgresNombreuses` | plus de 80 % de `max_connections` pendant 5 min | attention |
| `SauvegardeTropAncienne` | aucune sauvegarde réussie depuis 26 h | critique |
| `SauvegardeAbsente` | aucune sauvegarde dans `./backups` depuis 2 h de surveillance | critique |
| `SauvegardeEchouee` | la sauvegarde échoue depuis 3 h | attention |
| `CertificatExpireBientot` | certificat HTTPS du site ou de Grafana qui expire dans moins de 14 jours (avec HTTPS) | attention |
| `SiteInjoignable` | le site ou Grafana ne répond pas en HTTPS pendant 5 min (avec HTTPS) | critique |
| `CibleInjoignable` | Prometheus ne lit plus une cible (collecteur, backend…) pendant 5 min | attention |

### Tableaux de bord

- **Vue d'ensemble** (`monitoring/grafana/dashboards/vue-d-ensemble.json`, dossier Overfolio, page d'accueil de Grafana) : processeur, mémoire, disque, requêtes par seconde, workers occupés, âge de la dernière sauvegarde ; temps de réponse p50 et p95 par vue Django ; requêtes par vue, erreurs 5xx et réponses 429 ; workers ; requêtes à la base ; processeur, mémoire et réseau par conteneur ; état des conteneurs (en marche, démarrages sur 1 h, mémoire) ; alertes en cours ; connexions et taille de PostgreSQL ; requêtes et connexions de nginx.
- **Référence** (dossier « Référence (grafana.com) ») : téléchargés au démarrage par `grafana-dashboards` dans le volume `grafana_reference`, la source de données remplacée par celle de Grafana. Sans accès à grafana.com, Grafana démarre sans eux (avertissement dans le journal de `grafana-dashboards`) ; ils arrivent au démarrage suivant. Une révision qui n'existe plus est remplacée par la dernière publiée ; la révision téléchargée est notée dans `versions.txt` du volume et dans le journal.

| Tableau | grafana.com | Révision fixée |
|---|---|---|
| Node Exporter Full | 1860 | 37 |
| cAdvisor exporter | 14282 | 1 |
| PostgreSQL Database | 9628 | 7 |
| NGINX exporter (officiel) | 12708 | 1 |

Les tableaux sont en lecture seule dans Grafana (`allowUiUpdates: false`) : on les change dans le dépôt (ou dans `fetch-dashboards.sh` pour une autre révision), puis `docker compose up -d grafana-dashboards && docker compose restart grafana`. Une copie modifiée dans Grafana (« Save as ») reste dans `grafana_data`.

### Limites

- **Disques ajoutés à chaud** : node_exporter voit les disques montés à son démarrage (montage de `/` sans `rslave`, refusé par certains Docker, dont WSL : « path / is mounted on / but it is not a shared or slave mount »). Un disque branché ensuite apparaît après `docker compose restart node-exporter`.
- **Réseau de l'hôte** : node_exporter tourne dans le réseau Docker (sinon il faudrait publier son port) ; le trafic mesuré est celui de chaque conteneur (cAdvisor), pas celui de toute la machine.
- **Réponses 429 de nginx** (limites par adresse IP de `nginx/default.conf`) : `stub_status` ne donne pas les statuts ; elles restent dans le journal de nginx. Les 429 comptés sont ceux de Django.
- **Saturation** : quand tous les workers sont occupés, la lecture de Prometheus attend elle aussi et peut échouer : `WorkersSatures` et `CibleInjoignable` (job `django`) arrivent alors ensemble.
- **Métriques de Caddy** : processus, certificats et proxy vers nginx. Celles de chaque requête demandent l'option globale `metrics` de Caddy 2.10 ou plus, non activée ici.

## Commandes utiles

```bash
docker compose ps -a                    # état des services
docker compose logs -f backend          # logs du backend en direct
docker compose logs --tail 30 nginx     # derniers logs nginx
docker compose config                   # valide et affiche le compose
docker compose down                     # arrête (données conservées)
docker compose down -v                  # arrête ET supprime la base

# Migrations
docker compose exec backend python manage.py showmigrations googlesheet
docker compose exec backend python manage.py makemigrations --check --dry-run

# Abonnement Stripe : clé, prix annuel, webhook et portail (lecture seule)
docker compose exec backend python manage.py billing_check

# Tester la config nginx sans lancer la stack
docker run --rm \
  -v "$PWD/nginx/default.conf:/etc/nginx/conf.d/default.conf:ro" \
  --add-host backend:127.0.0.1 \
  nginx:alpine nginx -t

# Accès à la base
docker compose exec db psql -U overfoliouser -d overfoliodb

# Failles connues dans les paquets Python du backend (versions de backend/requirements.txt)
pipx run pip-audit -r backend/requirements.txt

# Failles connues et versions dépassées des paquets du frontend (versions de package-lock.json)
cd frontend && npm audit && npm outdated
```

## Dépannage

| Symptôme | Cause probable | Solution |
|---|---|---|
| `502 Bad Gateway` après un `up --build` | nginx garde l'ancienne adresse du backend recréé | `docker compose restart nginx` |
| `502 Bad Gateway`, backend `Exited` | Le backend plante au démarrage | `docker compose logs backend --tail 30` |
| `host not found in upstream "backend"` | Backend non démarré | Corriger le backend, puis relancer |
| `yaml: could not find expected ':'` | Clé mal indentée, tabulation ou espace insécable | `cat -A docker-compose.yml`, puis `docker compose config` |
| `SECRET_KEY not found in environment variables` | Variable absente ou mal nommée dans `.env` | Corriger `.env`, recréer le backend |
| `db` reste `unhealthy`, `backend` en `Created` | Healthcheck en échec | `docker inspect --format '{{range .State.Health.Log}}{{.Output}}{{end}}' db` |
| `role "..." does not exist` | Volume initialisé avec d'anciens identifiants | `docker compose down -v` puis relancer |
| `ImportError: cannot import name 'SheetError'` | `data_views.py` et `services.py` de versions différentes | Copier les deux fichiers ensemble |
| `Unknown command: 'sync_sheets'` | `management/commands/` ou un `__init__.py` manquant | Vérifier l'arborescence de `backend/googlesheet/` |
| `Feuille introuvable` | Mauvais lien enregistré sur la page GoogleSheet | Vérifier le lien |
| « La feuille n'est pas partagée par lien » | Mode lien public, mais la feuille est en accès limité | Dans Google Sheets : Partager → « Tous les utilisateurs disposant du lien », ou passer au mode compte Google |
| « Ce fichier n'est pas un classeur Excel .xlsx » | Mode fichier Excel : un ancien `.xls`, un `.ods`, un `.csv`… | L'ouvrir dans Excel, LibreOffice ou Numbers et l'enregistrer au format Excel (`.xlsx`), puis l'importer |
| Montants vides après import d'un fichier Excel | Formules sans valeur enregistrée (fichier produit par un programme, jamais ouvert dans un tableur) | Ouvrir le fichier dans Excel ou LibreOffice, l'enregistrer, puis l'importer de nouveau |
| `Onglet 'x' introuvable` | Nom d'onglet différent (casse, espaces) | Utiliser le nom exact |
| `Google Drive API has not been used...` (mode compte Google) | API Drive désactivée dans le projet Google Cloud | L'activer (voir « Mode compte Google ») |
| La page GoogleSheet ou un graphique dit que la table n'est pas dans la base | Onglet jamais synchronisé | Bouton Tout actualiser de la page GoogleSheet, ou `sync_sheets` |
| « Les données ne correspondent pas à ce graphique » | Nom de colonne différent de celui attendu | Comparer avec la table « Les graphiques » ci-dessus, puis corriger la feuille ou la spécification du graphique |
| Un graphique de répartition ou de flux est vide alors que la table a des lignes | Montants à 0, négatifs ou non numériques | Ces lignes sont ignorées ; vérifier la colonne de montant dans la page GoogleSheet |
| L'interface n'a pas changé après une modification du front | Le build Vue n'a pas été refait | `./init.sh` ou `docker compose up --build -d`, puis recharger sans cache |
| `failed to prepare extraction snapshot` (build) | Stockage d'images Docker incohérent | `docker image rm -f overfolio-backend overfolio-frontend`, `docker builder prune -af` |
| Google affiche `redirect_uri_mismatch` | `GOOGLE_OAUTH_REDIRECT_URI` différente de l'URI déclarée dans Google Cloud | Mettre exactement la même (protocole, port, `/` final), puis recréer le backend |
| Google affiche « Accès bloqué : l'application n'a pas été validée » | Écran de consentement « En test », adresse absente des utilisateurs test | Ajouter l'adresse Gmail dans « Utilisateurs test », ou publier l'application |
| `/newpage?error=google_token_failed` | Google injoignable au retour (réseau), ou code expiré | Réessayer ; vérifier que le serveur accède à Internet et que son horloge est à l'heure |
| `/newpage?error=google_state_invalid` | Cookie de session perdu entre le départ et le retour (autre nom d'hôte, cookies bloqués, retour trop tardif) | Ouvrir le site par la même adresse que l'URI de retour (`localhost` partout), réessayer |
| `403` « CSRF Failed » après connexion | Jeton CSRF absent, ou origine non reconnue (proxy, HTTPS) | Recharger la page (le cookie `csrftoken` est reposé) ; en production, renseigner `CSRF_TRUSTED_ORIGINS` |
| `?google_error=google_drive_denied` au retour sur GoogleSheet | Chez Google, la case d'accès aux fichiers n'a pas été cochée | Recommencer « Autoriser l'accès à ma feuille » et cocher la case. Au retour, le serveur a déjà retiré chez Google l'accès donné à Overfolio (`drive.revoke_grant`) : sans cela, Google retient le refus et ne repropose plus la case. L'encadré d'erreur montre à droite la capture de l'écran de Google, case entourée en rouge (`public/tutorial/google-drive-access.png`, agrandie au clic) |
| « Google n'a pas donné à Overfolio l'accès à la feuille choisie » (`google_sheet_not_granted`) juste après « Choisir ma feuille » | Le sélecteur n'a pas accordé l'accès au fichier (deux essais, à 2 s d'écart) : appId qui n'est pas le numéro du projet du client OAuth, ou Google Sheets API / Google Drive API pas activées dans ce projet. Le log du backend donne l'appId utilisé et le numéro du client | `docker compose logs backend \| grep -i "sélecteur\|W00"` ; activer Google Sheets API, Google Drive API et Google Picker API dans le projet du client OAuth ; clé API du même projet ; recréer le backend, puis choisir la feuille de nouveau |
| « L'API Google Sheets n'est pas activée pour ce site » (`google_sheets_api_disabled`) | Google Sheets API désactivée dans le projet Google Cloud | API et services → Bibliothèque → Google Sheets API → Activer (quelques minutes pour être prise en compte) |
| Le sélecteur de Google ne s'ouvre pas, ou affiche « The API developer key is invalid » | Clé API absente, non limitée à l'API Google Picker, ou site non autorisé dans ses restrictions | Vérifier `GOOGLE_PICKER_API_KEY` et les restrictions de la clé (sites `http://localhost/*`…) ; activer l'API Google Picker |
| Synchronisation en mode compte Google : « Feuille introuvable ou plus autorisée » | Feuille supprimée, ou choisie par un autre compte | « Choisir une autre feuille » dans la carte 2 |
| `google_not_authorized` après un changement de `FIELD_ENCRYPTION_KEY` | Les jetons gardés ne se déchiffrent plus | Autoriser de nouveau l'accès (carte 2) |
| « Onglet 'history' introuvable » après la mise à jour | L'onglet s'appelle encore `_history` dans la feuille | Le renommer `history` dans Google Sheets, puis Tout actualiser |
| Page GoogleSheet : « Les taux de change de la BCE n'ont pas pu être relus » | Le backend n'accède pas à `www.ecb.europa.eu` (réseau, pare-feu) | Les taux déjà en base servent ; vérifier l'accès Internet du backend, puis `update_fx_rates --recompute` |
| Phrase en rouge « lignes sans taux de la BCE pour leur jour ne sont pas comptées » | Pas de taux en base pour ces jours (première synchronisation sans accès à la BCE, ou date antérieure à la devise) | Rétablir l'accès à la BCE, puis Tout actualiser |
| Flow ou Envelopes n'affiche pas le mois prochain | `history` a déjà des relevés ce mois-là (lignes recopiées de `portfolio` encore dans la feuille), ou `portfolio` n'a pas de ligne avec `Asset` ou `Instrument` | Effacer ces lignes de `history`, puis Tout actualiser |
| La devise du menu du compte ne propose que EUR | Aucun taux en base | Tout actualiser (ou `update_fx_rates`), puis recharger la page |
| « Patrimoine par devise » sans USD, CHF ni THB | Aucun taux en base, ou relevés sans `Assets Master Currency` ni `EUR` | `update_fx_rates --recompute`, vérifier les colonnes de `history` |
| `git push` : mot de passe refusé | GitHub n'accepte plus les mots de passe | Clé SSH ou token d'accès personnel |

> Les identifiants PostgreSQL ne sont lus qu'à la **première initialisation** du volume. Si tu les modifies dans `.env`, recrée le volume (`docker compose down -v`).

## À venir

- **Politique de sécurité du contenu (CSP)** : limiter les scripts et cadres autorisés (ceux du site et de Google pour le Picker). À régler avec soin : `index.html` a un script en ligne (thème).

## Sécurité

- `.env` ne doit jamais être commité, ni les fichiers `env` ou `backend/overfolio/.env`, ni une clé SSH ou un fichier JSON de compte de service : le `.gitignore` de la racine les exclut. Un fichier déjà suivi par git n'est pas concerné par le `.gitignore` : le retirer avec `git rm --cached <fichier>`. Si une clé privée a été exposée (capture d'écran, commit), la révoquer dans Google Cloud (IAM → Comptes de service → Clés) et en générer une nouvelle.
- Les images Docker n'emportent aucun secret : `backend/.dockerignore` et `frontend/.dockerignore` excluent `.env`, les clés et les fichiers de compte de service du contexte de build (les variables arrivent par `env_file` de `docker-compose.yml`). Le frontend exclut aussi `node_modules` et `dist` : `npm ci` installe les dépendances dans l'image.
- Les jetons du mode compte Google gardés en base sont chiffrés : voir « Chiffrement des secrets » ci-dessous.
- Le mode « lien public » exige une feuille lisible par quiconque a son lien : elle contient l'intégralité du patrimoine. Pour une feuille privée, utilise le mode compte Google.
- `DEBUG` est désactivé sans `DEBUG=True` dans `.env`, et forcé à `False` par `docker-compose.prod.yml` : en mode debug, une page d'erreur montre des valeurs internes. Restreindre aussi `ALLOWED_HOSTS` au nom du site. L'admin Django est coupé sauf `ADMIN_ENABLED=True`, et toujours en production.
- Paquets du backend : toutes les versions sont fixées dans `backend/requirements.txt` (Django 5.2, version à support long jusqu'en avril 2028). Vérifier régulièrement les failles connues avec `pip-audit` (voir « Commandes utiles »), puis monter les versions et reconstruire l'image (`./init.sh`).
- Paquets du frontend : les versions installées sont celles de `frontend/package-lock.json` (l'image les installe avec `npm ci`). Vérifier avec `npm audit` ; `npm audit fix` corrige ce qui ne demande pas de changer de version majeure. Après une mise à jour, refaire `npm run build` et tester le bouton PDF et quelques graphiques.
- L'API est réservée aux comptes connectés avec un accès complet (`core/access.py`) : propriétaire (`OWNER_EMAILS`) ou accès gratuit en base ; un membre n'a que ce dont la page GoogleSheet a besoin (liste explicite, tout le reste est fermé). Les inscriptions restent fermées tant que `OPEN_SIGNUP` n'est pas à `True`. Les droits se changent seulement en ligne de commande sur le serveur (`manage.py access`), jamais depuis le site, et chaque changement est écrit dans l'historique. Les tests ouvrent l'accès complet à tout compte de test (`ACCESS_EVERYONE_FOR_TESTS`, jamais lu dans le `.env`) seulement dans `core/test_runner.py`, et se connectent comme un vrai compte (`core/testing.py`).
- Connexion avec Google : flux « authorization code » côté serveur avec `state` (à usage unique) et PKCE, jeton d'identité vérifié (signature, destinataire, e-mail vérifié), compte retrouvé par `sub`, nouvelle clé de session à la connexion, adresse de retour limitée aux pages du site. Aucun mot de passe n'est gardé ; le seul jeton Google gardé (mode 3) est chiffré avec `FIELD_ENCRYPTION_KEY` et limité au scope `drive.file`. `GOOGLE_OAUTH_CLIENT_SECRET` et `FIELD_ENCRYPTION_KEY` sont des secrets : `.env` seulement. Chaque compte ne voit que sa configuration et ses données ; un compte n'hérite jamais du `.env` ni du compte de service du site. En production : `COOKIE_SECURE=True`, `CSRF_TRUSTED_ORIGINS=https://ton-domaine`.
- Les logs du serveur ne gardent d'une erreur de Google que son type et son code HTTP : le texte de Google, qui peut nommer le document ou le compte, ne va qu'à la page (`google_errors` de `googlesheet/services.py`).
- **Paiement (Stripe)** : aucune donnée de carte ne passe par Overfolio (page de paiement et portail hébergés par Stripe). L'accès vient seulement du webhook, signé (`STRIPE_WEBHOOK_SECRET`), une fois par événement, avec l'abonnement relu chez Stripe ; jamais du retour du navigateur ni d'un prix envoyé par lui. `STRIPE_SECRET_KEY` et `STRIPE_WEBHOOK_SECRET` sont des secrets (`.env` seulement) ; une clé réelle avec `DEBUG=True` empêche le démarrage. Les erreurs de Stripe, qui peuvent citer une clé, ne sont ni montrées ni écrites dans les logs (voir « Abonnement Stripe »).
- Le PDF du bouton PDF est fabriqué dans le navigateur et contient tout ton patrimoine : rien n'est envoyé au serveur, mais le fichier téléchargé est à garder comme une donnée sensible.
- **Limites de requêtes** : nginx limite chaque adresse IP (API : 20 requêtes par seconde, rafale de 100 ; connexion avec Google et `/admin/` : 10 par minute), puis Django chaque compte et chaque adresse (`THROTTLE_*`, voir « Variables d'environnement »), avec en plus 30 synchronisations par heure et par compte. Au-delà : 429, message traduit (`throttled`). Les compteurs de Django sont dans le cache partagé, la table `django_cache` (créée au démarrage par `createcachetable`), commun aux trois processus de gunicorn : le verrou de 10 secondes de Tout actualiser l'est donc aussi.
- **Journaux** : nginx écrit l'adresse sans ses paramètres (`log_format sans_parametres`), pour qu'un code OAuth (`/api/auth/google/callback/?code=…`) n'y figure jamais, ni Referer ni cookie ; `server_tokens off` cache sa version. Côté serveur, aucun jeton, secret ni code n'est écrit dans les logs (voir aussi « google_errors » ci-dessus).
- **Surveillance** (`docker-compose.monitoring.yml`) : aucun port publié. Prometheus et Alertmanager ne se consultent que par un tunnel SSH ; Grafana seulement derrière Caddy, en HTTPS, avec connexion (inscription fermée, pas de compte anonyme). `/metrics` du backend : 404 par nginx et pour toute requête passée par lui. Les métriques ne contiennent ni adresse complète, ni montant, ni donnée de la feuille. postgres_exporter se connecte avec `overfolio_monitor` (rôle `pg_monitor`, lecture seule), sans le texte des requêtes. `GRAFANA_ADMIN_PASSWORD`, `POSTGRES_MONITOR_PASSWORD`, `ALERT_SMTP_PASSWORD` et `ALERT_TELEGRAM_BOT_TOKEN` sont des secrets (`.env` seulement) ; la configuration d'Alertmanager qui les contient est écrite dans son conteneur, jamais affichée.

### Chiffrement des secrets

Un secret est gardé en base, chiffré avec Fernet (AES-128 et HMAC, `backend/core/crypto.py`) : le jeton du mode compte Google, `accounts_googleaccount.drive_refresh_token`. (Le compte de service de l'ancien mode « compte de service » n'est plus gardé : la migration `googlesheet 0010` l'a effacé.)

**Clé de chiffrement** : `FIELD_ENCRYPTION_KEY`, obligatoire pour le mode compte Google.

**Déchiffrement** : toutes les clés connues sont essayées, celles de `FIELD_ENCRYPTION_KEY` puis celles dérivées de `SECRET_KEY` et de `SECRET_KEY_FALLBACKS`.

**Ce que ça protège** : une sauvegarde ou un export de la base, un accès à PostgreSQL. Pas une fuite du `.env`, qui contient les clés.

**Si la clé change sans que l'ancienne soit gardée**, les jetons enregistrés deviennent illisibles. Le site ne plante pas : le mode compte Google demande d'autoriser de nouveau l'accès.

**Rotation de `FIELD_ENCRYPTION_KEY`**

1. Générer une nouvelle clé : `python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"`.
2. Dans `.env` : `FIELD_ENCRYPTION_KEY=nouvelle,ancienne` (la première chiffre, toutes déchiffrent). Puis `docker compose up -d --force-recreate backend`.
3. Rechiffrer : `docker compose exec backend python manage.py rotate_encryption_key` (avec `--dry-run` pour compter d'abord). La commande rechiffre les jetons du mode compte Google. Elle signale les valeurs qu'aucune clé ne déchiffre et les laisse telles quelles.
4. Retirer l'ancienne : `FIELD_ENCRYPTION_KEY=nouvelle`, puis recréer le backend.

**Changement de `SECRET_KEY`** (sans `FIELD_ENCRYPTION_KEY` ; avec elle, les secrets n'en dépendent pas)

1. Mettre la nouvelle dans `SECRET_KEY` et l'ancienne dans `SECRET_KEY_FALLBACKS`, puis recréer le backend. Les sessions ouvertes restent valables aussi.
2. `docker compose exec backend python manage.py rotate_encryption_key`.
3. Vider `SECRET_KEY_FALLBACKS`, puis recréer le backend.

## Notes pour la production

- Retirer le montage `./backend:/app` du service `backend`.
- Utiliser un Dockerfile frontend multi-stage (build Node, puis copie du `dist` dans une image nginx).
- Dans `nginx/default.conf`, utiliser `resolver 127.0.0.11` et `set $backend http://backend:8000;` pour que nginx résolve le backend à chaque requête et évite le `502` après reconstruction.
- Mettre en place HTTPS (certificat ; `SECURE_PROXY_SSL_HEADER` est déjà réglé sur l'en-tête `X-Forwarded-Proto` de nginx), puis `COOKIE_SECURE=True`, `CSRF_TRUSTED_ORIGINS=https://ton-domaine` et l'URI de retour Google en `https://`.
- Sauvegarder régulièrement le volume `postgres_data`.
