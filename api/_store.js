// Stockage des données du bar dans Vercel Blob (store privé "le-bar-data", région cdg1).
// Tout l'état tient dans UN fichier JSON : bar/state.json
//   { ingredients:{id:{...}}, cocktails:{id:{...}}, settings:{hideOut}, updatedAt }
// load() : lit le fichier. S'il n'existe pas (premier lancement), renvoie une copie de _seed.js.
//          L'etag sert à détecter qu'un autre appareil a écrit entre-temps (on le prend via head(),
//          celui renvoyé par get() ne correspond pas à ce que put() attend pour ifMatch).
// save()  : réécrit le fichier. Avec etag => échoue (BlobPreconditionFailedError = Conflict) si quelqu'un
//          a écrit avant nous ; l'appelant relit et réessaie. force=true => écrit sans vérification.
// ⚠ Les STOCKS réels vivent ici, pas dans le code : un déploiement ne les remet jamais à zéro.
//   Ne jamais réécrire bar/state.json depuis _seed.js sur un bar déjà utilisé.
import { get, head, put, BlobPreconditionFailedError } from '@vercel/blob';
import SEED from './_seed.js';
const PATH='bar/state.json';
export async function load(){
  const r=await get(PATH,{access:'private',useCache:false});
  if(!r||r.statusCode!==200) return {state:structuredClone(SEED),etag:null};
  const text=await new Response(r.stream).text();
  let etag=null;
  try{ const h=await head(PATH); etag=(h&&h.etag)||null; }catch(e){ etag=null; }
  return {state:JSON.parse(text),etag};
}
export async function save(state,etag,force){
  state.updatedAt=Date.now();
  const opts={access:'private',allowOverwrite:true,addRandomSuffix:false,contentType:'application/json'};
  if(etag&&!force) opts.ifMatch=etag;
  await put(PATH,JSON.stringify(state),opts);
}
export const Conflict=BlobPreconditionFailedError;
