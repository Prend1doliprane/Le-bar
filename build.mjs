import fs from 'node:fs';
let h=fs.readFileSync('index.html','utf8');
function rep(a,b){ if(!h.includes(a)) throw new Error('not found: '+a.slice(0,60)); h=h.replace(a,b); }
rep("'Whisky & co','Sans alcool'","'Whisky & co','Shooters','Sans alcool'");
rep("const alts=cands(st,it).slice(1).map(id=>st.ingredients[id].name);","const alts=cands(st,it).slice(1).filter(id=>!st.ingredients[id].silentSub).map(id=>st.ingredients[id].name);");
rep("subs:r?[r]:[],note:","subs:r?[r]:[],silentSub:!!i.silentSub,note:");
rep("  if(ing.unit==='cl') return m[2]?n:null;\n","  if(ing.unit==='cl') return m[2]?n:null;\n  if(ing.unit==='trait') return m[2]?null:n;\n");
rep("+ '+(i.unit==='cl'?'bouteille':'lot')+'","+ '+(i.unit==='cl'?'bouteille':i.unit==='trait'?'bouteille 100 ml':'lot')+'");
rep("verb+' (+'+fmt(i.bottle)+' '+esc(i.unit)+')","verb+' (+'+(i.unit==='trait'?'1 bouteille':fmt(i.bottle)+' '+esc(i.unit))+')");
rep("bottle:unit==='cl'?70:null,","bottle:unit==='cl'?70:unit==='trait'?100:null,");
const s0=h.indexOf('async function serve(id,force){'), s1=h.indexOf('/* ---------- Stock ---------- */');
if(s0<0||s1<0||s1<s0) throw new Error('serve block not found');
h=h.slice(0,s0)+fs.readFileSync('serve.js','utf8')+'\n'+h.slice(s1);
fs.mkdirSync('public',{recursive:true});
fs.writeFileSync('public/index.html',h);
console.log('index.html patched');
