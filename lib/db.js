const mongoose = require('mongoose');
const { Schema, model, models } = mongoose;
let pending;
const connect = () => (pending ||= mongoose.connect(process.env.MONGODB_URI).catch(e => { pending = null; throw e; }));
const User = models.User || model('User', new Schema({ email: { type: String, unique: true, required: true }, name: { type: String, maxlength: 120 }, role: { type: String, enum: ['super-admin', 'admin', 'field-agent', 'client'] }, hash: String, verified: Boolean, username: { type: String, unique: true, sparse: true }, company: { type: Schema.Types.ObjectId, ref: 'Company' }, proUntil: Date, msSub: String, mfa: String, mfaPending: String, mfaStep: Number, apiKey: String, pv: { type: Number, default: 0 }, kind: String, token: String, tokenExp: Date }));
const Survey = models.Survey || model('Survey', new Schema({
  owner: { type: Schema.Types.ObjectId, index: true },
  client: { type: Schema.Types.ObjectId, ref: 'User', index: true },
  companies: [{ type: Schema.Types.ObjectId, ref: 'Company' }], agents: [{ type: Schema.Types.ObjectId, ref: 'User' }],
  description: String, project: String, schedule: String,
  title: { type: String, required: true, maxlength: 200 },
  closesAt: Date, limit: { type: Number, min: 1 }, count: { type: Number, default: 0 }, members: [{ email: String, role: String }], reports: Number, suspended: Boolean, archived: Boolean, color: String, logo: String, thanks: String, webhook: String, once: Boolean, identified: Boolean, opensAt: Date, shareToken: { type: String, index: true },
  questions: [{ text: { type: String, required: true }, type: { type: String, enum: ['text', 'long', 'single', 'multi', 'dropdown', 'rating', 'nps', 'date', 'matrix', 'ranking', 'email', 'number', 'yesno', 'photo', 'audio', 'video', 'file'] }, rows: [String], skipIf: String, skipTo: Number, options: [String], required: Boolean }]
}, { timestamps: true }));
const Answer = models.Answer || model('Answer', new Schema({ survey: { type: Schema.Types.ObjectId, index: true }, agent: { type: Schema.Types.ObjectId, ref: 'User' }, values: [Schema.Types.Mixed], who: String, uid: { type: String, index: true } }, { timestamps: true }));
const Invite = models.Invite || model('Invite', new Schema({ survey: { type: Schema.Types.ObjectId, index: true }, email: { type: String, index: true }, token: { type: String, index: true }, responded: { type: Boolean, default: false }, unsubscribed: Boolean, sentAt: Date }));
const Audit = models.Audit || model('Audit', new Schema({ user: String, action: String, survey: Schema.Types.ObjectId }, { timestamps: true }));
const Company = models.Company || model('Company', new Schema({ name: { type: String, unique: true, required: true }, logo: String }));
const StoredFile = models.StoredFile || model('StoredFile', new Schema({ survey: Schema.Types.ObjectId, type: String, data: Buffer }, { timestamps: true }));
const Team = models.FieldTeam || model('FieldTeam', new Schema({ name: { type: String, unique: true }, members: [Schema.Types.ObjectId], leads: [Schema.Types.ObjectId], invited: [Schema.Types.ObjectId] }));
const Project = models.Project || model('Project', new Schema({ name: { type: String, unique: true }, description: String }));
const Setting = models.Setting || model('Setting', new Schema({ _id: String, value: String }));
const ErrorLog = models.ErrorLog || model('ErrorLog', new Schema({ path: String, message: String, createdAt: { type: Date, default: Date.now, expires: 2592000 } }));
module.exports = { Project, Team, Setting, ErrorLog, StoredFile, connect, Company, User, Survey, Answer, Invite, Audit };
