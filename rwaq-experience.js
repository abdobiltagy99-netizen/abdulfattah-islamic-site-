(function(){
"use strict";
const $=id=>document.getElementById(id);
const store={
 read(k,d){try{const v=JSON.parse(localStorage.getItem(k));return v==null?d:v}catch(e){return d}},
 write(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}
};
const FAV="rwaq-exp-favorites-v1",HIST="rwaq-exp-history-v1",FONT="rwaq-exp-font-v1";
const USAGE="rwaq-tools-usage-v1",POSITION="rwaq-tools-position-v1";
let favorites=store.read(FAV,[]),historyItems=store.read(HIST,[]);

const toolbar=$("rwaq-experience-tools"),toggle=$("rwaq-tools-toggle"),items=$("rwaq-tools-items");
let usage=store.read(USAGE,{});
function sortTools(){
 if(!items)return;
 [...items.querySelectorAll("[data-rwaq-exp]")].sort((a,b)=>(usage[b.dataset.rwaqExp]||0)-(usage[a.dataset.rwaqExp]||0)).forEach(b=>items.appendChild(b));
 store.write(USAGE,usage);
}
if(toolbar&&toggle&&items){
 let drag=null,moved=false,suppressClick=false;
 toggle.addEventListener("click",()=>{
  if(suppressClick){suppressClick=false;return;}
  const open=items.hidden;
  items.hidden=!open;
  toggle.setAttribute("aria-expanded",String(open));
  toggle.textContent=open?"✕ إغلاق الاختصارات":"☰ الاختصارات";
  if(open)sortTools();
 });
 sortTools();
 const pos=store.read(POSITION,null);
 if(pos&&Number.isFinite(pos.right)&&Number.isFinite(pos.bottom)){
  toolbar.style.right=pos.right+"px";toolbar.style.bottom=Math.max(100,pos.bottom)+"px";
 }
 toggle.addEventListener("pointerdown",e=>{
  if(e.isPrimary===false||(e.button!==0&&e.pointerType==="mouse"))return;
  const r=toolbar.getBoundingClientRect();
  drag={x:e.clientX,y:e.clientY,right:window.innerWidth-r.right,bottom:window.innerHeight-r.bottom};
  moved=false;
 });
 toggle.addEventListener("pointermove",e=>{
  if(!drag)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(Math.abs(dx)+Math.abs(dy)>9)moved=true;
  if(!moved)return;
  const right=Math.max(0,Math.min(window.innerWidth-toolbar.offsetWidth,drag.right-dx));
  const bottom=Math.max(100,Math.min(window.innerHeight-toolbar.offsetHeight,drag.bottom-dy));
  toolbar.style.right=right+"px";toolbar.style.bottom=bottom+"px";
 });
 const endDrag=()=>{
  if(drag&&moved){
   const r=toolbar.getBoundingClientRect();
   store.write(POSITION,{right:Math.max(0,window.innerWidth-r.right),bottom:Math.max(100,window.innerHeight-r.bottom)});
   suppressClick=true;
   setTimeout(()=>{suppressClick=false;},350);
  }
  drag=null;
 };
 toggle.addEventListener("pointerup",endDrag);
 toggle.addEventListener("pointercancel",()=>{drag=null;moved=false;});
 
 items.querySelectorAll("[data-rwaq-exp]").forEach(b=>b.addEventListener("click",()=>{
  const id=b.dataset.rwaqExp;usage[id]=(usage[id]||0)+1;sortTools();
 }));
 window.addEventListener("resize",()=>{
  const r=toolbar.getBoundingClientRect();
  if(r.left<0||r.top<0||r.right>innerWidth||r.bottom>innerHeight){
   toolbar.style.right="8px";toolbar.style.bottom="100px";store.write(POSITION,{right:8,bottom:100});
  }
 });
}

const panels=[...document.querySelectorAll("main section.panel[id]")];
const modal=$("rwaq-exp-modal"),content=$("rwaq-exp-content"),title=$("rwaq-exp-title");
function safe(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function save(){store.write(FAV,favorites);store.write(HIST,historyItems);}
function panelName(id){const p=panels.find(x=>x.id===id);return p?(p.querySelector("h2")?.textContent||id).trim():id;}
function addHistory(id){if(!id||!panels.some(p=>p.id===id))return;historyItems=[id,...historyItems.filter(x=>x!==id)].slice(0,15);store.write(HIST,historyItems);}
function updateFavButtons(){document.querySelectorAll("[data-rwaq-fav]").forEach(b=>{const yes=favorites.includes(b.dataset.rwaqFav);b.setAttribute("aria-pressed",String(yes));b.textContent=yes?"★ محفوظ":"☆ حفظ";});}
panels.forEach(p=>{
 const h=p.querySelector("h2");if(!h)return;
 const b=document.createElement("button");b.type="button";b.className="rwaq-exp-fav";b.dataset.rwaqFav=p.id;b.textContent="☆ حفظ";b.setAttribute("aria-label","إضافة "+h.textContent.trim()+" إلى المفضلة");
 b.addEventListener("click",()=>{const id=b.dataset.rwaqFav;if(favorites.includes(id))favorites=favorites.filter(x=>x!==id);else favorites.unshift(id);store.write(FAV,favorites);updateFavButtons();});
 h.insertAdjacentElement("afterend",b);
});
updateFavButtons();
document.addEventListener("click",e=>{
 const card=e.target.closest(".nav-card[href^='#']");
 if(card){const id=card.getAttribute("href").slice(1);if(panels.some(p=>p.id===id))addHistory(id);}
},true);
function open(name){modal.classList.add("open");modal.setAttribute("aria-hidden","false");render(name);}
function close(){modal.classList.remove("open");modal.setAttribute("aria-hidden","true");}
function render(name){
 title.textContent=name==="favorites"?"المفضلة":name==="history"?"سجل الزيارة":"مركز التحكم الشخصي";
 if(name==="favorites"||name==="history"){
  const ids=name==="favorites"?favorites:historyItems;
  content.innerHTML=ids.length?'<div class="rwaq-exp-list">'+ids.map(id=>'<div class="rwaq-exp-item"><span>'+safe(panelName(id))+'<small>'+(name==="favorites"?"ضمن المفضلة":"آخر زيارة")+'</small></span><button type="button" data-rwaq-open="'+safe(id)+'">فتح</button></div>').join("")+'</div>':'<p>'+(name==="favorites"?"لم تحفظ أقسامًا بعد. اضغط زر «حفظ» بجوار عنوان أي قسم.":"لا يوجد سجل زيارات حتى الآن.")+'</p>';
  content.querySelectorAll("[data-rwaq-open]").forEach(b=>b.addEventListener("click",()=>{const id=b.dataset.rwaqOpen;close();const card=document.querySelector('.nav-card[href="#'+CSS.escape(id)+'"]');if(card)card.click();else{const p=panels.find(x=>x.id===id);if(p)p.scrollIntoView({behavior:"smooth",block:"start"});}}));
  return;
 }
 const font=store.read(FONT,100);
 content.innerHTML='<p>إعدادات العرض والحساب والخصوصية لهذا المتصفح.</p><div class="rwaq-exp-actions"><button type="button" id="rwaq-exp-font-minus">تصغير الخط −</button><span id="rwaq-exp-font-label">'+font+'%</span><button type="button" id="rwaq-exp-font-plus">تكبير الخط +</button><button type="button" id="rwaq-exp-font-reset">افتراضي</button></div><div class="rwaq-exp-actions"><button type="button" id="rwaq-exp-reading">تشغيل/إيقاف وضع القراءة</button><button type="button" id="rwaq-exp-theme">تغيير الوضع الفاتح/الداكن</button><button type="button" id="rwaq-exp-account">إعدادات الحساب</button></div><h3>الخصوصية</h3><p>يمكنك مسح المفضلة وسجل الزيارة المحفوظين محليًا على هذا الجهاز. لن يتم حذف حسابك أو بياناته.</p><div class="rwaq-exp-actions"><button type="button" id="rwaq-exp-clear-history">مسح سجل الزيارة</button><button type="button" id="rwaq-exp-clear-favs">مسح المفضلة</button></div><p id="rwaq-exp-status" aria-live="polite"></p>';
 function setFont(v){v=Math.max(85,Math.min(125,v));store.write(FONT,v);document.documentElement.style.fontSize=v+"%";$("rwaq-exp-font-label").textContent=v+"%";}
 setFont(font);
 $("rwaq-exp-font-minus").onclick=()=>setFont(store.read(FONT,100)-5);
 $("rwaq-exp-font-plus").onclick=()=>setFont(store.read(FONT,100)+5);
 $("rwaq-exp-font-reset").onclick=()=>setFont(100);
 $("rwaq-exp-reading").onclick=()=>{document.body.classList.toggle("rwaq-reading-mode");$("rwaq-exp-status").textContent=document.body.classList.contains("rwaq-reading-mode")?"وضع القراءة مفعّل":"تم إيقاف وضع القراءة";};
 $("rwaq-exp-theme").onclick=()=>$("rwaq-theme-toggle")?.click();
 $("rwaq-exp-account").onclick=()=>{$("account-profile-open")?.click();if(!$("account-profile-open"))$("account-login-open")?.click();};
 $("rwaq-exp-clear-history").onclick=()=>{historyItems=[];store.write(HIST,[]);$("rwaq-exp-status").textContent="تم مسح سجل الزيارة من هذا المتصفح.";};
 $("rwaq-exp-clear-favs").onclick=()=>{favorites=[];store.write(FAV,[]);updateFavButtons();$("rwaq-exp-status").textContent="تم مسح المفضلة من هذا المتصفح.";};
}
document.querySelectorAll("[data-rwaq-exp]").forEach(b=>b.addEventListener("click",()=>{
 const name=b.dataset.rwaqExp;
 if(name==="reading"){document.body.classList.toggle("rwaq-reading-mode");b.textContent=document.body.classList.contains("rwaq-reading-mode")?"📖 إيقاف وضع القراءة":"📖 وضع القراءة";return;}
 open(name);
}));
modal.querySelector("[data-rwaq-exp-close]").addEventListener("click",close);
modal.addEventListener("click",e=>{if(e.target===modal)close();});
document.addEventListener("keydown",e=>{if(e.key==="Escape")close();});
const savedFont=store.read(FONT,100);document.documentElement.style.fontSize=savedFont+"%";
})();