// GET /api/menu — carte publique pour les invités (aucun PIN). Renvoie publicMenu(state).
// ?orders=id1,id2 (facultatif) : ajoute {orders:[{id,n,st}]}, le statut des commandes de cet invité
// (mode soirée : ses ids sont gardés dans son téléphone). Une seule requête pour la carte + le suivi.
import { load } from './_store.js';
import { publicMenu } from './_logic.js';
export default async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  try{
    const {state}=await load();
    const out=publicMenu(state);
    const ids=String((req.query&&req.query.orders)||'').split(',').filter(Boolean).slice(0,20);
    if(ids.length) out.orders=(state.orders||[]).filter(o=>ids.includes(o.id)).map(o=>({id:o.id,n:o.n,st:o.st}));
    res.status(200).json(out);
  }
  catch(e){ console.error(e); res.status(500).json({error:'load_failed'}); }
}
