// Rendements annuels du bitcoin, pour la frontière avec un actif diversifiant (Plan > Allocation, lib/diversifier.js) :
// période « 10 dernières années », onglet Bitcoin et part en cryptos de ton portefeuille.
//
// Source : ChartRow, « Bitcoin returns by year » (https://chartrow.com/quote/btc-usd/returns), relevé de juillet 2026.
// Rendement d'une année civile : dernier cours de l'année sur le dernier cours de l'année précédente, en dollars, en %.
// Les sources diffèrent de quelques points selon la bourse et l'heure de clôture retenues (2017 : +1 328 % ici,
// +1 369 % chez CoinMarketCap) : l'ordre de grandeur, très volatil, compte plus que la décimale.
// Le site ne garde pas les années d'avant 2014 (marché minuscule, cotations peu fiables). lib/diversifier.js les
// compte en rendements logarithmiques, ln(1 + r), pour que 2017 n'écrase pas la moyenne.
//
// Mise à jour : ajouter la ligne de l'année écoulée en bas de RAW (même source), en même temps que lib/backtestData.js.

export const SOURCE = {
  name: 'ChartRow',
  url: 'https://chartrow.com/quote/btc-usd/returns',
  updated: '2026-07',
}

const RAW = `
2014 -56.4
2015 35.3
2016 125.3
2017 1327.7
2018 -72.2
2019 88.2
2020 301.4
2021 59.7
2022 -64.2
2023 155.5
2024 121.6
2025 -6.5
`

/** Rendements par année, en fractions : { 2014: -0.564, … }. */
export const BITCOIN_RETURNS = Object.fromEntries(
  RAW.trim()
    .split('\n')
    .map((line) => line.trim().split(/\s+/).map(Number))
    .map(([year, value]) => [year, value / 100]),
)

/** Première et dernière années disponibles. */
export const BITCOIN_FIRST_YEAR = Math.min(...Object.keys(BITCOIN_RETURNS).map(Number))
export const BITCOIN_LAST_YEAR = Math.max(...Object.keys(BITCOIN_RETURNS).map(Number))
