// Petits outils pour les commandes d'invités (mode soirée), partagés par admin.js et order.js.
// Une commande : {id, c:idCocktail, n:nomCocktail, g:prénomInvité, note, at:date, st:'new'|'done'|'cancelled', done?:date}
export const rid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const ORDERS_KEEP=150;
// Garde toutes les commandes en attente + les ORDERS_KEEP dernières traitées (le fichier ne grossit pas sans fin).
export function trimOrders(st){
  const o=Array.isArray(st.orders)?st.orders:[];
  const done=o.filter(x=>x.st!=='new');
  if(done.length<=ORDERS_KEEP){st.orders=o;return}
  const keep=new Set(done.slice(-ORDERS_KEEP));
  st.orders=o.filter(x=>x.st==='new'||keep.has(x));
}
