import nodemailer from 'nodemailer';
export async function sendLink(to, subject, path, optOut) {
  const { SMTP_HOST, SMTP_PORT = '465', SMTP_USER, SMTP_PASS, MAIL_FROM, APP_URL } = process.env;
  if (!SMTP_HOST || !APP_URL) throw new Error('SMTP_HOST or APP_URL missing');
  const transport = nodemailer.createTransport({ host: SMTP_HOST, port: Number(SMTP_PORT), secure: SMTP_PORT === '465', auth: { user: SMTP_USER, pass: SMTP_PASS } });
  const url = APP_URL.replace(/\/$/, '') + path;
  await transport.sendMail({ from: MAIL_FROM || SMTP_USER, to, subject, text: `${subject}:\n\n${url}\n\nIf you did not ask for this, ignore this email.` + (optOut ? `\n\nUnsubscribe: ${APP_URL.replace(/\/$/, '')}${optOut}` : '') });
}

export async function sendFile(to, subject, filename, content) {
  const { SMTP_HOST, SMTP_PORT = '465', SMTP_USER, SMTP_PASS, MAIL_FROM } = process.env;
  if (!SMTP_HOST) throw new Error('SMTP_HOST missing');
  const transport = nodemailer.createTransport({ host: SMTP_HOST, port: Number(SMTP_PORT), secure: SMTP_PORT === '465', auth: { user: SMTP_USER, pass: SMTP_PASS } });
  await transport.sendMail({ from: MAIL_FROM || SMTP_USER, to, subject, text: `${subject}. The report is attached.`, attachments: [{ filename, content }] });
}
