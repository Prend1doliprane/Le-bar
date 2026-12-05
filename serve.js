function askChoices(c){
  const groups=[];
  (c.items||[]).forEach((it,idx)=>{if(it.optional){const ok=cands(st(),it).filter(x=>S.ings[x].stock!=null&&enough(st(),it,x));if(ok.length)groups.push({idx,it,ok:[...ok,''],def:ok[0],opt:true});return}const ok=cands(st(),it).filter(x=>enough(st(),it,x));if(ok.length>1)groups.push({idx,it,ok,def:pk(it)})});
  if(!groups.length) return Promise.resolve({});
  const qty=x=>S.ings[x].stock==null?'non suivi':'reste '+fmt(S.ings[x].stock)+' '+S.ings[x].unit;
  return new Promise(res=>{
    openModal('<h2 id="dlg-title">'+esc(c.name)+'</h2><p class="note" style="margin:0">Qu\'est-ce que tu as utilisé ?</p>'+groups.map(g=>'<fieldset style="border:0;padding:0;margin:0"><legend style="font-size:13px;font-weight:600;color:var(--sub);margin-bottom:6px">'+esc(g.it.dose||'')+' — '+esc(g.it.label||S.ings[g.it.ing].name)+(g.opt?' (facultatif)':'')+'</legend><div class="kind">'+g.ok.map(x=>'<label><input type="radio" name="ch'+g.idx+'" value="'+esc(x)+'"'+(x===g.def?' checked':'')+'> '+(x===''?'Pas mis':esc(S.ings[x].name)+' <span class="muted" style="font-size:12px">('+esc(qty(x))+')</span>')+'</label>').join('')+'</div></fieldset>').join('')+'<div class="dlg-actions"><button class="btn ghost" type="button" id="ch-x">Annuler</button><button class="btn primary" type="button" id="ch-ok">Servir</button></div>',m=>{
      m.querySelector('#ch-x').onclick=()=>{closeModal();res(null)};
      m.querySelector('#ch-ok').onclick=()=>{const out={};groups.forEach(g=>{const r=m.querySelector('input[name="ch'+g.idx+'"]:checked');if(r&&r.value)out[g.idx]=r.value});closeModal();res(out)};
    });
  });
}
async function serve(id,force,choices){
  if(S.busy)return;const c=S.cocks[id];if(!c)return;
  if(!choices){choices=await askChoices(c);if(!choices)return}
  S.busy=true;
  try{
    const j=await admin('serve',{id,force,choices});
    S.busy=false;
    if(j.needConfirm){if(await confirmBox('Il manque des ingrédients','Manque : '+j.missing.join(', ')+'. Servir quand même ? Le stock descendra à zéro pour ces ingrédients.','Servir quand même'))return serve(id,true,choices);return}
    refresh();
    setTimeout(()=>{const b=document.querySelector('[data-serve="'+id+'"]');if(b){b.classList.remove('pulse');void b.offsetWidth;b.classList.add('pulse')}},60);
    const deltas=j.deltas||{};
    toast(c.name+' servi',()=>act('unserve',{id,deltas},'Service annulé'));
  }catch(e){S.busy=false;if(e.code!=='pin')toast("Le service n'a pas été enregistré, réessaie.")}
}

