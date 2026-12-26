// The existing editor and AI-import route share this pre-collection version guard.
// Dependencies are passed in to allow testing without a live MongoDB instance.
export async function reviseQuestionnaire({ Survey, Answer, QuestionnaireVersion, Audit }, { survey, update, uid, email, expectedVersion }) {
  const version=survey.questionnaireVersion||1;
  if(expectedVersion!==undefined&&expectedVersion!==version)return {error:'Survey changed; refresh the survey list'};
  if(survey.count>0||await Answer.exists({survey:survey._id}))return {error:'This survey has responses. Duplicate it to change the questions.'};
  await QuestionnaireVersion.updateOne({survey:survey._id,version},{$setOnInsert:{questions:survey.questions.map(q=>typeof q.toObject==='function'?q.toObject():q),createdBy:uid}},{upsert:true});
  const revised=await Survey.findOneAndUpdate({_id:survey._id,count:{$in:[0,null]},...(version===1?{$or:[{questionnaireVersion:{$exists:false}},{questionnaireVersion:1}]}:{questionnaireVersion:version})},{$set:{...update,questionnaireVersion:version+1}},{new:true,runValidators:true});
  if(!revised)return {error:'Survey changed or interviews started; refresh'};
  await Audit.create({user:email,action:'Publish questionnaire version '+(version+1),survey:survey._id});
  return {survey:revised};
}
