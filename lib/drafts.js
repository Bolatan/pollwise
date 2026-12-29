// Unfinished interviews, kept unencrypted in this browser for at most 24 hours.
const PREFIX = 'fs-draft:', LIFE = 864e5;
const safe = (fn, fallback) => { try { return fn(); } catch { return fallback; } };

export const draftKey = (user, survey, caseId) => `${PREFIX}${user}:${survey}:${caseId || ''}`;
export const removeDraft = key => safe(() => localStorage.removeItem(key));
export const readDraft = (key, version) => safe(() => {
  const d = JSON.parse(localStorage.getItem(key));
  if (d && Date.now() - d.at < LIFE && d.version === version) return d;
  if (d) removeDraft(key);
  return null;
}, null);
// Photos, recordings and files are left out: they are too big for browser storage.
export const saveDraft = (key, draft) => safe(() => localStorage.setItem(key, JSON.stringify({
  ...draft, at: Date.now(), values: draft.values.map(v => typeof v === 'string' && v.startsWith('data:') ? null : v)
})));
export const clearDrafts = () => safe(() => Object.keys(localStorage).filter(k => k.startsWith(PREFIX)).forEach(removeDraft));
