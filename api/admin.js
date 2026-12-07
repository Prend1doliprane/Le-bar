// POST /api/admin — toutes les actions de l'espace barman.
// Sécurité : en-tête "x-pin" comparé à la variable d'environnement BAR_PIN (comparaison à temps constant).
// Corps JSON : { action, id?, ... }. Réponse : { state (état complet), ...infos }.
// Actions :
//   load                         -> renvoie juste l'état
//   setIng  {id,data}            -> crée/remplace un ingrédient (nettoyé par cleanIng)
//   delIng  {id}                 -> supprime un ingrédient
//   adjust  {id,delta}           -> stock += delta (jamais < 0)
//   setCock {id,data}            -> crée/remplace un cocktail (nettoyé par cleanCock)
//   delCock {id}                 -> supprime un cocktail
//   patchCock {id,fields:{onMenu}} -> afficher/masquer sur la carte
//   settings {hideOut}           -> masquer les cocktails indisponibles sur la carte publique
//   serve   {id,force,choices,orderId} -> sert un cocktail : si manque et !force -> {needConfirm,missing},
//                                   sinon déduit serveDeltas(), ajoute une ligne au journal (log) et renvoie
//                                   {deltas,logId}. orderId (facultatif) = commande d'invité à marquer "servie".
//   unserve {id,deltas,logId,orderId} -> annule un service (rajoute les deltas, retire la ligne du journal,
//                                   remet la commande en attente)
//   party   {on}                 -> ouvre (on=true) ou ferme le mode soirée. Fermer range la soirée dans parties[].
//   order   {id,status}          -> change le statut d'une commande : 'cancelled' (refusée) ou 'new' (remise en attente)
//   stat    {id,delta,from,to}   -> corrige les stats à la main (onglet Stats), SANS toucher au stock :
//                                   delta +1 ajoute un service "manuel" au journal (daté dans la période from..to),
//                                   delta -1 retire le dernier service de ce cocktail dans la période.
//                                   from absent = "Depuis toujours" : ne change que le compteur served.
// Concurrence : lecture + modif + écriture avec etag, jusqu'à 4 essais ; le dernier écrit en force.
import { timingSafeEqual, createHash } from 'node:crypto';
import { load, save, Conflict } from './_store.js';
import { missing, serveDeltas } from './_logic.js';
import { rid, trimOrders } from './_orders.js';

const h=s=>createHash('sha256').update(String(s)).digest();
const pinOk=p=>!!process.env.BAR_PIN&&timingSafeEqual(h(p),h(process.env.BAR_PIN));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const ID=/^[a-z0-9][a-z0-9-]{0,60}$/;
const round=n=>Math.max(0,Math.round(n*100)/100);
const str=(v,max=200)=>typeof v==='string'?v.slice(0,max):'';
const num=v=>v==null||v===''?null:(Number.isFinite(+v)?+v:null);
const GLASSES=['coupe','martini','highball','rocks','shot','tiki'];
const LOG_MAX=1500, PARTIES_MAX=60;
// Journal des services (pour les stats) : {id, at, c:idCocktail, n:nom, d:deltas, g:invité}
function addLog(st,e){st.log=Array.isArray(st.log)?st.log:[];st.log.push(e);if(st.log.length>LOG_MAX)st.log.splice(0,st.log.length-LOG_MAX)}

function cleanIng(d){return {name:str(d.name,80)||'Sans nom',cat:str(d.cat,30),unit:str(d.unit,10)||'cl',stock:num(d.stock)==null?null:round(num(d.stock)),alert:num(d.alert),bottle:num(d.bottle),perUnit:num(d.perUnit),source:str(d.source,30)||'Acheter',subs:Array.isArray(d.subs)?d.subs.filter(x=>ID.test(x)).slice(0,5):[],silentSub:!!d.silentSub,note:str(d.note,200),order:num(d.order)??999}}
function cleanCock(d){
  const items=(Array.isArray(d.items)?d.items:[]).slice(0,30).filter(it=>it&&ID.test(it.ing)).map(it=>{const o={ing:it.ing,dose:str(it.dose,40)};if(it.label)o.label=str(it.label,80);if(it.optional)o.optional=true;return o});
  const kind=d.kind==='creation'?'creation':'classique';
  const color=/^#[0-9a-f]{6}$/i.test(d.color||'')?d.color.toLowerCase():'';
  const glass=GLASSES.includes(d.glass)?d.glass:'';
  return {name:str(d.name,80)||'Sans nom',family:str(d.family,30),kind,creator:kind==='creation'?str(d.creator,60):'',items,method:str(d.method,1000),onMenu:d.onMenu!==false,served:Math.max(0,num(d.served)||0),order:num(d.order)??999,color,glass};
}

function apply(st,b){
  const id=b.id;
  const needId=()=>{if(!ID.test(id||''))throw new Error('bad_id')};
  switch(b.action){
    case 'load': return {changed:false};
    case 'setIng': needId(); st.ingredients[id]=cleanIng(b.data||{}); return {changed:true};
    case 'delIng': needId(); delete st.ingredients[id]; return {changed:true};
    case 'adjust': { needId(); const i=st.ingredients[id]; if(!i) throw new Error('not_found'); i.stock=round((i.stock||0)+(num(b.delta)||0)); return {changed:true}; }
    case 'setCock': needId(); st.cocktails[id]=cleanCock(b.data||{}); return {changed:true};
    case 'delCock': needId(); delete st.cocktails[id]; return {changed:true};
    case 'patchCock': { needId(); const c=st.cocktails[id]; if(!c) throw new Error('not_found'); if(b.fields&&'onMenu' in b.fields) c.onMenu=!!b.fields.onMenu; return {changed:true}; }
    case 'settings': st.settings={...(st.settings||{}),hideOut:!!b.hideOut}; return {changed:true};
    case 'serve': {
      needId(); const c=st.cocktails[id]; if(!c) throw new Error('not_found');
      const miss=missing(st,c);
      if(miss.length&&!b.force) return {changed:false,out:{needConfirm:true,missing:miss}};
      const deltas=serveDeltas(st,c,b.choices&&typeof b.choices==='object'?b.choices:null);
      for(const [k,v] of Object.entries(deltas)){const i=st.ingredients[k];i.stock=round((i.stock||0)-v);}
      c.served=(c.served||0)+1;
      let guest='';
      const o=b.orderId&&(st.orders||[]).find(x=>x.id===b.orderId);
      if(o){o.st='done';o.done=Date.now();guest=o.g||'';}
      const logId=rid();
      addLog(st,{id:logId,at:Date.now(),c:id,n:c.name,d:deltas,g:guest});
      return {changed:true,out:{deltas,logId}};
    }
    case 'unserve': {
      needId(); const c=st.cocktails[id];
      for(const [k,v] of Object.entries(b.deltas||{})){const i=st.ingredients[k];if(i&&i.stock!=null&&Number.isFinite(+v))i.stock=round(i.stock+(+v));}
      if(c) c.served=Math.max(0,(c.served||1)-1);
      if(b.logId&&Array.isArray(st.log)) st.log=st.log.filter(x=>x.id!==b.logId);
      const o=b.orderId&&(st.orders||[]).find(x=>x.id===b.orderId);
      if(o){o.st='new';delete o.done;}
      return {changed:true};
    }
    case 'party': {
      const p=(st.settings&&st.settings.party)||{};
      st.settings={...(st.settings||{})};
      if(b.on){ if(p.on) return {changed:false}; st.settings.party={on:true,start:Date.now()}; }
      else {
        if(!p.on) return {changed:false};
        st.parties=Array.isArray(st.parties)?st.parties:[];
        st.parties.push({start:p.start||Date.now(),end:Date.now()});
        if(st.parties.length>PARTIES_MAX) st.parties.splice(0,st.parties.length-PARTIES_MAX);
        st.settings.party={on:false};
        // Les commandes restées en attente sont refusées à la fermeture.
        for(const o of (st.orders||[])) if(o.st==='new'){o.st='cancelled';o.done=Date.now();}
      }
      trimOrders(st);
      return {changed:true};
    }
    case 'stat': {
      needId(); const c=st.cocktails[id]; if(!c) throw new Error('not_found');
      const up=num(b.delta)>0, from=num(b.from), to=num(b.to);
      if(from==null){ c.served=Math.max(0,(c.served||0)+(up?1:-1)); return {changed:true}; }
      st.log=Array.isArray(st.log)?st.log:[];
      if(up){
        const at=to!=null?Math.min(Date.now(),to-1):Date.now();
        addLog(st,{id:rid(),at:Math.max(at,from),c:id,n:c.name,d:{},g:'',manual:true});
        c.served=(c.served||0)+1;
      }else{
        const inP=e=>e.c===id&&e.at>=from&&(to==null||e.at<=to);
        let k=-1; for(let i=st.log.length-1;i>=0;i--){ if(inP(st.log[i])&&st.log[i].manual){k=i;break} }
        if(k<0) for(let i=st.log.length-1;i>=0;i--){ if(inP(st.log[i])){k=i;break} }
        if(k<0) return {changed:false};
        st.log.splice(k,1); c.served=Math.max(0,(c.served||0)-1);
      }
      return {changed:true};
    }
    case 'order': {
      const o=(st.orders||[]).find(x=>x.id===id); if(!o) throw new Error('not_found');
      if(b.status==='cancelled'){o.st='cancelled';o.done=Date.now();}
      else if(b.status==='new'){o.st='new';delete o.done;}
      else throw new Error('bad_action');
      trimOrders(st);
      return {changed:true};
    }
    default: throw new Error('bad_action');
  }
}

export default async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='POST') return res.status(405).json({error:'method'});
  if(!pinOk(req.headers['x-pin']||'')){ await sleep(500); return res.status(401).json({error:'pin'}); }
  const body=typeof req.body==='string'?JSON.parse(req.body||'{}'):(req.body||{});
  for(let attempt=0;attempt<4;attempt++){
    try{
      const {state,etag}=await load();
      state.ingredients=state.ingredients||{}; state.cocktails=state.cocktails||{};
      const r=apply(state,body);
      if(r.changed) await save(state,etag,attempt===3);
      return res.status(200).json({state,...(r.out||{})});
    }catch(e){
      if(e instanceof Conflict){ await sleep(80+Math.random()*200); continue; }
      if(['bad_id','not_found','bad_action'].includes(e.message)) return res.status(400).json({error:e.message});
      console.error(e); return res.status(500).json({error:'server'});
    }
  }
  return res.status(409).json({error:'busy'});
}
