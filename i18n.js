import de from './locales/de.js';
import en from './locales/en.js';

export const languages = Object.freeze({
  de: {name:'Deutsch', locale:'de-DE', messages:de},
  en: {name:'English', locale:'en-GB', messages:en},
  // Register a completed, reviewed catalog in each entry before enabling it.
  fr: {name:'Français', locale:'fr-FR'},
  it: {name:'Italiano', locale:'it-IT'},
  pl: {name:'Polski', locale:'pl-PL'},
  cs: {name:'Čeština', locale:'cs-CZ'},
  es: {name:'Español', locale:'es-ES'},
});

const preferenceKey = 'morelscout.language';
const fallback = 'en';
const browser = globalThis.navigator;
const requestedLanguages = browser?.languages?.length ? browser.languages : [browser?.language].filter(Boolean);
export const availableLanguages = Object.keys(languages).filter(code => {
  const catalog = languages[code].messages;
  return catalog && Object.keys(de).every(key => typeof catalog[key] === 'string' && catalog[key].trim());
});

export function selectLanguage(preference, requested = []) {
  if (availableLanguages.includes(preference)) return preference;
  const candidates = requested.map(tag => String(tag).toLowerCase().split(/[-_]/)[0]);
  return candidates.find(code => availableLanguages.includes(code)) ?? fallback;
}

function readPreference() {
  try { return globalThis.localStorage.getItem(preferenceKey); }
  catch { return null; }
}

export const preference = readPreference();
export const language = selectLanguage(preference, requestedLanguages);
export const locale = languages[language].locale;

export function savePreference(code) {
  if (code !== 'auto' && !availableLanguages.includes(code)) throw new RangeError('Unavailable language');
  localStorage.setItem(preferenceKey, code);
}

export function t(key, values = {}) {
  const template = languages[language].messages[key] ?? de[key] ?? key;
  return template.replace(/\{(\w+)\}/g, (placeholder, name) => Object.hasOwn(values, name) ? String(values[name]) : placeholder);
}

const pluralRules = new Intl.PluralRules(locale);
const numberFormat = new Intl.NumberFormat(locale);

export function quantity(key, count) {
  const messages = languages[language].messages;
  const candidate = key + '.' + pluralRules.select(count);
  return t(Object.hasOwn(messages, candidate) ? candidate : key + '.other', {count:numberFormat.format(count)});
}

export function translateDocument(root) {
  root.documentElement.lang = language;
  root.querySelector('meta[name="description"]')?.setAttribute('content',t('seo.description'));
  root.querySelectorAll('[data-i18n]').forEach(element => { element.textContent = t(element.dataset.i18n); });
  root.querySelectorAll('[data-i18n-alt]').forEach(element => { element.alt = t(element.dataset.i18nAlt); });
  root.querySelectorAll('[data-i18n-label]').forEach(element => element.setAttribute('aria-label', t(element.dataset.i18nLabel)));
  root.querySelectorAll('[data-i18n-placeholder]').forEach(element => { element.placeholder = t(element.dataset.i18nPlaceholder); });
}
