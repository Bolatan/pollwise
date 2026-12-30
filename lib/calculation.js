// Small bounded arithmetic language. No dynamic evaluation, globals, functions or property access.
const tokenPattern=/\s*(q[1-9]\d*|(?:\d+(?:\.\d*)?|\.\d+)|[()+\-*/%])/iy;
export function compileFormula(expression,index){
 if(typeof expression!=='string'||!expression.trim()||expression.length>200)throw Error('Enter a calculation (for example q1 * q2)');
 const source=expression.trim(),tokens=[];let pos=0;
 while(pos<source.length){tokenPattern.lastIndex=pos;const m=tokenPattern.exec(source);if(!m)throw Error('Unsupported calculation syntax');tokens.push(m[1].toLowerCase());pos=tokenPattern.lastIndex;}
 if(tokens.length>100)throw Error('Calculation too complex');let cursor=0,depth=0;
 const primary=()=>{if(++depth>20)throw Error('Calculation too deeply nested');let t=tokens[cursor++],node;if(t==='+'||t==='-')node={op:'unary'+t,right:primary()};else if(t==='('){node=expr(0);if(tokens[cursor++]!==')')throw Error('Missing closing parenthesis');}else if(/^q\d+$/.test(t||'')){const ref=Number(t.slice(1))-1;if(ref<0||ref>=index)throw Error('Calculations can reference only earlier questions');node={ref};}else if(t&&Number.isFinite(Number(t)))node={value:Number(t)};else throw Error('Expected a number or earlier question');depth--;return node;};
 const precedence={'+':1,'-':1,'*':2,'/':2,'%':2};
 function expr(min){let left=primary();while(precedence[tokens[cursor]]>=min&&precedence[tokens[cursor]]){const op=tokens[cursor++];left={op,left,right:expr(precedence[op]+1)};}return left;}
 const ast=expr(0);if(cursor!==tokens.length)throw Error('Unexpected calculation token');return ast;
}
export function calculate(expression,index,values){
 try{const ast=compileFormula(expression,index);
 const run=n=>{if('value' in n)return n.value;if('ref' in n){const v=values[n.ref];if(v==null||v===''||Array.isArray(v)||!Number.isFinite(Number(v)))throw Error('Missing numeric input');return Number(v);}const b=run(n.right);if(n.op==='unary+')return b;if(n.op==='unary-')return -b;const a=run(n.left);return ({'+':()=>a+b,'-':()=>a-b,'*':()=>a*b,'/':()=>a/b,'%':()=>a%b})[n.op]();};
 const value=run(ast);return Number.isFinite(value)&&Math.abs(value)<=1e15?String(Number(value.toPrecision(12))):'';
 }catch{return '';}
}
