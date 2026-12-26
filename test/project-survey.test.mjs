import test from 'node:test';
import assert from 'node:assert/strict';
import {linkedSurveyFields} from '../lib/project-survey.js';
import {blank, fromStored, noSkip, prepare} from '../lib/survey-builder-state.js';

const projectId='a'.repeat(24);
function fixture(p,company=true){
  const calls=[];
  return {calls,models:{Project:{findById:id=>{calls.push(['project',id]);return {select:async fields=>{calls.push(['select',fields]);return p;}};}},Company:{exists:async q=>{calls.push(['company',q]);return company;}}}};
}
test('linked survey creation uses project company and mandatory consent with optional QA',async()=>{
  const f=fixture({name:'Lagos Study',company:'client-company'});
  assert.deepEqual(await linkedSurveyFields(f.models,projectId,true),{fields:{project:'Lagos Study',companies:['client-company'],client:null,consentRequired:true,qaRequired:true}});
  assert.deepEqual(f.calls,[['project',projectId],['select','name company'],['company',{_id:'client-company'}]]);
  assert.equal((await linkedSurveyFields(f.models,projectId,'true')).fields.qaRequired,false);
});
test('invalid, missing or orphaned project fails before any survey write',async()=>{
  const f=fixture(null);
  for(const value of [null,{},'', 'invalid'])assert.ok((await linkedSurveyFields(f.models,value)).error);
  assert.equal(f.calls.length,0);
  assert.ok((await linkedSurveyFields(f.models,projectId)).error);
  assert.ok((await linkedSurveyFields(fixture({name:'Orphan',company:'missing'},false).models,projectId)).error);
  assert.ok((await linkedSurveyFields(fixture({name:'Missing company'}).models,projectId)).error);
});
test('shared survey builder prepares valid options and preserves skip target on loaded questions',()=>{
  const stored={_id:'q',text:'Choose',type:'single',options:['Yes','No'],rows:[],skipIf:'No',skipTo:0,required:true};
  assert.deepEqual(prepare(fromStored(stored)),stored);
  assert.equal(prepare(blank()).skipTo,null);
  assert.deepEqual(prepare({...blank(),options:' A, B, A, '}).options,['A','B']);
  assert.equal(noSkip([fromStored(stored)])[0].skipTo,'');
});
