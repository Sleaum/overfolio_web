// Page Tutorial de la rubrique GoogleSheet (/googlesheet/tutorial) : les onglets à créer dans la feuille, leurs colonnes
// et un exemple de lignes. Les noms d'onglets et de colonnes sont ceux que lit le serveur (backend/googlesheet/schema.py,
// qui accepte aussi d'autres noms : Enveloppe, Quantité, Secteur…) : ils ne se traduisent pas. Les explications sont
// dans les fichiers de langue (rubrique sheetTutorial). Les exemples sont FICTIFS : jamais masqués par Privacy.

/** Colonnes présentées : clé (pour les explications, sheetTutorial.columns.<clé>), nom dans la feuille, type de cellule. */
export const COLUMNS = {
  date: { name: 'Date', type: 'date' },
  asset: { name: 'Asset', type: 'text' },
  sub: { name: 'Sub Asset', type: 'text' },
  instrument: { name: 'Instrument', type: 'text' },
  ticker: { name: 'Ticker', type: 'text' },
  envelope: { name: 'Envelope', type: 'text' },
  area: { name: 'Area', type: 'text' },
  quantity: { name: 'Quantity', type: 'number' },
  assets: { name: 'Assets Master Currency', type: 'number' },
  liabilities: { name: 'Liabilities Master Currency', type: 'number' },
  invested: { name: 'Invested', type: 'number' },
  fees: { name: 'Fees', type: 'number' },
  rate: { name: 'Rate', type: 'number' },
  payment: { name: 'Payment', type: 'number' },
  end: { name: 'End Date', type: 'date' },
  envelopeName: { name: 'Envelope', type: 'text' },
  opened: { name: 'Opened', type: 'date' },
  contributions: { name: 'Contributions', type: 'number' },
  ceiling: { name: 'Ceiling', type: 'number' },
  kind: { name: 'Type', type: 'text' },
  incomeDate: { name: 'Date', type: 'date' },
  incomeType: { name: 'Type', type: 'text' },
  incomeSource: { name: 'Instrument', type: 'text' },
  incomeEnvelope: { name: 'Envelope', type: 'text' },
  amount: { name: 'Amount', type: 'number' },
  in: { name: 'In', type: 'number' },
  out: { name: 'Out', type: 'number' },
  tax: { name: 'Tax', type: 'number' },
  wealth: { name: 'Wealth', type: 'text' },
  source: { name: 'Source', type: 'text' },
  destination: { name: 'Destination', type: 'text' },
  value: { name: 'Value', type: 'number' },
  sector: { name: 'Sector', type: 'text' },
  moat: { name: 'Moat', type: 'text' },
  rating: { name: 'Rating', type: 'text' },
  business: { name: 'Business', type: 'text' },
  exchange: { name: 'Exchange', type: 'text' },
}

const POSITION_COLUMNS = ['date', 'asset', 'sub', 'instrument', 'envelope', 'area', 'quantity', 'assets', 'liabilities']

/**
 * Onglets de la feuille, dans l'ordre où les remplir.
 * - name : nom exact de l'onglet ;
 * - pages : menus qui le lisent (clés de MENU_NAMES) ;
 * - essential : colonnes sans lesquelles ses pages ne s'affichent pas ; optional : colonnes qui en ajoutent ;
 * - sameAs : onglet dont il reprend les colonnes (leurs explications ne sont pas répétées) ;
 * - example : colonnes et lignes d'exemple (dates en AAAA-MM-JJ, nombres en nombres ; affichés dans la langue active).
 */
export const TUTORIAL_TABS = [
  {
    name: 'portfolio',
    required: true,
    pages: ['snapshot', 'envelopes', 'strategy', 'plan'],
    essential: ['date', 'asset', 'instrument', 'assets'],
    optional: ['sub', 'envelope', 'area', 'quantity', 'liabilities', 'invested', 'fees', 'rate', 'payment', 'end', 'ticker'],
    example: {
      columns: [...POSITION_COLUMNS, 'invested', 'fees', 'rate', 'payment', 'end'],
      rows: [
        ['2026-11-14', 'public equity', 'ETF', 'ETF MSCI World', 'PEA', 'World', 260, 27300, '', 22100, 0.2, '', '', ''],
        ['2026-11-14', 'public equity', 'Stocks', 'Apple', 'CTO', 'USA', 30, 6400, '', 4800, '', '', '', ''],
        ['2026-11-14', 'real estate', 'Residence', 'Apartment', '', 'France', 1, 250000, -180000, 230000, '', 1.6, 950, '2043-06-01'],
        ['2026-11-14', 'fiat', 'Cash', 'Savings account', '', 'France', '', 18000, '', '', '', '', '', ''],
      ],
    },
  },
  {
    name: 'history',
    required: false,
    pages: ['flow', 'performance', 'volatility', 'envelopes', 'snapshot', 'plan'],
    sameAs: 'portfolio',
    essential: ['date', 'asset', 'instrument', 'assets'],
    optional: ['sub', 'envelope', 'area', 'quantity', 'liabilities'],
    example: {
      columns: ['date', 'asset', 'instrument', 'quantity', 'assets', 'liabilities'],
      rows: [
        ['2026-10-01', 'public equity', 'ETF MSCI World', 254, 26200, ''],
        ['2026-10-01', 'real estate', 'Apartment', 1, 250000, -181200],
        ['2026-11-01', 'public equity', 'ETF MSCI World', 260, 27300, ''],
        ['2026-11-01', 'real estate', 'Apartment', 1, 250000, -180000],
      ],
    },
  },
  {
    name: 'inout',
    required: false,
    pages: ['performance', 'flow', 'plan'],
    essential: ['date', 'in'],
    optional: ['out', 'tax', 'wealth'],
    example: {
      columns: ['date', 'in', 'out', 'tax', 'wealth'],
      rows: [
        ['2026-10-01', 600, 0, 0, 'financial'],
        ['2026-11-01', 600, 200, 30, 'financial'],
        ['2026-11-05', 900, 0, 0, 'usage'],
      ],
    },
  },
  {
    name: 'budget',
    required: false,
    pages: ['budget'],
    essential: ['source', 'destination', 'value'],
    optional: [],
    example: {
      columns: ['source', 'destination', 'value'],
      rows: [
        ['Salary', 'Housing', 1200],
        ['Salary', 'Food', 500],
        ['Salary', 'Savings', 600],
      ],
    },
  },
  {
    name: 'envelopes',
    required: false,
    pages: ['envelopes'],
    essential: ['envelopeName', 'opened'],
    optional: ['contributions', 'ceiling', 'kind'],
    example: {
      columns: ['envelopeName', 'opened', 'contributions', 'ceiling', 'kind'],
      rows: [
        ['PEA', '2019-03-12', 24000, '', ''],
        ['Assurance vie', '2015-06-01', 30000, '', ''],
        ['Livret A', '2010-01-05', 22950, '', ''],
        ['Boursorama Vie', '2021-09-20', 8000, '', 'Assurance vie'],
      ],
    },
  },
  {
    name: 'income',
    required: false,
    pages: ['annualReview'],
    essential: ['incomeDate', 'amount'],
    optional: ['incomeType', 'incomeSource', 'incomeEnvelope'],
    example: {
      columns: ['incomeDate', 'incomeType', 'incomeSource', 'incomeEnvelope', 'amount'],
      rows: [
        ['2025-03-01', 'Rent', 'Rental apartment', '', 850],
        ['2025-05-20', 'Dividend', 'TotalEnergies', 'PEA', 240],
        ['2025-07-10', 'Dividend', 'SCPI', 'Assurance vie', 390],
        ['2025-12-31', 'Interest', 'Livret A', 'Livret A', 410],
      ],
    },
  },
  {
    name: 'stock',
    required: false,
    pages: ['strategy'],
    essential: ['instrument'],
    optional: ['ticker', 'sector', 'moat', 'rating', 'business', 'exchange', 'area', 'fees'],
    example: {
      columns: ['instrument', 'ticker', 'sector', 'moat', 'rating', 'business', 'exchange', 'area'],
      rows: [['Apple', 'AAPL', 'Technology', 'Wide', 'AA+', 'Hardware', 'NASDAQ', 'USA']],
    },
  },
]

/** Clés des colonnes dont l'onglet donne l'explication (celles d'un onglet `sameAs` sont déjà expliquées). */
export function explainedColumns(tab) {
  return tab.sameAs ? [] : [...tab.essential, ...tab.optional]
}

/**
 * Lien de copie de la feuille modèle, s'il en vient bien un de Google Sheets (https://docs.google.com/…/copy) :
 * le site n'ouvre aucune autre adresse reçue. '' sinon : la page explique alors comment créer une feuille vierge.
 * `email` : le compte Google connecté à Overfolio. Google fait la copie dans le Drive de ce compte (authuser), et pas
 * dans celui d'un autre compte ouvert dans le navigateur ; s'il n'y est pas ouvert, Google demande de s'y connecter.
 */
export function templateCopyUrl(value, email = '') {
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' || url.hostname !== 'docs.google.com' || !/^\/spreadsheets\/d\/[\w-]+\/copy$/.test(url.pathname)) {
      return ''
    }
    url.search = ''
    url.hash = ''
    if (email) url.searchParams.set('authuser', email)
    return url.href
  } catch {
    return ''
  }
}
