// Site installable sur téléphone : fichiers écrits à la racine du site par le plugin « installable » de vite.config.ts.
// - manifest.webmanifest : nom, couleurs, icônes et plein écran de l'application ;
// - offline.html : page affichée par public/sw.js quand le réseau manque.
// Couleurs de src/lib/theme.js et textes de src/i18n : aucun des deux n'est recopié ici.

import { COLORS } from '../src/lib/theme.js'

/** Contenu de manifest.webmanifest. `description` : phrase dans la langue par défaut du site. */
export function manifest(description) {
  return {
    id: '/',
    name: 'Overfolio',
    short_name: 'Overfolio',
    description,
    lang: 'fr',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: COLORS.paper.light,
    theme_color: COLORS.paper.light,
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}

/**
 * Page « hors ligne », sans aucun fichier à charger (sauf le logo, gardé par sw.js). `texts` : { fr, en, th }, la rubrique
 * `offline` de chaque fichier de langue. `keys` : clés des préférences (lib/preferences.js) { theme, locale }.
 */
export function offlinePage(texts, keys) {
  const json = (value) => JSON.stringify(value).replace(/</g, '\\u003c')
  const { paper, ink, 'ink-2': ink2, accent, 'on-accent': onAccent } = COLORS
  const vars = (mode) =>
    `--paper:${paper[mode]};--ink:${ink[mode]};--ink-2:${ink2[mode]};--accent:${accent[mode]};--on-accent:${onAccent[mode]}`
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="theme-color" content="${paper.light}">
<title>Overfolio</title>
<style>
:root{color-scheme:light;${vars('light')}}
:root.dark{color-scheme:dark;${vars('dark')}}
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:var(--paper);color:var(--ink);font:1.0625rem/1.6 Inter,system-ui,sans-serif}
main{max-width:22rem;padding:2rem;text-align:center}
h1{font-size:1.5rem;line-height:1.25;margin:1.5rem 0 .5rem}
p{margin:0 0 1.5rem;color:var(--ink-2)}
button{min-height:3rem;padding:0 1.5rem;border:0;border-radius:.5rem;background:var(--accent);color:var(--on-accent);font:inherit;font-weight:600}
</style>
</head>
<body>
<main>
<img src="/logo.svg" alt="" width="72" height="72">
<h1 id="title">${texts.fr.title}</h1>
<p id="text">${texts.fr.text}</p>
<button id="retry" type="button">${texts.fr.retry}</button>
</main>
<script>
(function(){
var texts=${json(texts)},keys=${json(keys)};
function read(key){try{return localStorage.getItem(key)}catch(e){return null}}
var lang=read(keys.locale)||(navigator.language||'fr').slice(0,2);
if(!texts[lang])lang='fr';
document.documentElement.lang=lang;
['title','text','retry'].forEach(function(id){document.getElementById(id).textContent=texts[lang][id]});
var theme=read(keys.theme);
if(theme==='dark'||(theme!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches)){
document.documentElement.classList.add('dark');
document.querySelector('meta[name="theme-color"]').content=${json(paper.dark)};
}
function reload(){location.reload()}
document.getElementById('retry').addEventListener('click',reload);
addEventListener('online',reload);
})()
</script>
</body>
</html>
`
}
