import test from 'node:test';
import assert from 'node:assert/strict';
import {compileXPath,evaluateXPath} from '../lib/xpath.js';
import {compileStructuredForm,resolveStructured,checkStructured,importStructuredForm} from '../lib/structured-form.js';
import {checkAnswers,publicPayload} from '../lib/public-survey.js';
import {normalizeQuestionRules} from '../lib/field-rules.js';
import {validatePrefill,prefillValues,auditSelected,auditData,validPhone} from '../lib/followup.js';
import {integrationDataset,integrationDateFilter} from '../lib/integration-data.js';
import {connectorScripts} from '../lib/analytics-connectors.js';
const survey=[
 {type:'integer',name:'households',required:'yes',constraint:'. >= 1 and . <= 2'},
 {type:'begin_repeat',name:'household',repeat_count:'${households}'},
 {type:'text',name:'house_name',required:'yes'},
 {type:'begin_repeat',name:'member'},
 {type:'integer',name:'age',required:'yes',constraint:'. >= 0 and . <= 120'},
 {type:'select_multiple flags',name:'flags'},
 {type:'text',name:'detail',required:'yes',relevant:"selected(${flags}, 'other')"},
 {type:'calculate',name:'adult',calculation:'if(${age} >= 18, 1, 0)'},
 {type:'end_repeat'},
 {type:'end_repeat'},
 {type:'calculate',name:'total',calculation:'sum(${adult})'}
],choices=[{list_name:'flags',name:'other',label:'Other'},{list_name:'flags',name:'none',label:'None'}];
const source={survey,choices};
const raw={households:1,household:[{house_name:'A',member:[{age:25,flags:['none'],detail:'hidden',adult:999},{age:10,flags:['other'],detail:'Confirmed'}]}],total:999};
test('XPath comparisons, functions, arithmetic, and rejected unsafe syntax',()=>{
 const scope={x:'5',opts:['a','b']};
 assert.equal(evaluateXPath(compileXPath("selected(${opts}, 'b') and ${x} * 2 >= 10"),scope),true);
 assert.equal(evaluateXPath(compileXPath('if(${x} > 3, 5 div 2, 0)'),scope),2.5);
 assert.throws(()=>compileXPath('document("https://example.com")'));
 assert.throws(()=>compileXPath('${later}',new Set(['earlier'])));
 assert.throws(()=>compileXPath('1 +'));
});
test('nested repeat structured form rejects tampered calculations, clears hidden responses',()=>{
 const {nodes}=compileStructuredForm(source),r=resolveStructured(nodes,raw,{validate:true});
 assert.deepEqual(r.errors,[]);assert.equal(r.values.total,1);assert.equal(r.values.household[0].member[0].adult,1);assert.ok(!('detail' in r.values.household[0].member[0]));
 assert.equal(r.values.household[0].member[1].adult,0);
});
test('nested constraints, required and repeat counts enforced for every instance',()=>{
 const invalid=structuredClone(raw);invalid.household[0].member[1].age=121;assert.match(checkStructured(source,invalid).error,/age.*constraint/);
 const missing=structuredClone(raw);delete missing.household[0].member[1].detail;assert.match(checkStructured(source,missing).error,/detail.*required/);
 assert.match(checkStructured(source,{...raw,households:2}).error,/house_name.*required/);
 assert.throws(()=>compileStructuredForm({survey:[{type:'begin_repeat',name:'x'}]}));
 assert.throws(()=>compileStructuredForm({survey:[{type:'text',name:'__proto__'}]}));
 assert.throws(()=>compileStructuredForm({survey:[{type:'text',name:'x',choice_filter:'bad'}]}));
});
test('structured public/field validation profile survives schema normalisation',()=>{
 const questions=normalizeQuestionRules(importStructuredForm(survey,choices));
 assert.equal(publicPayload({questions}).questions[0].xls.survey.length,survey.length);
 const checked=checkAnswers(questions,[raw]);assert.equal(checked.values[0].total,1);
 assert.ok(checkAnswers(questions,[{households:1}]).error);
});
test('prefill validates company/project, versions, response consent and question types',()=>{
 const source={_id:'a',project:'p',companies:['c'],questionnaireVersion:2,questions:[{type:'number'},{type:'text'}]},target={_id:'b',project:'p',companies:['c'],questionnaireVersion:3,questions:[{type:'number'},{type:'text'}]};
 const config={sourceVersion:2,targetVersion:3,mappings:[{from:0,to:0}]},response={consent:true,qaStatus:'approved',questionnaireVersion:2,values:['12','private']};
 assert.deepEqual(prefillValues(source,target,response,config),[{index:0,value:'12'}]);
 assert.deepEqual(prefillValues(source,target,{...response,consent:false},config),[]);
 assert.deepEqual(prefillValues(source,target,{...response,questionnaireVersion:1},config),[]);
 assert.throws(()=>validatePrefill(source,target,[{from:1,to:1}]));
 assert.throws(()=>validatePrefill(source,{...target,companies:['other']},config.mappings));
});
test('sample and audit content restrictions, phone validation',()=>{
 assert.ok(auditSelected('uid',10,()=>9));assert.ok(!auditSelected('uid',10,()=>10));
 assert.ok(!auditSelected(undefined,100,()=>0));assert.ok(auditData('data:audio/webm;codecs=opus;base64,YWJj'));
 assert.ok(!auditData('data:text/html;base64,YWJj'));assert.ok(validPhone('+2348012345678'));assert.ok(!validPhone('tel:123;pause'));
});
test('analytics schemas preserve typed answers and nested repeat paths, omit media metadata',()=>{
 const s={questions:[{type:'number',text:'Age'},{type:'photo',text:'Photo'},{type:'xlsform',text:'Group'}]},rows=[{_id:'x',createdAt:'2026-12-01T00:00:00Z',who:'Secret',gps:{lat:6},audioAuditFile:'PRIVATE',values:['15','MEDIA',{members:[{age:15}]}]}];
 const wide=integrationDataset(s,rows);assert.deepEqual(wide.rows[0],['x','2026-12-01T00:00:00.000Z','field',15,'{"members":[{"age":15}]}']);
 const long=integrationDataset(s,rows,'long');assert.ok(long.rows.some(r=>r[1]==='q3.members[1].age'));assert.ok(!JSON.stringify(long).includes('MEDIA'));
 assert.throws(()=>integrationDateFilter('2026-02-30',''));assert.throws(()=>integrationDateFilter('2026-12-02','2026-12-01'));
});
test('three connector scripts use scoped authenticated URL without embedding secrets',()=>{
 const id='a'.repeat(24),s=connectorScripts('https://example.com',id,'long');
 for(const script of Object.values(s)){assert.ok(script.includes('/api/integrations/'+id+'/data')||script.includes('api/integrations/'+id+'/data'));assert.ok(script.includes('Bearer '));assert.ok(!script.includes('fsbi_'));}
 assert.match(s.spss,/spss\.Dataset/);assert.match(s.stata,/Data\.store/);assert.match(s.powerbi,/Table\.FromRows/);
});
test('XLSForm translated labels, settings and cascading choices preserved',()=>{
 const form=compileStructuredForm({survey:[{type:'select_one states',name:'state','label::English (en)':'State','label::Yoruba (yo)':'Ipinle'},{type:'select_one lgas',name:'lga',choice_filter:'state_code = ${state}'}],choices:[{list_name:'states',name:'lagos',label:'Lagos'},{list_name:'states',name:'ogun',label:'Ogun'},{list_name:'lgas',name:'ikeja',label:'Ikeja',state_code:'lagos'},{list_name:'lgas',name:'shagamu',label:'Shagamu',state_code:'ogun'}],settings:[{form_title:'Location survey',default_language:'English (en)'}]});
 assert.deepEqual(form.languages,['English (en)','Yoruba (yo)']);
 assert.equal(form.source.settings[0].form_title,'Location survey');
 const data=resolveStructured(form.nodes,{state:'lagos',lga:'shagamu'});assert.match(data.errors[0],/invalid answer/);
 assert.equal(resolveStructured(form.nodes,{state:'lagos',lga:'ikeja'}).values.lga,'ikeja');
});
