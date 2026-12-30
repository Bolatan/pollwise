import test from 'node:test';
import assert from 'node:assert/strict';
import {calculate,compileFormula} from '../lib/calculation.js';
import {checkAnswers,publicBlock} from '../lib/public-survey.js';
import {translated,normalizeTranslations} from '../lib/translations.js';
import {importXlsRows,exportXlsRows} from '../lib/xlsform.js';
import {correction,advisoryFlags,discrepancies} from '../lib/quality.js';
import {sealVault,openVault} from '../lib/offline-vault.js';
test('bounded formula and server recomputation',()=>{
 assert.equal(calculate('q1 * (2+3)',1,['4']),'20');
 assert.throws(()=>compileFormula('globalThis.alert(1)',3));
 assert.throws(()=>compileFormula('q3+1',1));
 assert.equal(calculate('q1/0',1,['2']),'');
 const qs=[{text:'Count',type:'number'},{text:'Total',type:'calculate',formula:'q1*2'}];
 assert.deepEqual(checkAnswers(qs,['7','999']).values,['7','14']);
});
test('translations retain canonical choice values',()=>{
 const q={text:'Choice',options:['Yes','No'],translations:[{lang:'yo',text:'Yan',options:['Bẹẹni','Rara']}]};
 assert.equal(translated(q,'yo').option('Yes'),'Bẹẹni');
 assert.equal(translated(q,'en').option('Yes'),'Yes');
 assert.throws(()=>normalizeTranslations({...q,translations:[{lang:'yo',options:['One']}]}));
});
test('XLSForm supported subset roundtrip and integer validation',()=>{
 const qs=importXlsRows([{type:'integer',name:'qty',label:'Quantity',required:'yes'},{type:'calculate',name:'total',label:'Total',calculation:'${qty} * 2'}]);
 assert.ok(qs[0].integerOnly);
 assert.match(checkAnswers(qs,['1.5']).error,/whole number/);
 const back=exportXlsRows(qs);
 assert.equal(back.survey[0].type,'integer');
 assert.equal(importXlsRows(back.survey,back.choices)[1].formula,'q1 * 2');
 assert.throws(()=>importXlsRows([{type:'begin_group',name:'g'}]));
 assert.throws(()=>importXlsRows([{type:'text',name:'foo',required:'${other}'}]));
});
test('review correction and thresholds; attachment changes blocked',()=>{
 const qs=[{text:'Age',type:'number',qaMin:18},{text:'Photo',type:'photo'}];
 assert.equal(advisoryFlags(qs,['15','abc']).length,1);
 assert.equal(correction(qs,['15','abc'],['20','abc']).changes.length,1);
 assert.match(correction(qs,['15','abc'],['20','def']).error,/Attachment/);
 assert.deepEqual(discrepancies([['b','a'],['b','a']],[['a','b'],['a','b']],[{type:'multi'},{type:'ranking'}]),[1]);
});
test('offline media respects content type and remains blocked in public survey',()=>{
 const qs=[{text:'Signature',type:'signature',required:true}];
 const v='data:image/jpeg;base64,'+'a'.repeat(3000);
 assert.equal(checkAnswers(qs,[v],{allowMedia:true}).values[0],v);
 assert.ok(checkAnswers(qs,['data:text/html;base64,abc'],{allowMedia:true}).error);
 assert.ok(publicBlock({questions:qs}));
});
test('encrypted vault round trip and wrong passphrase rejection',async()=>{
 const data={owner:'abc',forms:[],queue:[{body:{values:['private']}}]};
 const sealed=await sealVault(data,'private-passphrase');
 assert.ok(!JSON.stringify(sealed).includes('private'));
 assert.deepEqual(await openVault(sealed,'private-passphrase'),data);
 await assert.rejects(openVault(sealed,'incorrect-passphrase'));
 const tampered={...sealed,data:(sealed.data[0]==='a'?'b':'a')+sealed.data.slice(1)};
 await assert.rejects(openVault(tampered,'private-passphrase'));
});
