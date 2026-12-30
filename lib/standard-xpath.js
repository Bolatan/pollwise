import fonto from 'fontoxpath';
import {Document} from 'slimdom';
const {parseScript,evaluateXPath,createTypedValueFactory}=fonto;
const opts={language:evaluateXPath.XPATH_3_1_LANGUAGE};
const forbidden=new Set(['doc','doc-available','collection','uri-collection','unparsed-text','unparsed-text-lines','unparsed-text-available','json-doc','transform','environment-variable','available-environment-variables','function-lookup','random-number-generator','current-date','current-time','current-dateTime','implicit-timezone','trace','parse-xml','parse-xml-fragment','parse-json','load-xquery-module','serialize','resolve-uri','format-number','tokenize','replace']);
const forbiddenNodes=new Set(['rangeSequenceExpr','flworExpr','quantifiedExpr','inlineFunctionExpr','dynamicFunctionInvocationExpr','namedFunctionRef','functionItem','arrowExpr','simpleMapExpr','mapConstructor','arrayConstructor']);
const allowedNamespaces=new Set(['http://www.w3.org/2005/xpath-functions','http://www.w3.org/2001/XMLSchema','http://www.w3.org/2005/xpath-functions/math']);
// Rewrite XLSForm references outside string literals. Standard XPath variables
// use the current repeat's already resolved values, not a global same-name node.
function rewrite(source,names,datasets){
 let result='',quote=null;
 for(let i=0;i<source.length;i++){
  const ch=source[i];if(quote){result+=ch;if(ch===quote){if(source[i+1]===quote)result+=source[++i];else quote=null;}continue;}
  if(ch==="'"||ch==='"'){quote=ch;result+=ch;continue;}
  if(source.slice(i).match(/^instance\(\s*['"]/)&&!/[\w:-]/.test(source[i-1]||'')){const m=/^instance\(\s*(['"])([A-Za-z_][A-Za-z0-9_]*)\1\s*\)/.exec(source.slice(i));if(!m||!datasets.has(m[2]))throw Error('Unknown or nonliteral external instance');result+='$ds_'+m[2];i+=m[0].length-1;continue;}
  if(source.slice(i).startsWith('regex(')&&!/[\w:-]/.test(source[i-1]||'')){result+='matches(';i+=5;continue;}
  if(source.slice(i,i+2)==='$'+'{'){const m=/^\$\{([A-Za-z_][A-Za-z0-9_]*)\}/.exec(source.slice(i));if(!m||!names.has(m[1]))throw Error('Unknown or forward XLSForm reference');result+='$fs_'+m[1];i+=m[0].length-1;continue;}
  result+=ch;
 }return result;
}
export function compileStandardXPath(source,names=new Set(),{boolean=false,datasets=new Map()}={}){
 if(typeof source!=='string'||!source.trim()||source.length>1000)throw Error('XPath must be 1–1000 characters');
 const expression=rewrite(source,names,datasets),ast=parseScript(expression,opts,new Document());let size=0;
 function walk(node,depth=0){if(depth>40||++size>350)throw Error('XPath expression too complex');
  if(node.nodeType===1){if(forbiddenNodes.has(node.localName))throw Error('XPath construct disabled for bounded evaluation: '+node.localName);
   if(node.localName==='functionName'){
    const ns=node.getAttributeNS('http://www.w3.org/2005/XQueryX','URI');
    if(node.textContent==='matches'){
     const args=node.parentNode.childNodes;const argumentList=[...args].find(x=>x.localName==='arguments');
     const pattern=argumentList?.children[1];const literal=pattern?.textContent||'';
     if(pattern?.localName!=='stringConstantExpr'||literal.length>80||/[()|\\]/.test(literal)||((literal.match(/[+*?{]/g)||[]).length>1)||/\{\d{4,}|,\d{4,}\}/.test(literal))throw Error('Use a bounded literal matches() pattern');
    }
    if(!allowedNamespaces.has(ns)||forbidden.has(node.textContent))throw Error('XPath function disabled: '+node.textContent);
   }
   if(node.localName==='varRef'){const name=node.textContent;if(!(name.startsWith('fs_')&&names.has(name.slice(3)))&&!(name.startsWith('ds_')&&datasets.has(name.slice(3))))throw Error('XPath variable not available: '+name);}
  }
  for(const child of node.childNodes)walk(child,depth+1);
 }walk(ast);
 // Fonto's parser checks syntax; evaluation errors fail the form, not validation.
 return {standard:true,expression,boolean};
}
export function xpathDocument(rootName='data'){const doc=new Document(),root=doc.createElement(rootName);doc.appendChild(root);return root;}
export function xpathElement(parent,name,value){const node=parent.ownerDocument.createElement(name);parent.appendChild(node);if(value!==undefined)node.textContent=Array.isArray(value)?value.join(' '):String(value??'');return node;}
export function evaluateStandardXPath(ast,scope,context){
 if(!context)throw Error('XPath context unavailable');
 const vars=Object.create(null),sequence=createTypedValueFactory('node()*'),refs=xpathDocument('references');
 for(const [key,value] of Object.entries(scope)){if(key.startsWith('$')||!ast.expression.includes('$fs_'+key))continue;const v=Array.isArray(value)?value.flat(4).filter(x=>['string','number','boolean'].includes(typeof x)):value;
  vars['fs_'+key]=sequence((Array.isArray(v)?v:[v]).map(x=>xpathElement(refs,'value',x)));
 }
 for(const [name,rows] of scope.$datasets||[]){if(!ast.expression.includes('$ds_'+name))continue;
  const root=xpathDocument('root');for(const row of rows){const item=xpathElement(root,'item');for(const [k,v] of Object.entries(row))if(k!=='dataset')xpathElement(item,k,v);}
  vars['ds_'+name]=sequence([root.ownerDocument]);
 }
 if(ast.boolean)return evaluateXPath(ast.expression,context,null,vars,evaluateXPath.BOOLEAN_TYPE,opts);
 const result=evaluateXPath(ast.expression,context,null,vars,evaluateXPath.ALL_RESULTS_TYPE,opts);
 if(result.length>2000)throw Error('XPath result exceeds 2,000 items');
 const values=result.map(v=>v&&typeof v==='object'&&typeof v.nodeType==='number'?v.textContent:v);
 if(values.some(v=>!['string','number','boolean'].includes(typeof v)||typeof v==='string'&&v.length>10000))throw Error('XPath scalar result required');
 return values.length===1?values[0]:values;
}
