(function(){
 const $=id=>document.getElementById(id), modal=$('rwaq-hub-modal'),content=$('rwaq-hub-content'),title=$('rwaq-hub-title');
 const panels=[...document.querySelectorAll('main section.panel[id]')];
 const safeRead=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback}catch(e){return fallback}};
 const safeWrite=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value))}catch(e){}};
 let favorites=safeRead('rwaq-hub-favorites',[]),historyList=safeRead('rwaq-hub-history',[]);
 const notices=[{t:'اختصارات الموقع',d:'أصبح الوصول إلى البحث والمفضلة والإعدادات أسرع من الأزرار العائمة.'},{t:'خصوصيتك',d:'المفضلة وسجل الزيارة محفوظان محليًا على هذا الجهاز والمتصفح.'}];
 function refreshCounts(){$('rwaq-fav-count').textContent=favorites.length;}
 function openModal(name){modal.classList.add('open');modal.setAttribute('aria-hidden','false');render(name);}
 function closeModal(){modal.classList.remove('open');modal.setAttribute('aria-hidden','true');}
 function escapeHtml(v){return String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
 function record(panel){historyList=[panel.id,...historyList.filter(x=>x!==panel.id)].slice(0,12);safeWrite('rwaq-hub-history',historyList);}
 function go(id){const p=panels.find(x=>x.id===id);if(!p)return;panels.forEach(x=>x.hidden=x!==p);document.querySelectorAll('.nav-card[href^="#"]').forEach(a=>a.setAttribute('aria-expanded',String(a.getAttribute('href')==='#'+id)));history.replaceState(null,'','#'+id);record(p);closeModal();p.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});}
 function addFavButton(el,label,id){if(el.querySelector(':scope > .rwaq-hub-fav'))return;const b=document.createElement('button');b.className='rwaq-hub-fav';b.type='button';b.dataset.favId=id;b.textContent='☆ حفظ في المفضلة';b.setAttribute('aria-pressed',String(favorites.some(x=>x.id===id)));if(b.getAttribute('aria-pressed')==='true')b.textContent='★ محفوظ';b.addEventListener('click',()=>{const i=favorites.findIndex(x=>x.id===id);if(i>=0)favorites.splice(i,1);else favorites.unshift({id,label});safeWrite('rwaq-hub-favorites',favorites);b.setAttribute('aria-pressed',String(i<0));b.textContent=i<0?'★ محفوظ':'☆ حفظ في المفضلة';refreshCounts();});el.appendChild(b);}
 panels.forEach(p=>{const h=p.querySelector('h2');if(h)addFavButton(h.parentElement,h.textContent.trim(),p.id);});
 document.querySelectorAll('main .dhikr,main .library-card,main .sermon-teacher,main .audio-item').forEach((el,i)=>{const p=el.closest('.panel');if(!p)return;const label=(el.querySelector('h3,.library-toggle,button')?.textContent||el.textContent||'محتوى').trim().replace(/\s+/g,' ').slice(0,90);addFavButton(el,label,p.id+'::item'+i);});
 function render(name){
  title.textContent=name==='search'?'البحث الشامل':name==='favorites'?'المفضلة':name==='center'?'مركز التحكم الشخصي':'التنبيهات';
  if(name==='search'){
   content.innerHTML='<input class="rwaq-hub-search" id="rwaq-hub-query" type="search" placeholder="ابحث في محتويات الموقع…" autocomplete="off"><div class="rwaq-hub-results" id="rwaq-hub-results"></div>';
   const input=$('rwaq-hub-query'),out=$('rwaq-hub-results');
   function run(){const q=input.value.trim().toLocaleLowerCase('ar');const results=panels.map(p=>({p,h:p.querySelector('h2')?.textContent||'',txt:p.innerText||''})).filter(x=>!q||(x.h+' '+x.txt).toLocaleLowerCase('ar').includes(q)).slice(0,30);out.innerHTML=results.length?results.map(x=>'<button class="rwaq-hub-result" data-open="'+x.p.id+'">'+escapeHtml(x.h)+'<small>'+escapeHtml((x.txt||'').replace(/\s+/g,' ').slice(0,115))+'</small></button>').join(''):'<p>لا توجد نتائج مطابقة.</p>';out.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>go(b.dataset.open));}
   input.addEventListener('input',run);run();input.focus();
  }else if(name==='favorites'){
   content.innerHTML=favorites.length?favorites.map(x=>'<div class="rwaq-hub-row"><span>'+escapeHtml(x.label)+'</span><button class="rwaq-hub-action" data-fav-open="'+escapeHtml(x.id.split('::')[0])+'">فتح</button></div>').join(''):'<p>لم تحفظ أي عناصر بعد. استخدم زر «حفظ في المفضلة» بجوار المحتوى.</p>';
   content.querySelectorAll('[data-fav-open]').forEach(b=>b.onclick=()=>go(b.dataset.favOpen));
  }else if(name==='center'){
   content.innerHTML='<p>إعدادات العرض وسجل استخدامك على هذا الجهاز.</p><div class="rwaq-hub-settings"><button id="rwaq-font-up">تكبير الخط +</button><button id="rwaq-font-down">تصغير الخط −</button><button id="rwaq-font-reset">حجم عادي</button><button id="rwaq-history-clear">مسح سجل الزيارة</button><button id="rwaq-data-clear">مسح المفضلة والسجل</button></div><h3>آخر ما زرته</h3><div id="rwaq-history-list"></div><p id="rwaq-hub-status" aria-live="polite"></p>';
   const hist=$('rwaq-history-list');hist.innerHTML=historyList.length?historyList.map(id=>{const p=panels.find(x=>x.id===id);return p?'<div class="rwaq-hub-row">'+escapeHtml(p.querySelector('h2')?.textContent||id)+'<button class="rwaq-hub-action" data-hist-open="'+id+'">فتح</button></div>':''}).join(''):'<p>لا يوجد سجل زيارات حتى الآن.</p>';
   hist.querySelectorAll('[data-hist-open]').forEach(b=>b.onclick=()=>go(b.dataset.histOpen));
   $('rwaq-font-up').onclick=()=>document.body.classList.add('rwaq-large-text');$('rwaq-font-down').onclick=()=>document.body.classList.remove('rwaq-large-text');$('rwaq-font-reset').onclick=()=>document.body.classList.remove('rwaq-large-text');
   $('rwaq-history-clear').onclick=()=>{historyList=[];safeWrite('rwaq-hub-history',[]);hist.innerHTML='<p>تم مسح سجل الزيارة من هذا الجهاز.</p>';};
   $('rwaq-data-clear').onclick=()=>{favorites=[];historyList=[];safeWrite('rwaq-hub-favorites',[]);safeWrite('rwaq-hub-history',[]);refreshCounts();content.innerHTML='<p>تم مسح المفضلة والسجل من هذا الجهاز.</p>';};
  }else{
   content.innerHTML=notices.map(n=>'<div class="rwaq-hub-row"><span><strong>'+escapeHtml(n.t)+'</strong><br><small>'+escapeHtml(n.d)+'</small></span></div>').join('')+'<p>التنبيهات هنا توضيحية داخل الموقع؛ لا توجد خدمة إشعارات فورية أو رسائل من الخادم مفعّلة.</p>';
   $('rwaq-notice-count').textContent='0';
  }
 }
 document.querySelectorAll('#rwaq-personal-hub [data-hub]').forEach(b=>b.addEventListener('click',()=>openModal(b.dataset.hub)));
 modal.querySelector('.rwaq-hub-close').addEventListener('click',closeModal);modal.addEventListener('click',e=>{if(e.target===modal)closeModal();});document.addEventListener('keydown',e=>{if(e.key==='Escape')closeModal();});
 document.addEventListener('click',e=>{const a=e.target.closest('.nav-card[href^="#"]');if(a){const p=panels.find(x=>'#'+x.id===a.getAttribute('href'));if(p&&!p.hidden)record(p);}});
 refreshCounts();
 const loading=$('rwaq-loading-screen');const finish=()=>loading?.classList.add('done');window.addEventListener('load',()=>setTimeout(finish,220));setTimeout(finish,3500);
 // Lightweight visit milestones, stored only on this browser.
 const visits=safeRead('rwaq-visit-count',0)+1;safeWrite('rwaq-visit-count',visits);
 if(visits>=3&&!safeRead('rwaq-achievement-3',false)){safeWrite('rwaq-achievement-3',true);notices.push({t:'شارة الزائر المنتظم 🏅',d:'زرت رواق بلتاجي عدة مرات على هذا الجهاز. شكرًا لزيارتك.'});$('rwaq-notice-count').textContent='1';}
})();
