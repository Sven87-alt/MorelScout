import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import de from '../locales/de.js';
import en from '../locales/en.js';
import tr from '../locales/tr.js';

const sameInTurkish = new Set([
  'about.statHabitats', 'about.statRecords', 'footer.notice',
  'journal.backupFilename', 'journal.habitat', 'nav.profile', 'nav.radar',
  'terrain.direction', 'unit.distance',
]);

test('the Turkish catalog has no German or English copies except shared labels and formats', () => {
  for (const key of new Set([...Object.keys(de), ...Object.keys(en)])) {
    assert.ok(tr[key]?.trim(), key);
    if (!sameInTurkish.has(key)) {
      assert.notEqual(tr[key], de[key], key);
      assert.notEqual(tr[key], en[key], key);
    }
  }
  assert.match(tr['species.yellowMorel.name'], /kuzu göbeği mantarı/u);
  assert.match(tr['species.blackMorel.name'], /kuzu göbeği mantarı/u);
});

test('Turkish preference survives startup and uses Turkish formatting', async () => {
  const values = new Map();
  const storage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value)},
  });
  try {
    const initial = await import('../i18n.js');
    assert.equal(initial.languages.tr.name, 'Türkçe');
    initial.savePreference('tr');
    const restarted = await import('../i18n.js?turkish-preference');
    assert.equal(restarted.preference, 'tr');
    assert.equal(restarted.language, 'tr');
    assert.equal(restarted.locale, 'tr-TR');
    assert.equal(restarted.t('journal.save'), 'Kaydet');
    assert.equal(restarted.quantity('journal.specimens', 1234), '1.234 örnek');
    const date = new Date(Date.UTC(2026, 11, 3, 17, 30));
    assert.match(new Intl.DateTimeFormat(restarted.locale, {dateStyle:'long', timeZone:'UTC'}).format(date), /3 Aralık 2026/u);
    assert.equal(new Intl.DateTimeFormat(restarted.locale, {timeStyle:'short', timeZone:'UTC'}).format(date), '17:30');
    assert.equal(new Intl.NumberFormat(restarted.locale).format(1234.5), '1.234,5');
    restarted.savePreference('auto');
    assert.equal(restarted.currentLanguage({languages:['tr-TR']}), 'tr');
  } finally {
    if (storage) Object.defineProperty(globalThis, 'localStorage', storage);
    else delete globalThis.localStorage;
  }
});

test('Turkish HTML bindings and legal document section links resolve', () => {
  const read = name => readFileSync(new URL('../'+name, import.meta.url), 'utf8');
  for (const [,key] of read('index.html').matchAll(/data-(?:i18n(?:-alt|-label|-placeholder)?|tr-text|tr-aria-label|tr-title)="([^"]+)"/g)) {
    assert.ok(tr[key]?.trim(), key);
  }
  const legal = read('rechtliches-tr.html');
  assert.match(legal, /<html lang="tr">/);
  const fragments = page => Array.from(page.matchAll(/\bid="([^"]+)"/g), match => match[1]);
  assert.deepEqual(fragments(legal), fragments(read('rechtliches.html')));
  for (const [,id] of legal.matchAll(/href="#([^"]+)"/g)) assert.ok(fragments(legal).includes(id), id);
  assert.equal(Array.from(legal.matchAll(/<h3>§ \d+/g)).length, 12);
});
