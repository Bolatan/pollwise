import { wardDirectory, lgaAliases } from './nigeria-location-data.js';

export const nigerianStates = Object.freeze(Object.keys(wardDirectory).sort((a,b) =>
  a === 'FCT' ? 1 : b === 'FCT' ? -1 : a.localeCompare(b)));
const key = value => typeof value === 'string' ? value.trim().toLowerCase().replace(/[^a-z0-9]/g,'') : '';

export function normalizeNigerianState(value) {
  if (typeof value !== 'string') return '';
  const label = value.trim().replace(/\s+/g,' ').toLowerCase();
  if (['abuja','fct','fct abuja','fct (abuja)','federal capital territory','federal capital territory (abuja)'].includes(label)) return 'FCT';
  if (label === 'nassarawa' || label === 'nassarawa state') return 'Nasarawa';
  return nigerianStates.find(state => state.toLowerCase() === label.replace(/ state$/,'')) || '';
}

export const lgasForState = state => Object.keys(wardDirectory[normalizeNigerianState(state)] || {});
export function normalizeLga(state, value) {
  const s = normalizeNigerianState(state), label = key(value);
  if (!s || !label) return '';
  if (s === 'FCT' && ['amac','abuja','abujamunicipalareacouncil'].includes(label)) return 'Abuja Municipal';
  const options = lgasForState(s);
  return options.find(lga => key(lga) === label) ||
    Object.entries(lgaAliases[s] || {}).find(([alias]) => key(alias) === label)?.[1] || '';
}
export const wardsForLga = (state, lga) =>
  wardDirectory[normalizeNigerianState(state)]?.[normalizeLga(state,lga)] || [];
export const lagosLGAs = Object.freeze(lgasForState('Lagos'));

export function validResearchLocation({state,lga}={}) {
  return Boolean(normalizeNigerianState(state)) &&
    (lga == null || (typeof lga === 'string' && (!lga.trim() || Boolean(normalizeLga(state,lga)))));
}

// Interview geography stays optional. Older offline clients may send a free-text LGA
// without a state; retain those submissions, but validate all new state/LGA pairs.
export function interviewLocation(body={}) {
  const rawState = body.state, rawLga = body.lga;
  if (rawState != null && typeof rawState !== 'string') throw new Error('Choose a valid Nigerian state');
  if (rawLga != null && typeof rawLga !== 'string') throw new Error('Choose a valid local government area');
  if (body.ward != null && typeof body.ward !== 'string') throw new Error('Enter a valid ward');
  const ward = (body.ward || '').trim().slice(0,100);
  if (!rawState?.trim()) {
    if (ward) throw new Error('Choose a state and LGA before entering a ward');
    return { lga: (rawLga || '').trim().slice(0,100) };
  }
  if (!validResearchLocation({state:rawState,lga:rawLga})) throw new Error('Choose a valid state and LGA');
  const state = normalizeNigerianState(rawState), lga = normalizeLga(state,rawLga);
  if (ward && !lga) throw new Error('Choose an LGA before entering a ward');
  return { state, lga, ward };
}
