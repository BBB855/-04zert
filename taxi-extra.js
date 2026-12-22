(()=>{
const ROLE=document.currentScript.dataset.role, el=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
document.head.insertAdjacentHTML('beforeend',`<style>
.x{position:fixed;z-index:5000;background:#fff;color:#111;border:1px solid #ddd;border-radius:14px;box-shadow:0 6px 24px #0002;padding:12px;font:14px system-ui}
.x[hidden]{display:none}.x button{border:0;border-radius:8px;background:#111;color:#fff;padding:8px 10px;margin:2px;cursor:pointer}
.x input{border:1px solid #ccc;border-radius:8px;padding:8px;font-size:16px;max-width:100%}
#xT{top:70px;left:50%;transform:translateX(-50%);text-align:center;min-width:220px}#xT b{display:block;font-size:26px}.red{color:#d11}
#xB{right:10px;top:45%;padding:4px}#xP{inset:8% 4% 4%;overflow:auto}.m{margin:6px 0;padding:8px;background:#f2f2f2;border-radius:8px}</style>`);
document.body.insertAdjacentHTML('beforeend','<div id="xT" class="x" hidden></div><div id="xB" class="x" hidden></div><div id="xP" class="x" hidden></div>');
const T=el('xT'),B=el('xB'),P=el('xP');
const key=()=>ROLE==='passenger'?(passenger&&passenger.id):(S&&S.token);
const fail=e=>alert(e.message);
let view='', tab='passengers', data, rows=[];
const close='<button data-a="close">Жабу ✕</button>';

/* ---- подержка чаты (таксист, клиент) ---- */
const bubbles=(list,mine)=>list.map(m=>`<div class="m"><small>${m.from_admin===mine?'Сіз':m.from_admin?'Подержка':'Қолданушы'}</small><br>${esc(m.body)}</div>`).join('');
async function chat(text){
  const list=await rpc('chat',{p_role:ROLE,p_key:key(),p_text:text||null});
  if(!el('xL')) P.innerHTML=close+'<h3>Подержка</h3><div id="xL"></div><input id="xI" placeholder="Хабарлама"><button data-a="send">Жіберу</button>';
  el('xL').innerHTML=bubbles(list,false);
}
async function wallet(){
  const w=await rpc('driver_wallet',{p_token:key()});
  P.innerHTML=close+`<h3>Баланс: <span class="${w.balance<0?'red':''}">${w.balance} тг</span></h3><p>Бағаңыз: ⭐ ${w.rating??'—'}. Қарыз ${w.limit} тг-ден асса, балансты толтырыңыз.</p>`+w.trips.map(t=>`<div class="m">${esc(t.to_address)} · ${t.price} тг · ${t.rating?'⭐'+t.rating:'бағасыз'}</div>`).join('');
}

/* ---- таймер және бағалау ---- */
let ride=localStorage.getItem('taxiRide-'+ROLE), goodUntil=0, last='';
async function timer(){
  const cur=ROLE==='passenger'?currentOrder:(active&&active.id);
  if(cur&&cur!==ride){ride=cur;localStorage.setItem('taxiRide-'+ROLE,ride)}
  if(!ride||!key()){T.hidden=true;return}
  const r=await rpc('ride_state',{p_order:ride});
  if(!r){T.hidden=true;return}
  const clock=(title,end)=>{const s=Math.floor((new Date(end)-new Date(r.now))/1000),a=Math.abs(s);
    return `${title}<b class="${s<0?'red':''}">${s<0?'-':''}${String(a/60|0).padStart(2,'0')}:${String(a%60).padStart(2,'0')}</b>`};
  let h='';
  if(r.status==='accepted'&&ROLE==='passenger') h=clock('Такси келе жатыр',r.arrive);
  if(r.status==='arrived_pickup') h=clock(ROLE==='passenger'?'Такси келді!':'Клиентті күту',r.wait);
  if(r.status==='in_trip'){ if(last!=='in_trip') goodUntil=Date.now()+6000; if(Date.now()<goodUntil) h='<b>Жолыңыз болсын!</b>'; }
  if(r.status==='completed'&&ROLE==='passenger'&&!r.rating) h='Таксистті бағалаңыз<br>'+[1,2,3,4,5].map(n=>`<button data-a="rate" data-n="${n}">${n}★</button>`).join('');
  last=r.status; if(T.innerHTML!==h) T.innerHTML=h; T.hidden=!h;
}

/* ---- админ ---- */
const names={passengers:'Клиенттер',drivers:'Таксистер',orders:'Тапсырыстар',wallet_tx:'Баланс тарихы',events:'Журнал',settings:'Баптау',cp:'Чат: клиенттер',cd:'Чат: таксистер'};
async function admin(){
  data=await rpc('admin_data',{p_token:key()});
  let h=close+Object.entries(names).map(([k,v])=>`<button data-a="tab" data-n="${k}">${v}</button>`).join('')+`<h3>${names[tab]}</h3>`;
  if(tab==='cp'||tab==='cd'){
    const role=tab==='cp'?'passenger':'driver', users=data[role+'s'];
    [...new Set(data.messages.filter(m=>m.role===role).map(m=>m.user_id))].forEach(id=>{
      const u=users.find(x=>x.id===id)||{};
      h+=`<div class="m"><b>${esc(u.full_name)} ${esc(u.phone)}</b>`+data.messages.filter(m=>m.role===role&&m.user_id===id).map(m=>`<div>${m.from_admin?'Админ':'Ол'}: ${esc(m.body)} <button data-a="del" data-t="messages" data-id="${m.id}">✕</button></div>`).join('')+`<input id="r${id}" placeholder="Жауап"><button data-a="reply" data-t="${role}" data-id="${id}">Жіберу</button></div>`;
    });
  } else {
    rows=data[tab];
    h+=rows.map((r,i)=>`<div class="m">${Object.entries(r).filter(([k])=>k!=='id').map(([k,v])=>`${k}: <b>${esc(v)}</b>`).join(' · ')}<br><button data-a="edit" data-i="${i}">Өңдеу</button>${tab==='settings'?'':`<button data-a="del" data-t="${tab}" data-id="${r.id}">Өшіру</button>`}${tab==='drivers'?`<button data-a="top" data-id="${r.id}">Баланс толтыру</button>`:''}</div>`).join('')||'Бос';
  }
  P.innerHTML=h;
}
const act=(a,t,id,d)=>rpc('admin_act',{p_token:key(),p_act:a,p_table:t,p_id:String(id),p_data:d||{}});

B.addEventListener('click',async e=>{
  view=e.target.dataset.v; if(!view) return; P.innerHTML=close; P.hidden=false;
  try{ await (view==='chat'?chat():view==='wallet'?wallet():admin()) }catch(x){fail(x)}
});
document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-a]'); if(!b||!(T.contains(b)||P.contains(b))) return;
  const {a,n,t,id,i}=b.dataset;
  try{
    if(a==='close'){P.hidden=true;view='';P.innerHTML='';return}
    if(a==='rate'){await rpc('rate_order',{p_order:ride,p_passenger:passenger.id,p_stars:+n});T.hidden=true;return}
    if(a==='send'){const v=el('xI').value;el('xI').value='';return await chat(v)}
    if(a==='tab') tab=n;
    if(a==='del'){ if(!confirm('Өшіру керек пе? Клиентпен бірге оның тапсырыстары да өшеді.'))return; await act('delete',t,id) }
    if(a==='reply'){const v=el('r'+id).value.trim(); if(!v)return; await act('reply',t,id,{body:v})}
    if(a==='top'){const v=+prompt('Сома, тг'); if(!v)return; await act('topup','drivers',id,{amount:v})}
    if(a==='edit'){ const r=rows[i], skip=['id','balance','stars'];
      if(tab==='wallet_tx') skip.push('full_name');
      b.parentElement.innerHTML=Object.entries(r).filter(([k])=>!skip.includes(k)).map(([k,v])=>`<div>${k} <input data-k="${k}" value="${esc(v)}"></div>`).join('')+`<button data-a="save" data-id="${r.id}">Сақтау</button>`; return }
    if(a==='save'){const d={};b.parentElement.querySelectorAll('[data-k]').forEach(x=>d[x.dataset.k]=x.value===''?null:x.value); await act('edit',tab,id,d)}
    await admin();
  }catch(x){fail(x)}
});

async function loop(){
  try{
    const k=key(); B.hidden=!k;
    const h=ROLE==='admin'?'<button data-v="admin">Басқару / Подержка</button>':'<button data-v="chat">Подержка</button>'+(ROLE==='driver'?'<br><button data-v="wallet">Баланс ⭐</button>':'');
    if(B.innerHTML!==h) B.innerHTML=h;
    if(!k){P.hidden=true;view=''}
    if(ROLE!=='admin') await timer();
    if(view==='chat'&&k) await chat();
    if(view==='admin'&&(tab==='cp'||tab==='cd')&&!P.querySelector('input:focus')&&![...P.querySelectorAll('input')].some(x=>x.value)) await admin();
  }catch(e){console.warn(e.message)}
  setTimeout(loop,2000);
}
loop();
})();
