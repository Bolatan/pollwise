const valid=x=>typeof x==='string'&&/^[a-f0-9]{24}$/i.test(x);
export const MAX_OFFLINE_FORMS=50;
export function offlinePlan(forms,cases,mode){
 const available=new Set(forms.map(f=>String(f._id)).filter(valid)),requests=[];
 if(mode==='surveys'||mode==='all')for(const survey of available)requests.push({id:survey,survey});
 if(mode==='cases'||mode==='all')for(const c of cases){const caseId=String(c._id);if(!valid(caseId)||c.status!=='open')continue;for(const x of c.surveys||[]){const survey=String(x);if(available.has(survey))requests.push({id:survey+':'+caseId,survey,caseId,dueAt:c.dueAt||null});}}
 return [...new Map(requests.map(r=>[r.id,r])).values()];
}
export function checkOfflineCapacity(existing,requests){
 if(new Set([...existing.map(p=>p.id),...requests.map(p=>p.id)]).size>MAX_OFFLINE_FORMS)throw Error('Maximum 50 downloaded forms or case packages; remove old packages or choose a smaller batch');
}
export function mergeOfflinePackages(existing,packs){checkOfflineCapacity(existing,packs);return [...new Map([...existing,...packs].map(p=>[p.id,p])).values()];}
export function syncIssue(error){
 const status=Number(error?.status)||0;
 return {status,statusText:status===401?'Sign in again':status===403||status===404?'Assignment or case unavailable':status===409?'Questionnaire or case conflict':status===400||status===413?'Response validation or upload size issue':'Connection or provider unavailable',retryable:!status||status===429||status>=500,at:Date.now()};
}
