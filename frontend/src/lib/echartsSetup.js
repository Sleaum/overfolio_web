// Enregistre uniquement les morceaux d'ECharts utilisés par les graphiques (le reste n'est pas embarqué), et les
// thèmes clair et sombre du site (lib/echartsThemes.js).
// main.ts en enregistre déjà une partie pour l'ancienne page Board ; enregistrer deux fois est sans effet.

import { use } from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { BarChart, HeatmapChart, LineChart, MapChart, PieChart, SankeyChart, ScatterChart, SunburstChart } from 'echarts/charts'
import {
  DataZoomComponent,
  GeoComponent,
  GraphicComponent,
  GridComponent,
  LegendComponent,
  MarkAreaComponent,
  MarkLineComponent,
  MarkPointComponent,
  TitleComponent,
  TooltipComponent,
  VisualMapComponent,
} from 'echarts/components'
import { registerThemes } from './echartsThemes.js'

use([
  CanvasRenderer,
  BarChart,
  HeatmapChart, // page Performance : performance de chaque mois
  LineChart,
  MapChart,
  PieChart,
  SankeyChart,
  ScatterChart,
  SunburstChart,
  DataZoomComponent,
  GeoComponent,
  GraphicComponent,
  GridComponent,
  LegendComponent,
  MarkAreaComponent, // Your plan : les phases
  MarkLineComponent,
  MarkPointComponent, // Your plan : « épuisé en »
  TitleComponent,
  TooltipComponent,
  VisualMapComponent,
])

registerThemes()
