#!/usr/bin/env node
/**
 * Genera las versiones /en/ y /it/ del sitio con PRE-RENDERIZADO ESTÁTICO COMPLETO de i18n
 * (title, meta description, H1, todo el body con data-i18n, placeholders, lang-btn activo,
 * JSON-LD localizado, canonical, hreflang) y regenera sitemap.xml.
 *
 * Uso: node scripts/build-i18n-pages.mjs
 */
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://ranuk.dev';
const LANGS = ['en', 'it'];          // 'es' es la raiz del sitio
const ALL = ['es', ...LANGS];

/** Paginas fuente multi-idioma. `path` es la ruta en disco relativa a la raiz. */
const PAGES = [
  { path: 'index.html', url: '', priority: '1.0' },
  { path: 'ranuk-it/index.html', url: 'ranuk-it/', priority: '0.9' },
  { path: 'ranuk-it/trading-bots/index.html', url: 'ranuk-it/trading-bots/', priority: '0.8' },
  { path: 'ranuk-it/ada/index.html', url: 'ranuk-it/ada/', priority: '0.9' },
  { path: 'portfolio/index.html', url: 'portfolio/', priority: '0.9' },
  { path: 'projects/shiftpos/index.html', url: 'projects/shiftpos/', priority: '0.9' },
];

/** Paginas standalone (sin prefijo /en/ ni /it/). */
const STANDALONE = [
  { url: 'debates/', priority: '0.9' },
  { url: 'closer/', priority: '0.9' },
  { url: 'arena/', priority: '0.9' },
  { url: 'accesibilidad/', priority: '0.9' },
  { url: 'accessibilita/', priority: '0.9' },
  { url: 'privacy/', priority: '0.5' },
  { url: 'terms/', priority: '0.5' },
];

/** <title> y meta description por pagina e idioma (Batch 1 SEO Factory optimizado). */
const META = {
  'index.html': {
    es: ['Emilio Ranucoli — Desarrollo Web, Agentes de IA & Software a Medida | Ranuk IT Solutions',
         'Desarrollador Full-Stack y ML Engineer (ex Booking.com y Accenture). Landing pages de alto impacto por $400 USD en 48–72h, agentes de voz IA de baja latencia y software a medida.'],
    en: ['Emilio Ranucoli — Senior Python, ML Engineer & Custom Software | Ranuk IT Solutions',
         'Full-Stack Developer & ML Engineer (ex Booking.com & Accenture). Fast custom landing pages ($400 USD / 48–72h), low-latency Voice AI Agents, and mission-critical software.'],
    it: ['Emilio Ranucoli — Sviluppatore Python, ML Engineer & Software su Misura | Ranuk IT',
         'Full-Stack Developer e ML Engineer (ex Booking.com e Accenture Roma). Landing page da $400 USD in 48–72h, agenti vocali IA a bassa latenza e software su misura per PMI.'],
  },
  'ranuk-it/index.html': {
    es: ['Ranuk IT Solutions — Software a Medida, Python y Machine Learning para Pymes',
         'Software a medida, Machine Learning aplicado y agentes de IA para pymes. Trabajás directo con el ingeniero que escribe el código: ex Booking.com y Accenture.'],
    en: ['Boutique Python, Machine Learning & Custom Software Studio | Ranuk IT Solutions',
         'Work directly with a senior Python & ML Engineer (ex Booking.com & Accenture). Custom software, applied ML, AI voice agents and legacy modernization — 100% code ownership.'],
    it: ['Sviluppo Software su Misura, Python e Machine Learning per PMI | Ranuk IT',
         'Sviluppo software su misura, Machine Learning applicato e agenti IA per PMI. Lavori direttamente con un ingegnere ex Booking.com e Accenture (Roma): codice proprietario, zero intermediari.'],
  },
  'ranuk-it/trading-bots/index.html': {
    es: ['Desarrollo de Bots de Trading en Python (Backtrader & ccxt) | Ranuk IT',
         'Desarrollo a medida de bots de trading automatizado en Python con Backtrader y ccxt (Binance, Coinbase, Kraken). Backtesting con datos reales, paper trading y código 100% tuyo.'],
    en: ['Custom Python Trading Bot Development (Backtrader & ccxt) | Ranuk IT',
         'Hire a senior ML engineer (ex Booking.com & Accenture) to build custom Python trading bots with Backtrader and ccxt. Realistic backtesting, paper trading, 24/7 execution. You own 100% of the code.'],
    it: ['Sviluppo Trading Bot Python su Misura (Backtrader & ccxt) | Ranuk IT',
         'Sviluppo di trading bot automatizzati in Python con Backtrader e ccxt (Binance, Coinbase, Kraken). Backtesting rigoroso, paper trading ed esecuzione 24/7. Il codice resta tuo al 100%.'],
  },
  'ranuk-it/ada/index.html': {
    es: ['Auditoría de Accesibilidad Web ADA / WCAG 2.1 AA — Precio Fijo | Ranuk IT',
         'Auditoría técnica ADA, EAA y WCAG 2.1 AA con precio cerrado: escáner automático en vivo (desde $9), auditoría manual con NVDA/JAWS y remediación en código ($800–$2,500 USD).'],
    en: ['ADA & WCAG 2.1 AA Accessibility Audit (Flat Pricing) | Ranuk IT Solutions',
         'Automated axe-core edge scan (from $9) plus manual ADA / WCAG 2.1 AA audits with keyboard & NVDA/JAWS testing and real code remediation ($800–$2,500 USD). No fake overlay widgets.'],
    it: ['Audit Accessibilità Web WCAG 2.1 AA ed EAA per PMI | Ranuk IT Solutions',
         'Audit tecnico WCAG 2.1 AA per adeguamento EAA (D.Lgs. 82/2022): scansione automatica live (da 9 €), test manuali da tastiera/screen reader e rimediazione reale sul codice ($800–$2,500).'],
  },
  'portfolio/index.html': {
    es: ['Landing Page Profesional en 48–72h ($400 USD) — Sin WordPress | Ranuk IT Solutions',
         'Landing page profesional a medida en código nativo por $400 USD en 48–72h. Sin WordPress inflado, Lighthouse 95+ y trato directo con Emilio Ranucoli (ex Booking.com y Accenture).'],
    en: ['Fast Custom Landing Page in 48–72h ($400 USD) — No WordPress | Ranuk IT Solutions',
         'Custom hand-coded landing pages for businesses in 48–72h for $400 USD flat. Zero bloated WordPress, Lighthouse 95+, direct senior engineer (ex Booking.com & Accenture).'],
    it: ['Landing Page Professionale su Misura in 48–72h ($400 USD) — Senza WordPress | Ranuk IT',
         'Landing page veloci in codice nativo per aziende a $400 USD in 48–72h. Niente WordPress lento, Lighthouse 95+, lavoro diretto con ingegnere ex Booking.com e Accenture.'],
  },
  'projects/shiftpos/index.html': {
    es: ['Ranuk ShiftPOS™ × SkiLagorai — Caso de Éxito Enterprise (2.060 m) | Ranuk IT Solutions',
         'Cómo diseñamos y desplegamos Ranuk ShiftPOS™ en producción diaria para SkiLagorai (Passo Brocon, Dolomitas): fichaje táctil multi-sede en Go (<15 MB RAM), Data Science <1ms y Excel 25 hojas.'],
    en: ['Ranuk ShiftPOS™ × SkiLagorai — Enterprise Case Study (Italian Alps, 2,060m) | Ranuk IT',
         'How Ranuk IT Solutions built and deployed Ranuk ShiftPOS™ in live daily production for Italian ski resort SkiLagorai: Go native kiosk (<15 MB RAM), multi-chalet sync, <1ms Data Science & 25-sheet Excel payroll.'],
    it: ['Ranuk ShiftPOS™ × SkiLagorai — Case Study Enterprise (Passo Brocon, 2.060 m) | Ranuk IT',
         'Come abbiamo progettato e messo in produzione Ranuk ShiftPOS™ per SkiLagorai · Funivie Lagorai S.p.A.: timbratura touch multi-sede in Go (<15 MB RAM), D.Lgs. 66/2003, Data Science <1ms ed Excel 25 fogli.'],
  },
};

const REDIRECTS = [
  { from: 'ranuk-it/trading-bots.html', to: 'ranuk-it/trading-bots/' },
];

// Cargar diccionario de traducciones js/i18n.js
const I18N_SRC = readFileSync(join(ROOT, 'js/i18n.js'), 'utf8');
const T = new Function(
  I18N_SRC.replace(/^const translations = /m, 'return ').split('\nclass I18n')[0]
    .replace(/;\s*const LANGS[\s\S]*$/, ';')
)();

const canonicalFor = (lang, url) => `${SITE}/${lang === 'es' ? '' : lang + '/'}${url}`;
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

/**
 * Reemplaza en build-time TODOS los elementos HTML con data-i18n="key" respetando
 * etiquetas anidadas del mismo tipo (ej. <div> dentro de <div> o <span> dentro de <span>).
 */
function bakeAllDataI18n(html, lang) {
  const dict = T[lang] || {};
  const openTagRe = /<([a-zA-Z][a-zA-Z0-9-]*)\b([^>]*?\bdata-i18n="([^"]+)"[^>]*)>/g;

  let out = '';
  let lastIndex = 0;
  let match;

  while ((match = openTagRe.exec(html)) !== null) {
    const [fullOpen, tagName, attrs, key] = match;
    const replacement = dict[key];
    if (typeof replacement !== 'string' || !replacement) continue;

    // Self-closing tag check
    if (fullOpen.endsWith('/>')) continue;

    // Find matching closing tag accounting for nested tags of the same tagName
    const startInner = match.index + fullOpen.length;
    const tagScan = new RegExp(`<(\\/?)${tagName}\\b[^>]*>`, 'gi');
    tagScan.lastIndex = startInner;

    let depth = 1;
    let endInner = -1;
    let endFull = -1;
    let scanMatch;

    while ((scanMatch = tagScan.exec(html)) !== null) {
      const isClose = scanMatch[1] === '/';
      const isSelfClose = scanMatch[0].endsWith('/>');
      if (isClose) {
        depth--;
        if (depth === 0) {
          endInner = scanMatch.index;
          endFull = scanMatch.index + scanMatch[0].length;
          break;
        }
      } else if (!isSelfClose) {
        depth++;
      }
    }

    if (endInner === -1) continue;

    out += html.slice(lastIndex, startInner) + replacement + html.slice(endInner, endFull);
    lastIndex = endFull;
    openTagRe.lastIndex = endFull;
  }

  out += html.slice(lastIndex);

  // data-i18n-placeholder="key"
  out = out.replace(/<([^>]+?\bdata-i18n-placeholder="([^"]+)"[^>]*)>/g, (m, inner, key) => {
    const val = dict[key];
    if (typeof val !== 'string' || !val) return m;
    if (/\bplaceholder="[^"]*"/i.test(inner)) {
      return '<' + inner.replace(/\bplaceholder="[^"]*"/i, () => `placeholder="${esc(val)}"`) + '>';
    }
    return `<${inner} placeholder="${esc(val)}">`;
  });

  // Activar el boton de idioma correcto en el HTML estatico
  out = out.replace(/<button\b([^>]*\bclass="[^"]*\blang-btn\b[^"]*"[^>]*)>/gi, (m, attrs) => {
    const langMatch = attrs.match(/\bdata-lang="(en|es|it)"/i);
    if (!langMatch) return m;
    const isTarget = langMatch[1].toLowerCase() === lang;
    let next = attrs;
    if (/\bclass="([^"]*)"/i.test(next)) {
      next = next.replace(/\bclass="([^"]*)"/i, (_, cls) => {
        const parts = cls.split(/\s+/).filter((c) => c && c !== 'active');
        if (isTarget) parts.push('active');
        return `class="${parts.join(' ')}"`;
      });
    }
    if (/\baria-pressed="[^"]*"/i.test(next)) {
      next = next.replace(/\baria-pressed="[^"]*"/i, `aria-pressed="${isTarget ? 'true' : 'false'}"`);
    }
    return `<button${next}>`;
  });

  // Hidden lang inputs (ej. audit.ranuk.dev form en /ada/)
  out = out.replace(/(<input\b[^>]*\bname="lang"[^>]*\bvalue=")(?:es|en|it)("[^>]*>)/gi, `$1${lang}$2`);
  out = out.replace(/(<input\b[^>]*\bvalue=")(?:es|en|it)("[^>]*\bname="lang"[^>]*>)/gi, `$1${lang}$2`);

  // Localized video src if data-video-{lang} attribute is present
  out = out.replace(new RegExp(`(<video\\b[^>]*\\bdata-video-${lang}="([^"]+)"[^>]*>)`, 'gi'), (m, full, vidSrc) => {
    if (/(?<![a-zA-Z0-9-])src="[^"]*"/i.test(full)) {
      return full.replace(/(?<![a-zA-Z0-9-])src="[^"]*"/i, `src="${vidSrc}"`);
    }
    return full;
  });

  return out;
}

/**
 * Prefija con ../ las rutas relativas a ARCHIVOS y a paginas STANDALONE (closer/, arena/,
 * debates/, privacy/, terms/) cuando la pagina vive dentro de /en/ o /it/.
 * Los links a paginas multi-idioma (ranuk-it/, portfolio/, projects/shiftpos/) se mantienen
 * relativos para que el usuario permanezca en el mismo idioma.
 */
const ASSET_OR_STANDALONE = /^(?:css|js|assets|data|vendor|debates|closer|arena|privacy|terms)(?:\/|$)|\.(css|js|mjs|png|jpe?g|svg|webp|gif|ico|webmanifest|json|xml|txt|pdf|woff2?|mp4|webm|mp3|wav)$/i;
const isRerootTarget = (path) => {
  const clean = path.split('?')[0].split('#')[0].replace(/^(\.\.\/)+/, '');
  return ASSET_OR_STANDALONE.test(clean);
};

function reroot(html) {
  return html.replace(/(?<![a-zA-Z0-9-])(href|src|srcset|poster|content|data-video-es|data-video-en|data-video-it|data-src)="((?!https?:|\/\/|\/|#|mailto:|tel:|data:)[^"]+)"/g,
    (m, attr, path) => (isRerootTarget(path) ? `${attr}="../${path}"` : m));
}

function altLinks(url) {
  return ALL.map((l) => `    <link rel="alternate" hreflang="${l}" href="${canonicalFor(l, url)}">`)
    .concat(`    <link rel="alternate" hreflang="x-default" href="${canonicalFor('es', url)}">`)
    .join('\n');
}

/** Localiza bloques <script type="application/ld+json" data-i18n-jsonld="key"> si existen */
function localizeJsonLd(html, lang) {
  const dict = T[lang] || {};
  return html.replace(
    /<script\b([^>]*type="application\/ld\+json"[^>]*data-i18n-jsonld="([^"]+)"[^>]*)>[\s\S]*?<\/script>/gi,
    (m, attrs, key) => {
      const val = dict[key];
      if (!val) return m;
      return `<script${attrs}>\n${val}\n    </script>`;
    }
  );
}

/** Reescribe head y pre-renderiza estaticamente el body para el idioma objetivo. */
function localize(html, { lang, url, path }) {
  const [title, desc] = META[path][lang];
  const eTitle = esc(title);
  const eDesc = esc(desc);
  const canon = canonicalFor(lang, url);
  const loc = { es: 'es_ES', en: 'en_US', it: 'it_IT' }[lang];

  html = html.replace(/<html([^>]*)\slang="[^"]*"/i, (_, a) => `<html${a} lang="${lang}"`);
  html = bakeAllDataI18n(html, lang);
  html = localizeJsonLd(html, lang);
  html = html.replace(/<title([^>]*)>[\s\S]*?<\/title>/i, (_, a) => `<title${a}>${eTitle}</title>`);
  html = html.replace(/(<meta\s+name="description"\s+content=")[^"]*(")/i, (_, a, b) => `${a}${eDesc}${b}`);
  html = html.replace(/(<meta\s+property="og:title"\s+content=")[^"]*(")/i, (_, a, b) => `${a}${eTitle}${b}`);
  html = html.replace(/(<meta\s+property="og:description"\s+content=")[^"]*(")/i, (_, a, b) => `${a}${eDesc}${b}`);
  html = html.replace(/(<meta\s+(?:name|property)="twitter:title"\s+content=")[^"]*(")/i, (_, a, b) => `${a}${eTitle}${b}`);
  html = html.replace(/(<meta\s+(?:name|property)="twitter:description"\s+content=")[^"]*(")/i, (_, a, b) => `${a}${eDesc}${b}`);
  html = html.replace(/(<meta\s+property="og:url"\s+content=")[^"]*(")/i, (_, a, b) => `${a}${canon}${b}`);
  html = html.replace(/(<meta\s+property="og:locale"\s+content=")[^"]*(")/i, (_, a, b) => `${a}${loc}${b}`);

  // canonical + alternates
  html = html.replace(/[ \t]*<link[^>]*rel="canonical"[^>]*>\n?/gi, '');
  html = html.replace(/[ \t]*<link[^>]*hreflang="[^"]*"[^>]*>\n?/gi, '');
  html = html.replace(/<\/head>/i, () => `    <link rel="canonical" href="${canon}">\n${altLinks(url)}\n</head>`);
  const orbitSocial = { es: 'https://ranukorbit.com/es/social/', en: 'https://ranukorbit.com/social/', it: 'https://ranukorbit.com/it/social/' }[lang];
  html = html.replace(/https:\/\/ranukorbit\.com\/(?:es\/|it\/|en\/)?social\//g, orbitSocial);
  return html;
}

// ── Generar ──────────────────────────────────────────────────────────────────
for (const lang of LANGS) rmSync(join(ROOT, lang), { recursive: true, force: true });

let written = 0;
const activePages = PAGES.filter((p) => existsSync(join(ROOT, p.path)));

for (const page of activePages) {
  const source = readFileSync(join(ROOT, page.path), 'utf8');
  // Normalizar version raiz (es)
  writeFileSync(join(ROOT, page.path), localize(source, { ...page, lang: 'es' }), 'utf8');
  for (const lang of LANGS) {
    const out = join(ROOT, lang, page.path);
    mkdirSync(dirname(out), { recursive: true });
    // Para /en/ y /it/, primero localizamos y luego re-rooting de rutas relativas
    const localized = localize(source, { ...page, lang });
    writeFileSync(out, reroot(localized), 'utf8');
    written++;
  }
}

// ── Stubs de redirect ────────────────────────────────────────────────────────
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
const urls = activePages.flatMap((p) => ALL.map((lang) => `  <url>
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

console.log(`i18n pages: ${written} generadas (${LANGS.join(', ')}), ${activePages.length} normalizadas en es`);
console.log(`sitemap.xml: ${activePages.length * ALL.length + STANDALONE.length} URLs`);
