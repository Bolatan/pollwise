import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeRules,answerConstraint,questionAudit,normalizeQuestionRules} from '../lib/field-rules.js';
import {parseDataset,datasetCsv,datasetChoices} from '../lib/dataset.js';
test('field rules normalize zero, enforce bounds, and reject contradictory limits',()=>{
 assert.deepEqual(normalizeRules({type:'number',min:'0',max:'10',maxLength:40}),{min:0,max:10});
 assert.throws(()=>normalizeRules({type:'number',min:20,max:10}));
 assert.throws(()=>normalizeRules({type:'multi',minChoices:1.5}));
 assert.ok(answerConstraint({type:'number',min:2},'1'));
 assert.equal(answerConstraint({type:'number',min:0},'0'),'');
 assert.ok(answerConstraint({type:'multi',maxChoices:1},['A','B']));
 assert.equal(answerConstraint({type:'text',minLength:4},''),'');
 assert.deepEqual(normalizeQuestionRules([{type:'text',minLength:'2',min:4,text:'Name'}])[0],{type:'text',text:'Name',minLength:2});
});
test('audit only records visible configured questions and flags missing or quick timings',()=>{
 const r=questionAudit([{minSeconds:5},{minSeconds:10},{minSeconds:1},{}],[true,false,true,true],[3,1,'7',9]);
 assert.deepEqual(r.entries,[{question:0,seconds:3},{question:2,seconds:null}]);
 assert.equal(r.flags.length,2);
});
test('reference dataset validation and CSV formula safety',()=>{
 assert.deepEqual(parseDataset([' ID ','Label'],[[0,'a']]),{columns:['ID','Label'],rows:[['0','a']]});
 assert.throws(()=>parseDataset(['id','ID'],[]));
 assert.throws(()=>parseDataset(['id'],[['a','b']]));
 assert.throws(()=>parseDataset(['id'],[[{a:1}]]));
 assert.equal(datasetCsv(['id'],[['=1+1'],['a"b']]),'"id"\r\n"\'=1+1"\r\n"a""b"');
});

test('dataset dropdown options are bounded unique snapshots',()=>{assert.deepEqual(datasetChoices([['A'],['A'],['B']],0),['A','B']);assert.throws(()=>datasetChoices([['A,B'],['C']],0));});
