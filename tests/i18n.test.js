// node --test tests/
const { test } = require('node:test');
const assert = require('node:assert');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const src = readFileSync(join(__dirname, '../js/i18n.js'), 'utf8');
const sandbox = {
  window: {}, localStorage: { getItem: () => 'es', setItem() {} }, location: { pathname: '/', hash: '' },
  document: { documentElement: { lang: 'es' }, querySelectorAll: () => [], querySelector: () => null, addEventListener() {} },
};
const i18n = new Function(...Object.keys(sandbox), src + ';return { i18n: window.i18n, translations };')(...Object.values(sandbox));

test('una clave vacia en ES cae a EN', () => {
  const { i18n: t, translations: T } = i18n;
  t.currentLang = 'es';
  const saved = T.es['nav.contact'];
  T.es['nav.contact'] = '';
  assert.equal(t.get('nav.contact'), T.en['nav.contact']);
  T.es['nav.contact'] = saved;
});

test('una clave inexistente se devuelve tal cual', () => {
  assert.equal(i18n.i18n.get('no.existe'), 'no.existe');
});
