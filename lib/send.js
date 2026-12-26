import { User } from './db';
import { sendFile } from './mail';
import { clientWorkbook } from './report';

export async function sendReport(survey) {
  if(survey.suspended)return 0;
  let sent = 0;
  for (const u of await User.find({ role: 'client', company: { $in: survey.companies || [] } })) {
    await sendFile(u.email, `Report: ${survey.title}`, 'report.xlsx', await clientWorkbook(survey, u.company)).then(() => sent++).catch(e => console.error(e.message));
  }
  return sent;
}
