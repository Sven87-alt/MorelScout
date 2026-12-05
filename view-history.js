import {indicatorGroups, speciesForFilter} from './species.js';

export const lexiconCategories = Object.freeze(['morels','morelRelatives','lookalikes','plants','trees','companionFungi']);
export const lexiconHash = (filter, detail) => '#arten/' + filter + (detail ? '/' + detail : '');

export function readLexiconRoute(hash) {
  if (hash === '#arten-begleitpilze') return {filter:'companionFungi'};
  const [root, filter, detail, ...extra] = hash.slice(1).split('/');
  if (root !== 'arten') return null;
  const selected = [...lexiconCategories, ...indicatorGroups].includes(filter) ? filter : 'morels';
  const validDetail = selected !== 'plants' && !extra.length && speciesForFilter(selected).some(([,id])=>id===detail);
  return {filter:selected, detail:validDetail ? detail : undefined};
}

export function navigateLexicon(history, location, render, filter, detail) {
  const target = lexiconHash(filter, detail);
  const current = readLexiconRoute(location.hash);
  if (!current || (current.filter === filter && current.detail === detail)) return;
  const parent = detail ? filter : indicatorGroups.includes(filter) ? 'plants' : null;
  const lexiconParent = parent && current.filter === parent && !current.detail ? lexiconHash(parent) : null;
  history.pushState({lexiconParent}, '', target);
  render();
}

export function backToLexicon(history, render, filter) {
  const target = lexiconHash(filter);
  if (history.state?.lexiconParent === target) history.back();
  else {
    history.replaceState(null, '', target);
    render();
  }
}

export function readForumHistory(state) {
  const view = state?.forumView;
  return {category:view?.category ?? null, selected:view?.selected ?? null, scope:view?.scope ?? 50};
}
