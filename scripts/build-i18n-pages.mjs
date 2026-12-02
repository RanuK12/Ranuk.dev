#!/usr/bin/env node
/**
 * Genera las versiones /en/ y /it/ del sitio y regenera sitemap.xml.
 *
 * El sitio ya declaraba <link rel="alternate" hreflang="en" href="https://ranuk.dev/en/">, pero esas
 * URLs devolvian 404: el idioma vivia solo en localStorage, asi que para Google habia una sola pagina
 * en espanol y tres alternates rotos. Esto crea las paginas de verdad — mismo HTML, <html lang> propio,
 * canonical propio y rutas relativas corregidas — para que cada idioma compita por su busqueda.
 *
 * El contenido lo sigue pintando js/i18n.js en el cliente a partir de document.documentElement.lang.
 *
 * Uso: node scripts/build-i18n-pages.mjs
 */
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://ranuk.dev';
const LANGS = ['en', 'it'];          // 'es' es la raiz del sitio
const ALL = ['es', ...LANGS];

/** Paginas fuente. `path` es la URL relativa a la raiz (tambien la ruta en disco). */
const PAGES = [
  { path: 'index.html', url: '', priority: '1.0' },
  { path: 'ranuk-it/index.html', url: 'ranuk-it/', priority: '0.9' },
  { path: 'ranuk-it/trading-bots/index.html', url: 'ranuk-it/trading-bots/', priority: '0.8' },
  { path: 'ranuk-it/ada/index.html', url: 'ranuk-it/ada/', priority: '0.8' },
];

/** <title> y meta description por pagina e idioma. Lo que Google muestra en el resultado. */
const META = {
  'index.html': {
    es: ['Emilio Ranucoli — Desarrollo Web, Agentes de IA & Software a Medida | Ranuk IT Solutions',
         'Desarrollador Full-Stack y ML Engineer (ex Booking.com y Accenture). Landing pages de alto impacto por $400 USD en 48h, agentes de voz IA a 180ms y desarrollo de software a medida. Calidad premium directa.'],
    en: ['Emilio Ranucoli — Web Development, Voice AI Agents & Custom Software | Ranuk IT Solutions',
         'Full-Stack Developer & ML Engineer (ex Booking.com, Accenture). High-converting landing pages ($400 USD / 48h), 180ms Voice AI Agents and custom enterprise software. Direct senior engineering.'],
    it: ['Emilio Ranucoli — Sviluppo Web, Agenti IA Vocali & Software su Misura | Ranuk IT Solutions',
         'Sviluppatore Full-Stack & ML Engineer (ex Booking.com, Accenture). Landing page ad alta conversione da $400 USD in 48h, agenti vocali IA a 180ms e software su misura.'],
  },
  'ranuk-it/index.html': {
    es: ['Ranuk IT Solutions — Software a medida, ML y automatización',
         'Software a medida, machine learning aplicado y agentes de IA para pymes. Trabajás directo con el ingeniero que escribe el código: ex Booking.com y Accenture.'],
    en: ['Ranuk IT Solutions — Custom Software, ML & AI Automation',
         'Custom software, applied machine learning and AI agents for SMEs. Work directly with the engineer who writes the code: ex Booking.com and Accenture.'],
    it: ['Ranuk IT Solutions — Software su misura, ML e automazione',
         'Software su misura, machine learning applicato e agenti IA per PMI. Lavori direttamente con l\'ingegnere che scrive il codice: ex Booking.com e Accenture.'],
  },
  'ranuk-it/trading-bots/index.html': {
    es: ['Trading Bots Automatizados — Operá 24/7 sin emociones | Ranuk IT',
         'Bots de trading a medida en Python con Backtrader y ccxt: backtesting con datos reales, paper trading y ejecución 24/7. El código es tuyo.'],
    en: ['Automated Trading Bots — Trade 24/7 without emotions | Ranuk IT',
         'Custom trading bots in Python with Backtrader and ccxt: backtesting on real data, paper trading and 24/7 execution. You own the code.'],
    it: ['Trading Bot Automatizzati — Opera 24/7 senza emozioni | Ranuk IT',
         'Trading bot su misura in Python con Backtrader e ccxt: backtesting su dati reali, paper trading ed esecuzione 24/7. Il codice è tuo.'],
  },
  'ranuk-it/ada/index.html': {
    es: ['Auditoría ADA/WCAG 2.1 AA | Ranuk IT Solutions',
         'Auditoría ADA y WCAG 2.1 AA para sitios web: escaneo gratis con axe-core, pruebas con NVDA y JAWS, informe priorizado y remediación. Informe desde USD 9, corrección por USD 199.'],
    en: ['ADA / WCAG 2.1 AA Accessibility Audit | Ranuk IT Solutions',
         'ADA and WCAG 2.1 AA audits for websites: free axe-core scan, NVDA and JAWS testing, prioritized report and remediation. Report from USD 9, fixes for USD 199.'],
    it: ['Audit di Accessibilità ADA / WCAG 2.1 AA | Ranuk IT Solutions',
         'Audit ADA e WCAG 2.1 AA per siti web: scansione gratuita con axe-core, test con NVDA e JAWS, report prioritizzato e correzioni. Report da 9 USD, correzioni a 199 USD.'],
  },
};

/**
 * URLs viejas que se mudaron. GitHub Pages no tiene 301 del lado servidor, asi que se deja un stub con
 * canonical + meta refresh 0 + location.replace (Google lo trata como redirect permanente). Si algun
 * dia se agrega una Redirect Rule en Cloudflare para estas rutas, el stub queda de respaldo.
 */
const REDIRECTS = [
  { from: 'ranuk-it/trading-bots.html', to: 'ranuk-it/trading-bots/' },  // 2026-10-05, NEXUS
];

/**
 * h1 por idioma, en el HTML estatico. Google lee el h1 sin ejecutar JS (o antes de ejecutarlo), asi
 * que /en/ mostraba el titular en castellano y /ranuk-it/ (es) en ingles. Se toma el texto de
 * js/i18n.js para los nodos data-i18n dentro de cada <h1>. Solo el h1: el resto lo sigue pintando
 * el cliente. [synapse:seo-2026-10-05]
 */
const I18N_SRC = readFileSync(join(ROOT, 'js/i18n.js'), 'utf8');
const T = new Function(I18N_SRC.replace(/^const translations = /m, 'return ').split('\nclass I18n')[0]
  .replace(/;\s*const LANGS[\s\S]*$/, ';'))();

function bakeH1(html, lang) {
  const dict = T[lang] || {};
  return html.replace(/<h1\b[^>]*>[\s\S]*?<\/h1>/gi, (h1) => {
    const own = h1.match(/^<h1\b[^>]*\bdata-i18n="([^"]+)"[^>]*>/i);
    if (own && dict[own[1]]) {
      return h1.replace(/^(<h1\b[^>]*>)[\s\S]*(<\/h1>)$/i, (m, open, close) => `${open}\n        ${dict[own[1]]}\n      ${close}`);
    }
    return h1.replace(/(<(span|em|strong)\b[^>]*\bdata-i18n="([^"]+)"[^>]*>)[\s\S]*?(<\/\2>)/gi,
      (m, open, tag, key, close) => (dict[key] ? `${open}${dict[key]}${close}` : m));
  });
}

const canonicalFor = (lang, url) => `${SITE}/${lang === 'es' ? '' : lang + '/'}${url}`;
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

/**
 * Prefija con ../ las rutas relativas a ARCHIVOS: css, js, assets y data viven en la raiz, y la
 * pagina baja un nivel al entrar en /en/ o /it/.
 *
 * Los links a otras PAGINAS se dejan como estan a proposito: href="ranuk-it/" desde /en/ tiene que
 * llevar a /en/ranuk-it/, no sacarte del idioma. Ese fue el bug de la primera pasada.
 */
const ASSET = /^(css|js|assets|data|vendor)\/|\.(css|js|mjs|png|jpe?g|svg|webp|gif|ico|webmanifest|json|xml|txt|pdf|woff2?)$/;
const isAsset = (path) => ASSET.test(path.split('?')[0].replace(/^(\.\.\/)+/, ''));

function reroot(html) {
  return html.replace(/\b(href|src|content|poster|srcset)="((?!https?:|\/\/|\/|#|mailto:|tel:|data:)[^"]+)"/g,
    (m, attr, path) => isAsset(path) ? `${attr}="../${path}"` : m);
}

function altLinks(url) {
  return ALL.map((l) => `    <link rel="alternate" hreflang="${l}" href="${canonicalFor(l, url)}">`)
    .concat(`    <link rel="alternate" hreflang="x-default" href="${canonicalFor('es', url)}">`)
    .join('\n');
}

/** Reescribe head: lang, title, description, canonical y alternates. */
function localize(html, { lang, url, path }) {
  const [title, desc] = META[path][lang];

  html = html.replace(/<html([^>]*)\slang="[^"]*"/i, `<html$1 lang="${lang}"`);
  html = bakeH1(html, lang);
  html = html.replace(/<title([^>]*)>[\s\S]*?<\/title>/i, `<title$1>${esc(title)}</title>`);
  html = html.replace(/(<meta\s+name="description"\s+content=")[^"]*(")/i, `$1${esc(desc)}$2`);
  html = html.replace(/(<meta\s+property="og:title"\s+content=")[^"]*(")/i, `$1${esc(title)}$2`);
  html = html.replace(/(<meta\s+property="og:description"\s+content=")[^"]*(")/i, `$1${esc(desc)}$2`);
  html = html.replace(/(<meta\s+(?:name|property)="twitter:description"\s+content=")[^"]*(")/i, `$1${esc(desc)}$2`);
  // og:url = canonical del idioma (antes /en/ y /it/ compartian el og:url de la version es).
  html = html.replace(/(<meta\s+property="og:url"\s+content=")[^"]*(")/i, `$1${canonicalFor(lang, url)}$2`);
  html = html.replace(/(<meta\s+property="og:locale"\s+content=")[^"]*(")/i,
    `$1${{ es: 'es_ES', en: 'en_US', it: 'it_IT' }[lang]}$2`);

  // canonical + alternates: se borran los que hubiera y se escribe el juego completo.
  html = html.replace(/[ \t]*<link[^>]*rel="canonical"[^>]*>\n?/gi, '');
  html = html.replace(/[ \t]*<link[^>]*hreflang="[^"]*"[^>]*>\n?/gi, '');
  html = html.replace(/<\/head>/i,
    `    <link rel="canonical" href="${canonicalFor(lang, url)}">\n${altLinks(url)}\n</head>`);
  return html;
}

// ── Generar ──────────────────────────────────────────────────────────────────
for (const lang of LANGS) rmSync(join(ROOT, lang), { recursive: true, force: true });

let written = 0;
for (const page of PAGES) {
  const source = readFileSync(join(ROOT, page.path), 'utf8');
  // La version espanola (raiz) tambien se normaliza: sus alternates apuntaban a 404.
  writeFileSync(join(ROOT, page.path), localize(source, { ...page, lang: 'es' }), 'utf8');
  for (const lang of LANGS) {
    const out = join(ROOT, lang, page.path);
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, localize(reroot(source), { ...page, lang }), 'utf8');
    written++;
  }
}

// ── Stubs de redirect (despues de generar: el rmSync de arriba borra /en/ y /it/) ──
const MOVED = { es: 'Esta página se mudó a', en: 'This page has moved to', it: 'Questa pagina è stata spostata su' };
for (const r of REDIRECTS) {
  for (const lang of ALL) {
    const to = canonicalFor(lang, r.to);
    const out = join(ROOT, lang === 'es' ? '' : lang, r.from);
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<title>Trading Bots — Ranuk IT Solutions</title>
<link rel="canonical" href="${to}">
<meta http-equiv="refresh" content="0; url=${to}">
<script>location.replace(${JSON.stringify(to)} + location.search + location.hash);</script>
</head>
<body>
<p>${MOVED[lang]} <a href="${to}">${to}</a>.</p>
</body>
</html>
`, 'utf8');
  }
}

// ── sitemap.xml ──────────────────────────────────────────────────────────────
// Sin <lastmod> a proposito: una fecha generada en cada build hace que el sitemap cambie todos los
// dias sin que cambie el contenido — Google ignora esas fechas y el check de CI daria rojo cada dia.
const STANDALONE = [
  { url: 'debates/', priority: '0.9' },
  { url: 'closer/', priority: '0.9' },
  { url: 'arena/', priority: '0.9' },
  { url: 'portfolio/', priority: '0.9' },
  { url: 'privacy/', priority: '0.5' },
  { url: 'terms/', priority: '0.5' },
];

const urls = PAGES.flatMap((p) => ALL.map((lang) => `  <url>
    <loc>${canonicalFor(lang, p.url)}</loc>
    <changefreq>monthly</changefreq>
    <priority>${p.priority}</priority>
${ALL.map((l) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${canonicalFor(l, p.url)}"/>`).join('\n')}
    <xhtml:link rel="alternate" hreflang="x-default" href="${canonicalFor('es', p.url)}"/>
  </url>`));

const standaloneUrls = STANDALONE.map((p) => `  <url>
    <loc>${SITE}/${p.url}</loc>
    <changefreq>monthly</changefreq>
    <priority>${p.priority}</priority>
  </url>`);

writeFileSync(join(ROOT, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:xhtml="http://www.w3.org/1999/xhtml">
${[...urls, ...standaloneUrls].join('\n')}
</urlset>
`, 'utf8');

console.log(`i18n pages: ${written} generadas (${LANGS.join(', ')}), ${PAGES.length} normalizadas en es`);
console.log(`sitemap.xml: ${PAGES.length * ALL.length + STANDALONE.length} URLs`);
