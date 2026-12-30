// Navigation metadata only; no keystrokes, answer contents or audio.
export function navigationAudit(questions,raw){
 if(!Array.isArray(raw))return [];
 return raw.slice(0,200).filter(e=>e&&Number.isInteger(e.question)&&e.question>=0&&e.question<questions.length&&typeof e.seconds==='number'&&Number.isFinite(e.seconds)&&e.seconds>=0&&e.seconds<=86400).map(e=>({question:e.question,seconds:Math.round(e.seconds*10)/10}));
}
