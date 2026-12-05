// GET /api/menu — carte publique pour les invités (aucun PIN). Renvoie publicMenu(state).
import { load } from './_store.js';
import { publicMenu } from './_logic.js';
export default async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  try{ const {state}=await load(); res.status(200).json(publicMenu(state)); }
  catch(e){ console.error(e); res.status(500).json({error:'load_failed'}); }
}
