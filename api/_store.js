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
