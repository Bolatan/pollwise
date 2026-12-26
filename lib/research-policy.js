// Shared business rules: no database or browser dependencies.
export const operationalRoles = ['research-manager','field-supervisor','qa-officer','data-analyst','finance-officer'];
export const workflow = {
  draft:['pilot'], pilot:['approved','draft'], approved:['active','draft'],
  active:['review'], review:['active','delivered'], delivered:['closed'], closed:[]
};
export const permitted = (role, action) => {
  if (['admin','super-admin'].includes(role)) return true;
  return ({
    'research-manager':['projects','design','analytics'],
    'field-supervisor':['field'],
    'qa-officer':['qa'],
    'data-analyst':['analytics'],
    'finance-officer':['finance'],
    'field-agent':['agent'],
    client:['client']
  }[role] || []).includes(action);
};
export const transition = (from,to) => (workflow[from] || []).includes(to);
export const approvedFilter = { $or:[{qaStatus:'approved'},{qaStatus:{$exists:false}}] };
export function interviewFlags(duration, values) {
  const flags=[];
  if (!Number.isFinite(duration) || duration < 15) flags.push('Short or unknown interview duration');
  if (!values.some(v => v !== '' && v != null && (!Array.isArray(v) || v.length))) flags.push('No substantive answers');
  return flags;
}
export function moneyKobo(value) {
  const n=Number(value);
  if (!Number.isFinite(n) || n<0 || n>1000000000) throw new Error('Invalid NGN amount');
  return Math.round(n*100);
}
export const lagosLGAs=['Agege','Ajeromi-Ifelodun','Alimosho','Amuwo-Odofin','Apapa','Badagry','Epe','Eti-Osa','Ibeju-Lekki','Ifako-Ijaiye','Ikeja','Ikorodu','Kosofe','Lagos Island','Lagos Mainland','Mushin','Ojo','Oshodi-Isolo','Shomolu','Surulere'];

// Canonical Nigerian state values for research projects and field assignments.
export const nigerianStates=Object.freeze(["Abia","Adamawa","Akwa Ibom","Anambra","Bauchi","Bayelsa","Benue","Borno","Cross River","Delta","Ebonyi","Edo","Ekiti","Enugu","Gombe","Imo","Jigawa","Kaduna","Kano","Katsina","Kebbi","Kogi","Kwara","Lagos","Nasarawa","Niger","Ogun","Ondo","Osun","Oyo","Plateau","Rivers","Sokoto","Taraba","Yobe","Zamfara","FCT"]);
export function normalizeNigerianState(value) {
  if(typeof value!=='string')return '';
  const label=value.trim().replace(/\s+/g,' ').toLowerCase();
  if(['abuja','fct','fct abuja','fct (abuja)','federal capital territory','federal capital territory (abuja)'].includes(label))return 'FCT';
  return nigerianStates.find(state=>state.toLowerCase()===label.replace(/ state$/,''))||'';
}
export function validResearchLocation({state,lga}={}) {
  const normalized=normalizeNigerianState(state);
  if(!normalized)return false;
  if(lga!=null&&typeof lga!=='string')return false;
  const area=(lga||'').trim();
  return normalized!=='Lagos'||!area||lagosLGAs.includes(area);
}
