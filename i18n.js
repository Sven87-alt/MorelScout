import de from './locales/de.js';
import en from './locales/en.js';
import fr from './locales/fr.js';
import nl from './locales/nl.js';
import pl from './locales/pl.js';
import cs from './locales/cs.js';
import da from './locales/da.js';

export const languages = Object.freeze({
  de: {name:'Deutsch', locale:'de-DE', messages:de},
  en: {name:'English', locale:'en-GB', messages:en},
  fr: {name:'Français', locale:'fr-FR', messages:fr},
  nl: {name:'Nederlands', locale:'nl-NL', messages:nl},
  pl: {name:'Polski', locale:'pl-PL', messages:pl},
  cs: {name:'Čeština', locale:'cs-CZ', messages:cs},
  da: {name:'Dansk', locale:'da-DK', messages:da},
  it: {name:'Italiano', locale:'it-IT', load:()=>import('./locales/it.js')},
  tr: {name:'Türkçe', locale:'tr-TR', load:()=>import('./locales/tr.js')},
  sk: {name:'Slovenčina', locale:'sk-SK', load:()=>import('./locales/sk.js')},
});

const preferenceKey = 'morelscout.language';
const fallback = 'de';
function usable(catalog) {
  // CI checks full key coverage. New source messages must not hide an installed language.
  return catalog && typeof catalog['nav.label'] === 'string' && catalog['nav.label'].trim();
}

export async function loadLanguageCatalog(code) {
  const definition = languages[code];
  const catalog = definition.messages ?? (await definition.load()).default;
  if (!usable(catalog)) throw Error('Incomplete language catalog '+code);
  return catalog;
}

export const availableLanguages = Object.keys(languages)
  .filter(code => languages[code].load || usable(languages[code].messages));

export function selectLanguage(preference, requested = []) {
  if (availableLanguages.includes(preference)) return preference;
  const candidates = requested.map(tag => String(tag).toLowerCase().split(/[-_]/)[0]);
  return candidates.find(code => availableLanguages.includes(code)) ?? fallback;
}

function readPreference() {
  try { return globalThis.localStorage.getItem(preferenceKey); }
  catch { return null; }
}

export function currentLanguage(browser = globalThis.navigator, storedPreference = readPreference()) {
  const requested = [...(browser?.languages ?? []), browser?.language].filter(Boolean);
  return selectLanguage(storedPreference, requested);
}

export const preference = readPreference();
const selected = currentLanguage(globalThis.navigator, preference);
let activeLanguage = selected;
let activeMessages = languages[selected].messages;
if (languages[selected].load) {
  try {
    activeMessages = await loadLanguageCatalog(selected);
  } catch (error) {
    console.warn('Could not load language catalog',error);
    activeLanguage = fallback;
    activeMessages = de;
  }
}
export const language = activeLanguage;
export const locale = languages[language].locale;

export function savePreference(code) {
  if (code !== 'auto' && !availableLanguages.includes(code)) throw new RangeError('Unavailable language');
  localStorage.setItem(preferenceKey, code);
}

export function t(key, values = {}) {
  const template = activeMessages[key] ?? de[key] ?? key;
  return template.replace(/\{(\w+)\}/g, (placeholder, name) => Object.hasOwn(values, name) ? String(values[name]) : placeholder);
}

const pluralRules = new Intl.PluralRules(locale);
const numberFormat = new Intl.NumberFormat(locale);

export function quantity(key, count) {
  const candidate = key + '.' + pluralRules.select(count);
  return t(Object.hasOwn(activeMessages, candidate) ? candidate : key + '.other', {count:numberFormat.format(count)});
}

export function translateDocument(root) {
  root.documentElement.lang = language;
  root.querySelector('meta[name="description"]')?.setAttribute('content',t('seo.description'));
  root.querySelectorAll('[data-i18n]').forEach(element => { element.textContent = t(element.dataset.i18n); });
  root.querySelectorAll('[data-i18n-alt]').forEach(element => { element.alt = t(element.dataset.i18nAlt); });
  root.querySelectorAll('[data-i18n-label]').forEach(element => element.setAttribute('aria-label', t(element.dataset.i18nLabel)));
  root.querySelectorAll('[data-i18n-placeholder]').forEach(element => { element.placeholder = t(element.dataset.i18nPlaceholder); });
  if (language === 'tr') {
    root.querySelectorAll('[data-tr-text]').forEach(element => { element.textContent = t(element.dataset.trText); });
    for (const [attribute, key] of [['aria-label', 'trAriaLabel'], ['title', 'trTitle']]) {
      root.querySelectorAll('[data-tr-'+attribute+']').forEach(element => element.setAttribute(attribute, t(element.dataset[key])));
    }
  }
}

