// Validate the project/company before the single Survey.create write.
export async function linkedSurveyFields({ Project, Company }, projectId, qaRequired=false) {
  if(typeof projectId!=='string'||! /^[a-f0-9]{24}$/i.test(projectId))return {error:'Choose a valid research project'};
  const project=await Project.findById(projectId).select('name company');
  if(!project?.name||!project.company||!await Company.exists({_id:project.company}))return {error:'Research project or its corporate client is unavailable'};
  // Never accept a company or client override from the questionnaire request.
  return {fields:{project:project.name,companies:[project.company],client:null,consentRequired:true,qaRequired:qaRequired===true}};
}
