// Shared bar logic (also embedded in the client page)
export function useOf(st,it,id){
  const ing=st.ingredients[id||it.ing]; if(!ing) return null;
  const d=String(it.dose||'').replace(',','.');
  const m=d.match(/^\s*(\d+(?:\.\d+)?)\s*(cl)?(?![a-z])/i); if(!m) return null;
  const n=parseFloat(m[1]);
  if(ing.unit==='cl') return m[2]?n:null;
  if(ing.unit==='trait') return m[2]?null:n;
  if(ing.unit==='pièce'){
    if(m[2]) return ing.perUnit? n/ing.perUnit : null;
    return /^\s*\d+(?:\.\d+)?\s*$/.test(d)? n : null;
  }
  return null;
}
export function cands(st,it){const ing=st.ingredients[it.ing];return [it.ing,...((ing&&ing.subs)||[])].filter((x,k,a)=>st.ingredients[x]&&a.indexOf(x)===k)}
export function enough(st,it,id){const ing=st.ingredients[id];if(!ing)return false;if(ing.stock==null)return true;const u=useOf(st,it,id);return u!=null?ing.stock+1e-9>=u:ing.stock>0}
export function pick(st,it){return cands(st,it).find(id=>enough(st,it,id))||null}
export function nameOf(st,it){
  const ing=st.ingredients[it.ing]; const base=it.label||(ing?ing.name:'?');
  const alts=cands(st,it).slice(1).filter(id=>!st.ingredients[id].silentSub).map(id=>st.ingredients[id].name);
  return alts.length?base+' ou '+alts.join(' ou ').toLowerCase():base;
}
export function missing(st,c){
  const out=[];
  for(const it of (c.items||[])){
    if(it.optional) continue;
    if(!st.ingredients[it.ing]){out.push(it.label||'ingrédient supprimé');continue;}
    if(!pick(st,it)) out.push(nameOf(st,it));
  }
  return out;
}
export function serveDeltas(st,c,choices){
  const deltas={};
  (c.items||[]).forEach((it,idx)=>{
    const ch=choices&&choices[idx];
    if(it.optional&&!(ch&&cands(st,it).includes(ch))) return;
    const id=(ch&&cands(st,it).includes(ch))?ch:(pick(st,it)||it.ing);
    const ing=st.ingredients[id]; if(!ing||ing.stock==null) return;
    const u=useOf(st,it,id); if(u==null) return;
    deltas[id]=(deltas[id]||0)+u;
  });
  return deltas;
}
export function publicMenu(st){
  const hide=!!(st.settings&&st.settings.hideOut);
  const list=Object.entries(st.cocktails||{}).map(([id,c])=>({...c,id}))
    .filter(c=>c.onMenu!==false)
    .map(c=>({id:c.id,name:c.name,family:c.family,kind:c.kind==='creation'?'creation':'classique',creator:c.kind==='creation'?(c.creator||''):'',order:c.order??999,
      ingredients:(c.items||[]).map(it=>({name:nameOf(st,it),optional:!!it.optional})),available:missing(st,c).length===0}))
    .filter(c=>!hide||c.available);
  return {cocktails:list,updatedAt:st.updatedAt||0};
}
