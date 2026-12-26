import test from 'node:test';
import assert from 'node:assert/strict';
import { questionsFromDraft, validateImportedQuestions, appendImportedQuestions, importRequest } from '../lib/questionnaire-import.js';
import { manualQuestionnaire } from '../lib/questionnaire.js';
import { reviseQuestionnaire } from '../lib/questionnaire-version.js';

test('numbered AI text becomes editable questions with explicit types and options',()=>{
  const q=questionsFromDraft('Introductory heading\n1. **Which bank do you use?** | single | Bank A / Bank B / Other\n2. What features matter? | multi | Speed / Security\n3. What should change? | long\n4. Rate your experience | rating');
  assert.equal(q.length,4);
  assert.deepEqual(q[0],{text:'Which bank do you use?',type:'single',options:['Bank A','Bank B','Other'],rows:[],required:false});
  assert.equal(q[1].type,'multi');
  assert.equal(q[2].type,'long');
  assert.equal(q[3].type,'rating');
  assert.equal(questionsFromDraft('No questions here.').length,0);
  assert.equal(questionsFromDraft('- What do you like?\n- What would you change?').length,2);
});

test('existing manual numbered fallback is parsed without importing its instructions',()=>{
  const questions=questionsFromDraft(manualQuestionnaire('Customer satisfaction'));
  assert.equal(questions.length,9);
  assert.equal(questions[0].type,'yesno');
  assert.equal(questions[1].type,'single');
  assert.equal(questions[1].options.length,6);
  assert.equal(questions[8].type,'long');
  assert.ok(questions.every(q=>!q.text.includes('Research objective:')));
});

test('reviewed questions are validated server-side, ignoring untrusted fields and skip instructions',()=>{
  const q=validateImportedQuestions([{text:' Edited question ',type:'single',options:[' Yes ','No'],required:true,skipIf:'No',skipTo:0,_id:'ignored',owner:'ignored'}]);
  assert.deepEqual(q,[{text:'Edited question',type:'single',options:['Yes','No'],rows:[],required:true,skipIf:'',skipTo:null}]);
  assert.equal(validateImportedQuestions([{text:'Matrix',type:'matrix',options:['Good','Bad'],rows:['Support']}])[0].rows[0],'Support');
  for(const invalid of [[],null,[{text:'',type:'text'}],[{text:'Question',type:'constructor'}],[{text:'Question',type:'single',options:['One']}],[{text:'Question',type:'single',options:['Yes','yes']}],[{text:'Question',type:'matrix',options:['Yes','No'],rows:[]}],Array(51).fill({text:'Q',type:'text'})])assert.throws(()=>validateImportedQuestions(invalid));
});

test('import request distinguishes new and existing destinations and requires version',()=>{
  const questions=[{text:'Question',type:'long'}];
  const id='a'.repeat(24);
  assert.equal(importRequest({destination:'new',title:' Survey ',questions}).title,'Survey');
  assert.equal(importRequest({destination:'existing',surveyId:id,expectedVersion:3,questions}).expectedVersion,3);
  for(const body of [{destination:'new',questions},{destination:'existing',surveyId:'invalid',expectedVersion:1,questions},{destination:'existing',surveyId:id,questions},{destination:'existing',surveyId:id,expectedVersion:0,questions}])assert.throws(()=>importRequest(body));
});

test('appending preserves existing question IDs and skip logic and enforces total limit',()=>{
  const existing=[{_id:'abc',text:'Existing',skipIf:'No',skipTo:0}];
  const imported=[{text:'Reviewed',type:'long'}];
  assert.deepEqual(appendImportedQuestions(existing,imported),[...existing,...imported]);
  assert.equal(existing.length,1);
  assert.throws(()=>appendImportedQuestions(Array(50).fill(existing[0]),imported));
});

function fixture({count=0,version=2,hasAnswer=false,atomicSuccess=true}={}){
  const calls=[];
  const survey={_id:'survey',count,questionnaireVersion:version,questions:[{text:'Original',toObject(){return {text:this.text};}}]};
  const models={
    Answer:{exists:async q=>{calls.push(['answer',q]);return hasAnswer;}},
    QuestionnaireVersion:{updateOne:async(...args)=>calls.push(['snapshot',...args])},
    Survey:{findOneAndUpdate:async(...args)=>{calls.push(['update',...args]);return atomicSuccess?{questionnaireVersion:version+1}:null;}},
    Audit:{create:async x=>calls.push(['audit',x])}
  };
  const run=(extra={})=>reviseQuestionnaire(models,{survey,update:{questions:[{text:'Original'},{text:'Edited'}]},uid:'admin',email:'admin@example.com',...extra});
  return {run,calls};
}

test('pre-collection revision records the prior version and uses an atomic count/version guard',async()=>{
  const f=fixture();
  const result=await f.run({expectedVersion:2});
  assert.equal(result.survey.questionnaireVersion,3);
  assert.deepEqual(f.calls.map(x=>x[0]),['answer','snapshot','update','audit']);
  const snapshot=f.calls[1];
  assert.deepEqual(snapshot[1],{survey:'survey',version:2});
  assert.deepEqual(snapshot[2].$setOnInsert.questions,[{text:'Original'}]);
  assert.deepEqual(f.calls[2][1],{_id:'survey',count:{$in:[0,null]},questionnaireVersion:2});
  assert.equal(f.calls[2][2].$set.questionnaireVersion,3);
});

test('stale, answered, or concurrently edited surveys cannot be overwritten',async()=>{
  for(const f of [fixture({count:1}),fixture({hasAnswer:true}),fixture({atomicSuccess:false})]){
    assert.ok((await f.run()).error);
    assert.ok(!f.calls.some(x=>x[0]==='audit'));
  }
  const stale=fixture();
  assert.ok((await stale.run({expectedVersion:1})).error);
  assert.equal(stale.calls.length,0);
  const legacy=fixture({version:1});
  assert.equal((await legacy.run()).survey.questionnaireVersion,2);
  assert.deepEqual(legacy.calls.find(x=>x[0]==='update')[1].$or,[{questionnaireVersion:{$exists:false}},{questionnaireVersion:1}]);
});
