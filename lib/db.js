const mongoose = require('mongoose');
const { Schema, model, models } = mongoose;
let pending;
const connect = () => (pending ||= mongoose.connect(process.env.MONGODB_URI).catch(e => { pending = null; throw e; }));
const User = models.User || model('User', new Schema({ email: { type: String, unique: true, required: true }, name: { type: String, maxlength: 120 }, role: { type: String, enum: ['super-admin', 'admin', 'field-agent', 'client', 'research-manager', 'field-supervisor', 'qa-officer', 'data-analyst', 'finance-officer'] }, hash: String, verified: Boolean, username: { type: String, unique: true, sparse: true }, company: { type: Schema.Types.ObjectId, ref: 'Company' }, proUntil: Date, msSub: String, mfa: String, mfaPending: String, mfaStep: Number, apiKey: String, pv: { type: Number, default: 0 }, kind: String, token: String, tokenExp: Date }));
const Survey = models.Survey || model('Survey', new Schema({
  owner: { type: Schema.Types.ObjectId, index: true },
  client: { type: Schema.Types.ObjectId, ref: 'User', index: true },
  companies: [{ type: Schema.Types.ObjectId, ref: 'Company' }], agents: [{ type: Schema.Types.ObjectId, ref: 'User' }],
  description: String, project: String, schedule: String, qaRequired: Boolean, consentRequired: Boolean, questionnaireVersion: {type:Number, default:1},
  title: { type: String, required: true, maxlength: 200 },
  closesAt: Date, limit: { type: Number, min: 1 }, count: { type: Number, default: 0 }, members: [{ email: String, role: String }], reports: Number, publicLink: Boolean, publicLinkToken: {type:String,index:{unique:true,sparse:true}}, publicConsentText:String, publicConsentVersion:Number, suspended: Boolean, archived: Boolean, color: String, logo: String, thanks: String, webhook: String, once: Boolean, identified: Boolean, opensAt: Date, shareToken: { type: String, index: true },
  questions: [{ text: { type: String, required: true }, type: { type: String, enum: ['text', 'long', 'single', 'multi', 'dropdown', 'rating', 'nps', 'date', 'matrix', 'ranking', 'email', 'number', 'yesno', 'photo', 'audio', 'video', 'file', 'repeat'] }, rows: [String], skipIf: String, skipTo: Number, options: [String], required: Boolean, shuffle: Boolean, hint:String, min:Number, max:Number, minLength:Number, maxLength:Number, minChoices:Number, maxChoices:Number, minSeconds:Number,relevanceSource:Number,relevanceOp:String,relevanceValue:String }]
}, { timestamps: true }));
const Answer = models.Answer || model('Answer', new Schema({ survey: { type: Schema.Types.ObjectId, ref: 'Survey', index: true }, agent: { type: Schema.Types.ObjectId, ref: 'User' }, values: [Schema.Types.Mixed], who: String, uid: { type: String, index: true }, qaStatus: {type:String, enum:["pending","approved","rejected","returned"]}, qaFlags:[String], qaNote:String, reviewedBy:Schema.Types.ObjectId, reviewedAt:Date, duration:Number, source:{type:String,enum:["public","field"]}, consent:Boolean, consentAt:Date, consentText:String, gpsConsent:Boolean, gps:{lat:Number,lon:Number,accuracy:Number}, state:String, lga:String, ward:String, questionnaireVersion:Number, caseId:{type:Schema.Types.ObjectId,ref:"ResearchCase",index:true}, questionAudit:[{question:Number,seconds:Number}], reviewHistory:[{status:String,note:String,reviewer:Schema.Types.ObjectId,at:Date}] }, { timestamps: true }));
const Invite = models.Invite || model('Invite', new Schema({ survey: { type: Schema.Types.ObjectId, index: true }, email: { type: String, index: true }, token: { type: String, index: true }, responded: { type: Boolean, default: false }, unsubscribed: Boolean, sentAt: Date }));
const Audit = models.Audit || model('Audit', new Schema({ user: String, action: String, survey: Schema.Types.ObjectId }, { timestamps: true }));
const Company = models.Company || model('Company', new Schema({ name: { type: String, unique: true, required: true }, logo: String }));
const StoredFile = models.StoredFile || model('StoredFile', new Schema({ survey: Schema.Types.ObjectId, type: String, data: Buffer, iv:String, tag:String }, { timestamps: true }));
const Team = models.FieldTeam || model('FieldTeam', new Schema({ name: { type: String, unique: true }, members: [Schema.Types.ObjectId], leads: [Schema.Types.ObjectId], invited: [Schema.Types.ObjectId] }));
const Project = models.Project || model('Project', new Schema({ name: { type: String, unique: true }, description: String, company: {type:Schema.Types.ObjectId, ref:'Company'}, objective:String, methodology:String,
  state:String, lga:String, ward:String, enumerationArea:String, target:{type:Number,min:1}, budgetKobo:Number,
  deadline:Date, status:{type:String,default:'draft'}, milestones:[{title:String,due:Date,done:Boolean}],
  supervisor:{type:Schema.Types.ObjectId,ref:'User'}, createdBy:Schema.Types.ObjectId }, {timestamps:true}));
const Assignment = models.ResearchAssignment || model('ResearchAssignment', new Schema({
  project:{type:Schema.Types.ObjectId,ref:'Project'}, survey:{type:Schema.Types.ObjectId,ref:'Survey'}, agent:{type:Schema.Types.ObjectId,ref:'User'}, supervisor:Schema.Types.ObjectId,
  state:String,lga:String,ward:String,enumerationArea:String,quota:Number,rateKobo:Number
}, {timestamps:true}).index({project:1,survey:1,agent:1},{unique:true}));
const Expense = models.ResearchExpense || model('ResearchExpense', new Schema({
  project:Schema.Types.ObjectId, user:Schema.Types.ObjectId, category:String, description:String, amountKobo:Number,
  status:{type:String,default:'pending'}, reviewedBy:Schema.Types.ObjectId, reference:String
},{timestamps:true}));
const Alert = models.ResearchAlert || model('ResearchAlert', new Schema({user:Schema.Types.ObjectId,text:String,read:Boolean},{timestamps:true}));
const QuestionBank = models.QuestionBank || model('QuestionBank',new Schema({text:String,type:String,options:[String],language:String,createdBy:Schema.Types.ObjectId},{timestamps:true}));
const QuestionnaireVersion = models.QuestionnaireVersion || model('QuestionnaireVersion',new Schema({survey:Schema.Types.ObjectId,version:Number,questions:[Schema.Types.Mixed],createdBy:Schema.Types.ObjectId},{timestamps:true}).index({survey:1,version:1},{unique:true}));
const Attendance = models.Attendance || model('Attendance',new Schema({agent:Schema.Types.ObjectId,day:String,checkIn:Date,checkOut:Date}).index({agent:1,day:1},{unique:true}));
const ResearchCase = models.ResearchCase || model('ResearchCase',new Schema({project:{type:Schema.Types.ObjectId,ref:'Project',required:true},reference:{type:String,required:true},label:String,agent:{type:Schema.Types.ObjectId,ref:'User',index:true},surveys:[{type:Schema.Types.ObjectId,ref:'Survey'}],status:{type:String,enum:['open','closed'],default:'open'},createdBy:Schema.Types.ObjectId},{timestamps:true}).index({project:1,reference:1},{unique:true}));
const ResearchDataset = models.ResearchDataset || model('ResearchDataset',new Schema({project:{type:Schema.Types.ObjectId,ref:'Project',required:true},name:{type:String,required:true},columns:[String],rows:[[String]],createdBy:Schema.Types.ObjectId},{timestamps:true}).index({project:1,name:1},{unique:true}));
const Setting = models.Setting || model('Setting', new Schema({ _id: String, value: String }));
const ErrorLog = models.ErrorLog || model('ErrorLog', new Schema({ path: String, message: String, createdAt: { type: Date, default: Date.now, expires: 2592000 } }));
module.exports = { ResearchCase, ResearchDataset, Assignment, Expense, Alert, QuestionBank, QuestionnaireVersion, Attendance, Project, Team, Setting, ErrorLog, StoredFile, connect, Company, User, Survey, Answer, Invite, Audit };
