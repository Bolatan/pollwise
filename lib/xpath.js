// A bounded, deterministic XPath expression profile for XLSForm. No eval, network,
// DOM, arbitrary functions, regular expressions, or unbounded recursion.
const TOKEN=/\s*(\$\{[A-Za-z_][A-Za-z0-9_]*\}|"(?:[^"]*)"|'(?:[^']*)'|(?:\d+(?:\.\d*)?|\.\d+)|!=|<=|>=|\.\.|[=<>+*/(),.-]|[A-Za-z_][A-Za-z0-9_-]*)/y;
const arity={true:[0,0],false:[0,0],not:[1,1],boolean:[1,1],number:[1,1],string:[1,1],selected:[2,2],'count-selected':[1,1],count:[1,1],sum:[1,1],min:[1,1],max:[1,1],concat:[2,12],'string-length':[1,1],'normalize-space':[1,1],contains:[2,2],'starts-with':[2,2],if:[3,3],round:[1,1],floor:[1,1],ceiling:[1,1],abs:[1,1],coalesce:[2,12],substring:[2,3],substr:[2,3],'substring-before':[2,2],'substring-after':[2,2],'ends-with':[2,2],pow:[2,2],pulldata:[4,4],'selected-at':[2,2],join:[2,2],position:[0,1],last:[0,0],'indexed-repeat':[3,7],translate:[3,3],'int':[1,1],'boolean-from-string':[1,1],sqrt:[1,1],log:[1,1],sin:[1,1],cos:[1,1],'date-to-decimal':[1,1],'decimal-date-time':[1,1]};
const precedence={or:1,and:2,'=':3,'!=':3,'<':3,'>':3,'<=':3,'>=':3,'+':4,'-':4,'*':5,div:5,mod:5};
export function compileXPath(expression,allowedNames=null,{dot=false,bareNames=new Set()}={}){
 const source=String(expression??'').trim();if(!source||source.length>500)throw Error('XPath expression must be 1–500 characters');
 let pos=0,tokens=[];while(pos<source.length){TOKEN.lastIndex=pos;const m=TOKEN.exec(source);if(!m)throw Error('Unsupported XPath syntax near '+source.slice(pos,pos+20));tokens.push(m[1]);pos=TOKEN.lastIndex;if(tokens.length>150)throw Error('Expression too complex');}
 let i=0,depth=0;
 const primary=()=>{if(++depth>25)throw Error('XPath nesting too deep');const t=tokens[i++];let n;
 if(t==='-'||t==='+')n={unary:t,arg:primary()};
 else if(t==='('){n=expr(1);if(tokens[i++]!==')')throw Error('Expected closing parenthesis');}
 else if(t==='..')n={value:'..'};
 else if(t==='.') {if(!dot)throw Error('Current value (.) is allowed only in a constraint');n={ref:'.'};}
 else if(t?.startsWith('${')){const ref=t.slice(2,-1);if(allowedNames&&!allowedNames.has(ref))throw Error('Unknown or forward XPath reference: '+ref);n={ref};}
 else if(t?.startsWith('"')||t?.startsWith("'"))n={value:t.slice(1,-1)};
 else if(t&&/^\d|^\.\d/.test(t))n={value:Number(t)};
 else if(t&&bareNames.has(t)&&tokens[i]!=='(')n={choiceRef:t};
 else if(t&&Object.hasOwn(arity,t)&&tokens[i++]==='('){const args=[];if(tokens[i]!==')'){do{args.push(expr(1));if(tokens[i]!==',')break;i++;}while(true);}if(tokens[i++]!==')'||args.length<arity[t][0]||args.length>arity[t][1])throw Error('Invalid arguments to '+t);n={fn:t,args};}
 else throw Error('Unsupported XPath token: '+(t||'end'));
 depth--;return n;};
 function expr(min){let left=primary();while(precedence[tokens[i]]>=min){const op=tokens[i++];left={op,left,right:expr(precedence[op]+1)};}return left;}
 const ast=expr(1);if(i!==tokens.length)throw Error('Unsupported XPath expression');return ast;
}
const arr=v=>Array.isArray(v)?v.flat(5):v==null||v===''?[]:[v];
const str=v=>Array.isArray(v)?v.map(str).join(' '):v==null?'':String(v);
const num=v=>{if(typeof v==='boolean')return v?1:0;const s=str(v).trim();return s===''?NaN:Number(s);};
export const xpathBool=v=>Array.isArray(v)?v.length>0:typeof v==='boolean'?v:typeof v==='number'?Number.isFinite(v)&&v!==0:!!v;
export function evaluateXPath(ast,scope,current='',choice={}){
 const get=n=>{
 if('value' in n)return n.value;
 if(n.choiceRef)return Object.hasOwn(choice,n.choiceRef)?choice[n.choiceRef]:'';
 if(n.ref)return n.ref==='.'?current:Object.hasOwn(scope,n.ref)?scope[n.ref]:'';
 if(n.unary){const x=num(get(n.arg));return n.unary==='-'?-x:x;}
 if(n.op){const a=get(n.left);if(n.op==='and')return xpathBool(a)&&xpathBool(get(n.right));if(n.op==='or')return xpathBool(a)||xpathBool(get(n.right));const b=get(n.right);
 if(['=','!=','<','>','<=','>='].includes(n.op)){const aa=Array.isArray(a)?arr(a):[a],bb=Array.isArray(b)?arr(b):[b];return aa.some(x=>bb.some(y=>{if(n.op==='='||n.op==='!='){const equal=typeof x==='number'||typeof y==='number'?num(x)===num(y):typeof x==='boolean'||typeof y==='boolean'?xpathBool(x)===xpathBool(y):str(x)===str(y);return n.op==='='?equal:!equal;}const u=num(x),v=num(y);return n.op==='<'?u<v:n.op==='>'?u>v:n.op==='<='?u<=v:u>=v;}));}
 const x=num(a),y=num(b);return n.op==='+'?x+y:n.op==='-'?x-y:n.op==='*'?x*y:n.op==='div'?x/y:x%y;}
 if(n.fn==='if')return get(n.args[xpathBool(get(n.args[0]))?1:2]);
 const a=n.args.map(get),v=a[0];switch(n.fn){
 case 'true':return true;case 'false':return false;case 'not':return !xpathBool(v);case 'boolean':return xpathBool(v);case 'number':return num(v);case 'string':return str(v);
 case 'selected':return (Array.isArray(v)?v:str(v).split(/\s+/)).includes(str(a[1]));case 'count-selected':return Array.isArray(v)?v.length:str(v).trim()?str(v).trim().split(/\s+/).length:0;
 case 'count':return arr(v).length;case 'sum':return arr(v).reduce((s,x)=>s+num(x),0);case 'min':return Math.min(...arr(v).map(num));case 'max':return Math.max(...arr(v).map(num));
 case 'concat':return a.map(str).join('');case 'string-length':return str(v).length;case 'normalize-space':return str(v).trim().replace(/\s+/g,' ');case 'contains':return str(v).includes(str(a[1]));case 'starts-with':return str(v).startsWith(str(a[1]));
 case 'selected-at':{const l=Array.isArray(v)?v:str(v).trim().split(/\s+/);const i=num(a[1]);return Number.isInteger(i)&&i>=0?l[i]??'':'';}
 case 'join':return arr(a[1]).map(str).join(str(v));
 case 'position':return scope.$position||1;
 case 'last':return scope.$last||1;
 case 'indexed-repeat':{if(n.args.length%2!==1||!n.args[0].ref)return '';let result=v;for(let i=1;i<a.length;i+=2){const idx=Number(a[i+1]);if(!n.args[i].ref||!Number.isInteger(idx)||idx<1||!Array.isArray(result))return '';result=result[idx-1];}return result??'';}
 case 'translate':{const from=[...str(a[1])],to=[...str(a[2])];return [...str(v)].map(c=>{const i=from.indexOf(c);return i<0?c:to[i]||'';}).join('');}
 case 'int':return Math.trunc(num(v));
 case 'boolean-from-string':return /^(true|1)$/i.test(str(v));
 case 'sqrt':return Math.sqrt(num(v));case 'log':return Math.log(num(v));case 'sin':return Math.sin(num(v));case 'cos':return Math.cos(num(v));
 case 'date-to-decimal':case 'decimal-date-time':{const t= str(v);if(!/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2})?(?:Z)?)?$/.test(t))return NaN;return Date.parse(t.includes('T')&&!t.endsWith('Z')?t+'Z':t)/86400000;}
 case 'coalesce':return a.find(x=>str(x)!=='')??'';
 case 'ends-with':return str(v).endsWith(str(a[1]));
 case 'substr':{const start=Math.trunc(num(a[1]));return a.length===3?str(v).slice(start,start+Math.max(0,Math.trunc(num(a[2])))):str(v).slice(start);}
 case 'substring':{const start=Math.round(num(a[1]));const end=a.length===3?start+Math.round(num(a[2])):Infinity;return [...str(v)].filter((_,i)=>i+1>=start&&i+1<end).join('');}
 case 'substring-before':{const i=str(v).indexOf(str(a[1]));return i<0?'':str(v).slice(0,i);}
 case 'substring-after':{const i=str(v).indexOf(str(a[1]));return i<0?'':str(v).slice(i+str(a[1]).length);}
 case 'pow':return Math.pow(num(v),num(a[1]));
 case 'pulldata':{const [dataset,field,key,query]=a.map(str);if(!dataset||!field||!key||!query)return '';const rows=scope.$datasets?.get(dataset)||[];const matches=rows.filter(r=>Object.hasOwn(r,key)&&r[key]===query);return matches.length===1&&Object.hasOwn(matches[0],field)?matches[0][field]:'';}
 case 'round':return Math.round(num(v));case 'floor':return Math.floor(num(v));case 'ceiling':return Math.ceil(num(v));case 'abs':return Math.abs(num(v));default:throw Error('Unsupported function');
 }};
 return get(ast);
}
