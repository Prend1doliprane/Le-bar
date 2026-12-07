// /api/order — commandes des invités en mode soirée (aucun PIN : c'est la carte publique).
// POST {action:'add', cocktail, guest, note} -> crée une commande 'new' et renvoie {order:{id,n,st}}
// POST {action:'cancel', id}                 -> l'invité annule SA commande tant qu'elle est en attente
// Le suivi des commandes (statut) passe par GET /api/menu?orders=id1,id2.
// Garde-fous : mode soirée ouvert, cocktail sur la carte, prénom obligatoire,
// 3 commandes en attente max par prénom, 40 en attente max au total.
// Un cocktail indisponible PEUT être commandé (l'invité est prévenu) : la commande porte maybe:true
// et le barman voit ce qui manque avant de servir ou refuser.
// ⚠ Ne touche jamais aux stocks : c'est le barman qui sert (onglet Commandes -> action serve).
import { mutate } from './_store.js';
import { missing } from './_logic.js';
import { rid, trimOrders } from './_orders.js';
const str=(v,max)=>typeof v==='string'?v.trim().slice(0,max):'';
const pub=o=>({id:o.id,n:o.n,st:o.st});
class Refuse extends Error{}
export default async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  try{
    if(req.method!=='POST') return res.status(405).json({error:'method'});
    const b=typeof req.body==='string'?JSON.parse(req.body||'{}'):(req.body||{});
    const {out}=await mutate(st=>{
      st.orders=Array.isArray(st.orders)?st.orders:[];
      if(b.action==='cancel'){
        const o=st.orders.find(x=>x.id===b.id);
        if(!o) throw new Refuse('not_found');
        if(o.st!=='new') return {changed:false,out:{order:pub(o)}};
        o.st='cancelled';o.done=Date.now();o.byGuest=true;
        return {changed:true,out:{order:pub(o)}};
      }
      if(b.action!=='add') throw new Refuse('bad_action');
      const p=st.settings&&st.settings.party;
      if(!p||!p.on) throw new Refuse('closed');
      const c=st.cocktails&&st.cocktails[b.cocktail];
      if(!c||c.onMenu===false) throw new Refuse('not_found');
      const g=str(b.guest,30); if(!g) throw new Refuse('guest');
      const pending=st.orders.filter(o=>o.st==='new');
      if(pending.length>=40) throw new Refuse('full');
      if(pending.filter(o=>o.g.toLowerCase()===g.toLowerCase()).length>=3) throw new Refuse('too_many');
      const o={id:rid(),c:b.cocktail,n:c.name,g,note:str(b.note,120),at:Date.now(),st:'new'};
      if(missing(st,c).length) o.maybe=true;
      st.orders.push(o); trimOrders(st);
      return {changed:true,out:{order:pub(o)}};
    });
    return res.status(200).json(out);
  }catch(e){
    if(e instanceof Refuse) return res.status(400).json({error:e.message});
    if(e instanceof SyntaxError) return res.status(400).json({error:'bad_json'});
    console.error(e); return res.status(500).json({error:'server'});
  }
}
