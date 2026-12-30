import test from 'node:test';
import assert from 'node:assert/strict';
import {compileStructuredForm,checkStructured} from '../lib/structured-form.js';
import {compileXPath,evaluateXPath} from '../lib/xpath.js';
import {qualityMonitor,scheduleDue} from '../lib/quality-monitor.js';
import {navigationAudit} from '../lib/navigation-audit.js';
import {normalizeConsentTranslations,localizedConsent,publicPayload} from '../lib/public-survey.js';
import {connectorScripts} from '../lib/analytics-connectors.js';
test('snapshot pulldata and dynamic defaults are deterministic and preserve user edits',()=>{
 const source={survey:[{type:'text',name:'code'},{type:'text',name:'district',default:"=pulldata('areas','district','code',${code})"},{type:'calculate',name:'short',calculation:"substring(${district}, 1, 3)"}],external:[{dataset:'areas',code:'1',district:'Ikeja'},{dataset:'areas',code:'2',district:'Epe'}]};
 assert.equal(compileStructuredForm(source).source.external.length,2);
 assert.deepEqual(checkStructured(source,{code:'1'}).value,{code:'1',district:'Ikeja',short:'Ike'});
 assert.equal(checkStructured(source,{code:'1',district:'Manual'}).value.short,'Man');
 assert.equal(checkStructured({...source,external:[...source.external,source.external[0]]},{code:'1'}).value.district,'');
 assert.equal(evaluateXPath(compileXPath("coalesce('', 'yes')"),{}),'yes');
 assert.throws(()=>compileStructuredForm({...source,external:[{dataset:'constructor',code:'1'}]}));
});
test('quality flags are advisory and exclude nonconsented and old-version responses',()=>{
 const survey={questionnaireVersion:2,questions:[{type:'text',required:true},{type:'number'},{type:'text'}]};
 const rows=Array.from({length:10},(_,i)=>({agent:'a',consent:true,questionnaireVersion:2,values:['A','1','B'],duration:i===0?1:60,gpsConsent:i===0,gps:{lat:6.5,lon:3.4,accuracy:20},qaStatus:'approved'}));
 rows.push({...rows[0],consent:false},{...rows[0],questionnaireVersion:1});
 const q=qualityMonitor(survey,rows);assert.equal(q.total,10);assert.equal(q.excluded,2);assert.equal(q.short,1);assert.equal(q.duplicateResponses,10);assert.equal(q.cells.length,1);assert.equal(q.cells[0].count,1);assert.equal(q.agents[0].interviews,10);assert.equal(q.missing,0);
 assert.equal(scheduleDue('weekly',new Date('2026-12-28T06:00Z')),true);assert.equal(scheduleDue('monthly',new Date('2026-12-28T06:00Z')),false);
});
test('navigation log drops invalid events and all answer content',()=>{
 const log=navigationAudit([{},{}],[{question:0,seconds:1.23,answer:'secret'},{question:4,seconds:1},{question:1,seconds:-1},{question:0,seconds:3}]);
 assert.deepEqual(log,[{question:0,seconds:1.2},{question:0,seconds:3}]);
 assert.equal(navigationAudit([{}],Array.from({length:300},()=>({question:0,seconds:1}))).length,200);
});
test('consent notices are validated and selected by exact configured language',()=>{
 const t=normalizeConsentTranslations([{lang:'yo',text:'  Reviewed notice  '}]);assert.deepEqual(t,[{lang:'yo',text:'Reviewed notice'}]);
 const survey={questions:[],publicConsentText:'Original',publicConsentTranslations:t};
 assert.equal(localizedConsent(survey,'yo'),'Reviewed notice');assert.equal(localizedConsent(survey,'en'),'Original');assert.equal(localizedConsent(survey,'ha'),null);
 assert.deepEqual(publicPayload(survey).consentTranslations,t);
 assert.throws(()=>normalizeConsentTranslations([...t,...t]));assert.throws(()=>normalizeConsentTranslations([{lang:'__proto__',text:'x'}]));
});
test('new connector downloads require an external authenticated execution, not embedded keys',()=>{
 const c=connectorScripts('https://example.com','a'.repeat(24));assert.match(c.sheets,/getScriptProperties/);assert.match(c.sheets,/setValues/);assert.match(c.zapier,/response_id/);assert.match(c.native,/write_sav/);assert.match(c.native,/output.exists/);assert.match(c.native,/response_id.*isin/);assert.ok(!c.sheets.includes('fsbi_'));
});
