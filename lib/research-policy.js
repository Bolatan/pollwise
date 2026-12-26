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
