// Variables macroéconomiques américaines de la page Macro factors (/plan/projection/macro-factors), une ligne par année :
//
//   inflation   hausse des prix sur l'année, de décembre à décembre, en % : indice des prix à la consommation CPI-U
//               du Bureau of Labor Statistics (série mensuelle, sans correction des variations saisonnières), repris
//               par le jeu de données « cpi-us » de datasets/GitHub (https://github.com/datasets/cpi-us)
//   growth      croissance du PIB réel (dollars chaînés de 2017), en % : Bureau of Economic Analysis, repris par
//               « gdp-us » (https://github.com/datasets/gdp-us) ; « - » pour 1929, première année de la série
//   rate        taux des obligations d'État à 10 ans en décembre, en % : données de Robert Shiller (« Long Interest
//               Rate »), reprises par « s-and-p-500 » (https://github.com/datasets/s-and-p-500)
//
// Lignes produites en novembre 2026 à partir de ces trois fichiers. Mise à jour : ajouter la ligne de l'année écoulée
// (inflation de décembre à décembre, croissance annuelle publiée, taux de décembre). tests/macro.test.js vérifie
// quelques années connues (inflation de 1974, 1980 et 2022, récession de 2020, taux de fin 2020).

export const MACRO_SOURCES = [
  { name: 'Bureau of Labor Statistics (CPI-U)', url: 'https://github.com/datasets/cpi-us' },
  { name: 'Bureau of Economic Analysis (PIB réel)', url: 'https://github.com/datasets/gdp-us' },
  { name: 'Robert Shiller (taux à 10 ans)', url: 'https://github.com/datasets/s-and-p-500' },
]

// année, inflation, croissance, taux à 10 ans (décembre), en %
const RAW = `
1929 0.58 - 3.32
1930 -6.40 -8.5 3.34
1931 -9.32 -6.4 3.65
1932 -10.27 -12.9 3.34
1933 0.76 -1.2 3.14
1934 1.52 10.8 2.82
1935 2.99 8.9 2.66
1936 1.45 12.9 2.68
1937 2.86 5.1 2.57
1938 -2.78 -3.3 2.38
1939 0.00 8 2.22
1940 0.71 8.8 1.97
1941 9.93 17.7 2.42
1942 9.03 18.9 2.47
1943 2.96 17 2.48
1944 2.30 7.9 2.38
1945 2.25 -1 2.21
1946 18.13 -11.6 2.25
1947 8.84 -1.1 2.42
1948 2.99 4.1 2.32
1949 -2.07 -0.6 2.32
1950 5.93 8.7 2.55
1951 6.00 8 2.67
1952 0.75 4.1 2.82
1953 0.75 4.7 2.59
1954 -0.74 -0.6 2.51
1955 0.37 7.1 2.96
1956 2.99 2.1 3.59
1957 2.90 2.1 3.21
1958 1.76 -0.7 3.86
1959 1.73 6.9 4.69
1960 1.36 2.6 3.84
1961 0.67 2.6 4.06
1962 1.33 6.1 3.86
1963 1.64 4.4 4.13
1964 0.97 5.8 4.18
1965 1.92 6.5 4.62
1966 3.46 6.6 4.84
1967 3.04 2.7 5.70
1968 4.72 4.9 6.03
1969 6.20 3.1 7.65
1970 5.57 0.2 6.39
1971 3.27 3.3 5.93
1972 3.41 5.3 6.36
1973 8.71 5.6 6.74
1974 12.34 -0.5 7.43
1975 6.94 -0.2 8.00
1976 4.86 5.4 6.87
1977 6.70 4.6 7.69
1978 9.02 5.5 9.01
1979 13.29 3.2 10.39
1980 12.52 -0.3 12.84
1981 8.92 2.5 13.72
1982 3.83 -1.8 10.54
1983 3.79 4.6 11.83
1984 3.95 7.2 11.50
1985 3.80 4.2 9.26
1986 1.10 3.5 7.11
1987 4.43 3.5 8.99
1988 4.42 4.2 9.11
1989 4.65 3.7 7.84
1990 6.11 1.9 8.08
1991 3.06 -0.1 7.09
1992 2.90 3.5 6.77
1993 2.75 2.7 5.77
1994 2.67 4 7.81
1995 2.54 2.7 5.71
1996 3.32 3.8 6.30
1997 1.70 4.4 5.81
1998 1.61 4.5 4.65
1999 2.68 4.8 6.28
2000 3.39 4.1 5.24
2001 1.55 1 5.09
2002 2.38 1.7 4.03
2003 1.88 2.8 4.27
2004 3.26 3.8 4.23
2005 3.42 3.5 4.47
2006 2.54 2.8 4.56
2007 4.08 2 4.10
2008 0.09 0.1 2.42
2009 2.72 -2.6 3.59
2010 1.50 2.7 3.29
2011 2.96 1.6 1.98
2012 1.74 2.3 1.72
2013 1.50 2.1 2.90
2014 0.76 2.5 2.21
2015 0.73 2.9 2.24
2016 2.07 1.8 2.49
2017 2.11 2.5 2.40
2018 1.91 3 2.83
2019 2.29 2.6 1.86
2020 1.36 -2.1 0.93
2021 7.04 6.3 1.47
2022 6.45 2.4 3.62
2023 3.35 2.9 4.02
2024 2.89 3 4.39
2025 2.68 2.3 4.14
`

/** Années couvertes, et pour chacune : { inflation, growth, rate } en fractions (growth null en 1929). */
export const MACRO_YEARS = []
export const MACRO = { inflation: [], growth: [], rate: [] }

for (const line of RAW.trim().split('\n')) {
  const [year, inflation, growth, rate] = line.trim().split(/\s+/)
  MACRO_YEARS.push(Number(year))
  MACRO.inflation.push(Number(inflation) / 100)
  MACRO.growth.push(growth === '-' ? null : Number(growth) / 100)
  MACRO.rate.push(Number(rate) / 100)
}
