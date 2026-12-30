const $=s=>document.querySelector(s),uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const iso=d=>new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,10);
const today=()=>iso(new Date()),date=s=>new Date(s+'T12:00');
let S={stops:[],notes:{},set:{theme:'auto',app:'apple',mode:'driving'}},day=today(),db,open,viewing,vmap,maps=[],travel={},asked,tab='day',filt='open';
const PIN='<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z"/></svg>',
 ARROW='<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M3 11l18-8-8 18-2-8z"/></svg>',
 MAG='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l5 5"/></svg>';
const mapStyle=()=>'https://tiles.openfreemap.org/styles/'+(dark()?'dark':'liberty');
const dark=()=>S.set.theme=='dark'||S.set.theme=='auto'&&matchMedia('(prefers-color-scheme:dark)').matches;

const idb=()=>new Promise((ok,no)=>{const r=indexedDB.open('errands',1);r.onupgradeneeded=()=>r.result.createObjectStore('s');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const save=()=>{const t=db.transaction('s','readwrite');t.objectStore('s').put(S,'state');t.onabort=()=>alert('Could not save. Device storage may be full.')};

const sorted=()=>{const a=S.stops.filter(s=>s.date==day);return[...a.filter(s=>s.time).sort((x,y)=>x.time.localeCompare(y.time)),...a.filter(s=>!s.time)]};
const located=s=>s.lat!=null;

function directions(a,b,m=S.set.mode){const p=s=>+s.lat+','+ +s.lon;
 return S.set.app=='apple'?`https://maps.apple.com/?${a?'saddr='+p(a)+'&':''}daddr=${p(b)}&dirflg=${{driving:'d',walking:'w',transit:'r'}[m]}`
 :`https://www.google.com/maps/dir/?api=1${a?'&origin='+p(a):''}&destination=${p(b)}&travelmode=${m}`}

const items=s=>s.items.map((c,i)=>`<div class="row"><button class="tick" data-a="tick" data-id="${esc(s.id)}" data-i="${i}" aria-label="Toggle">${c.d?'●':'○'}</button><span class="grow ${c.d?'struck':''}">${esc(c.t)}</span></div>`).join('');
function card(s,showDate){return `<article class="card ${s.done?'done':''}" data-id="${esc(s.id)}"><div class="row"><div class="grow"><h2>${s.time?esc(s.time)+(endTime(s)?'–'+endTime(s):'')+' ':''}${esc(s.title)}</h2><small>${[showDate&&date(s.date).toLocaleDateString(undefined,{weekday:'short',day:'numeric',month:'short'}),s.place].filter(Boolean).map(esc).join(' · ')}</small></div>
<button data-a="done" data-id="${esc(s.id)}">${s.done?'Reopen':'Done'}</button><button data-a="edit" data-id="${esc(s.id)}">Edit</button></div>
${s.done?'':`${located(s)?`<div class="map" data-id="${esc(s.id)}"></div>`:''}${items(s)}
<small>${[s.links.length&&'🔗 '+s.links.length,s.photos.length&&'🖼 '+s.photos.length,s.notes&&'📝 Note'].filter(Boolean).join('&emsp;')}</small>`}
${!s.time&&tab=='day'?`<div><button data-a="up" data-id="${esc(s.id)}">Move up</button></div>`:''}</article>`}

function allView(tabs){
 const todo=S.stops.filter(s=>!s.done),done=S.stops.filter(s=>s.done),want=filt=='done'?done:todo,
  byTime=(x,y)=>x.time&&y.time?x.time.localeCompare(y.time):x.time?-1:y.time?1:0,
  tm=iso(new Date(Date.now()+864e5)),ye=iso(new Date(Date.now()-864e5)),yr=today().slice(0,4);
 want.sort((x,y)=>(filt=='done'?y.date.localeCompare(x.date):x.date.localeCompare(y.date))||byTime(x,y));
 const label=k=>filt=='open'&&k<today()?'Overdue':k==today()?'Today':k==tm?'Tomorrow':k==ye?'Yesterday':date(k).toLocaleDateString(undefined,{weekday:'long',day:'numeric',month:'long',year:k.slice(0,4)!=yr?'numeric':undefined});
 let h=`<div class="row"><h1 class="grow">All errands</h1><button data-a="settings" aria-label="Settings">⚙︎</button></div>${tabs}
 <div class="seg" role="group" aria-label="Show"><button class="${filt=='open'?'on':''}" data-a="filt" data-f="open">Outstanding (${todo.length})</button><button class="${filt=='done'?'on':''}" data-a="filt" data-f="done">Completed (${done.length})</button></div>`,g='';
 want.forEach(s=>{const l=label(s.date);if(l!=g){g=l;h+=`<h2 class="grp ${l=='Overdue'?'warn':''}">${esc(l)}</h2>`}h+=card(s,l=='Overdue')});
 if(!want.length)h+=`<p class="card sub">${filt=='done'?'No completed errands yet.':'Nothing outstanding.'}</p>`;
 return h}

function render(){
 maps.forEach(m=>m.remove());maps=[];watcher.disconnect();
 document.documentElement.dataset.theme=S.set.theme;
 const tabs=`<div class="seg" role="group" aria-label="View"><button class="${tab=='day'?'on':''}" data-a="tab" data-t="day">By day</button><button class="${tab=='all'?'on':''}" data-a="tab" data-t="all">All errands</button></div>`;
 let h,list=[];
 if(tab=='all')h=allView(tabs);
 else{
 list=sorted();const d=date(day),mon=new Date(d);mon.setDate(d.getDate()-(d.getDay()+6)%7);
 const week=[...Array(7)].map((_,i)=>{const x=new Date(mon);x.setDate(mon.getDate()+i);const k=iso(x);return `<button data-a="day" data-d="${k}" class="${k==day?'on':''}">${'MTWTFSS'[i]}<br>${x.getDate()}</button>`}).join('');
 const old=S.stops.filter(s=>s.date<today()&&!s.done);
 h=`<div class="row"><h1 class="grow">${d.toLocaleDateString(undefined,{weekday:'long',day:'numeric',month:'long'})}</h1><button data-a="settings" aria-label="Settings">⚙︎</button></div>${tabs}
 <div class="row"><button data-a="shift" data-n="-7" aria-label="Previous week">‹</button><div class="row week grow">${week}</div><button data-a="shift" data-n="7" aria-label="Next week">›</button></div>
 <p class="sub">${list.filter(s=>s.done).length} of ${list.length} done</p>`;
 if(day==today()&&old.length&&!asked)h+=`<div class="card">${old.length} unfinished from earlier days.<div><button data-a="carry">Move to today</button><button data-a="skip">Not now</button></div></div>`;
 let tl=false;
 list.forEach((s,i)=>{const p=list[i-1];
  if(s.time&&!tl){h+='<div class="timeline">';tl=true}
  if(!s.time&&tl){h+='</div>';tl=false}
  if(!s.time&&(!p||p.time))h+='<h2>Anytime</h2>';
  if(p&&p.time&&s.time&&located(p)&&located(s))h+=routeCard(i,p,s);
  h+=s.time?`<div class="tl ${s.done?'isdone':''}">${card(s)}</div>`:card(s)});
 if(tl)h+='</div>';
 if(!list.length)h+='<p class="card">No stops yet. Tap + to add your first errand.</p>';
 h+=`<h2>Day notes</h2><textarea id="daynote" rows="3">${esc(S.notes[day])}</textarea>`;
 }
 $('#app').innerHTML=h;
 document.querySelectorAll('.map,.rmap').forEach(e=>watcher.observe(e));
 legs(list);
}

const modeName={driving:'Driving',walking:'Walking',transit:'Transit'};
const mins=t=>+t.slice(0,2)*60+ +t.slice(3);
const modeOf=b=>b.mode||S.set.mode;
function routeCard(i,a,b){const m=modeOf(b);const end=(s,c,l)=>`<div class="rend"><span class="pin ${c}">${l}</span><span class="grow">${esc(s.title||s.place)}</span><small>${esc(s.time)}</small></div>`;
 return `<div class="tl r"><div class="route" data-leg="${i}"><div class="rhead"><div><div class="rt">Calculating…</div><div class="rs">${modeName[m]}</div></div>
 <a class="open" href="${directions(a,b,m)}" target="_blank" rel="noopener">Open route</a></div>
 <div class="seg" role="group" aria-label="Transport">${Object.entries(modeName).map(([k,v])=>`<button class="${k==m?'on':''}" data-a="rmode" data-id="${esc(b.id)}" data-m="${k}" aria-pressed="${k==m}">${v}</button>`).join('')}</div>
 <div class="rmap" data-leg="${i}"></div><div class="rw warn"></div>${end(a,'s','A')}${end(b,'e','B')}</div></div>`}

// MapLibre opens its credit text on load and only folds it after a pan or zoom. These maps don't move, so fold it ourselves; the (i) button still opens it.
function newMap(o){const m=new maplibregl.Map(o),fold=()=>m.getContainer().querySelectorAll('.maplibregl-ctrl-attrib').forEach(el=>{el.classList.remove('maplibregl-compact-show');el.removeAttribute('open')});
 m.on('load',fold);m.once('idle',fold);return m}
function unmount(e){if(e.map){maps=maps.filter(m=>m!=e.map);e.map.remove();e.map=null}}
function pin(m,s,c,t){const el=document.createElement('div');el.className='pin '+c;el.textContent=t;new maplibregl.Marker({element:el}).setLngLat([+s.lon,+s.lat]).addTo(m)}
function mountRoute(e){if(!e._vis||!e._data||e.map)return;const d=e._data,c=d.coords;
 const bd=c.reduce((x,q)=>x.extend(q),new maplibregl.LngLatBounds(c[0],c[0]));
 const m=e.map=newMap({container:e,style:mapStyle(),bounds:bd,fitBoundsOptions:{padding:44,maxZoom:16},interactive:false,attributionControl:{compact:true}});
 maps.push(m);
 m.on('load',()=>{m.addSource('r',{type:'geojson',data:{type:'Feature',geometry:{type:'LineString',coordinates:c}}});
  if(d.line){m.addLayer({id:'rc',type:'line',source:'r',layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':dark()?'#0b2a4a':'#fff','line-width':11}});
   m.addLayer({id:'rl',type:'line',source:'r',layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#007aff','line-width':6}})}
  else m.addLayer({id:'rl',type:'line',source:'r',paint:{'line-color':'#007aff','line-width':4,'line-dasharray':[1.5,2]}})});
 pin(m,e._a,'s','A');pin(m,e._b,'e','B')}

// Maps are created only while on screen: browsers limit how many can exist at once.
const watcher=new IntersectionObserver(es=>es.forEach(({target:e,isIntersecting:v})=>{
 if(e.classList.contains('rmap')){e._vis=v;if(v)mountRoute(e);else unmount(e);return}
 if(v&&!e.map){const s=S.stops.find(x=>x.id==e.dataset.id);
  e.map=newMap({container:e,style:mapStyle(),center:[s.lon,s.lat],zoom:14,interactive:false,attributionControl:{compact:true}});
  new maplibregl.Marker({color:'#ff3b30'}).setLngLat([s.lon,s.lat]).addTo(e.map);maps.push(e.map)}
 else if(!v)unmount(e)}),{rootMargin:'200px'});

function fill(el,a,b,d){const m=modeOf(b),gap=mins(b.time)-mins(a.time)-(+a.dur||0);
 el.querySelector('.rt').textContent=d.min!=null?`${d.min} min`:m=='transit'?'Transit':'Route';
 el.querySelector('.rs').textContent=[d.km!=null&&d.km.toFixed(1)+' km',modeName[m],d.err&&'Preview unavailable'].filter(Boolean).join(' · ');
 el.querySelector('.rw').textContent=d.min!=null&&d.min>gap?(gap>0?`Only ${gap} min between stops`:'Stops overlap'):'';
 const mp=el.querySelector('.rmap');mp._data=d;mp._a=a;mp._b=b;mountRoute(mp)}

let queue=Promise.resolve(),run=0;
function legs(list){const r=++run;list.forEach((b,i)=>{const a=list[i-1];if(!a||!a.time||!b.time||!located(a)||!located(b))return;
 queue=queue.then(async()=>{if(r!=run)return;const m=modeOf(b),k=[m,a.lat,a.lon,b.lat,b.lon].join();
  let d=travel[k],fetched=false;
  if(!d){d={min:null,km:null,line:false,coords:[[+a.lon,+a.lat],[+b.lon,+b.lat]]};
   if(m!='transit'){try{const j=await(await fetch(`https://routing.openstreetmap.de/routed-${m=='walking'?'foot':'car'}/route/v1/driving/${+a.lon},${+a.lat};${+b.lon},${+b.lat}?overview=full&geometries=geojson`)).json(),q=j.routes[0];
     d={min:Math.ceil(q.duration/60),km:q.distance/1000,line:true,coords:q.geometry.coordinates};travel[k]=d;fetched=true}catch{d.err=true}}
   else travel[k]=d}
  if(r!=run)return;const el=$(`.route[data-leg="${i}"]`);if(el)fill(el,a,b,d);
  if(fetched)await new Promise(f=>setTimeout(f,1100))})})}

const info=f=>{const p=f.properties,st=[p.housenumber,p.street].filter(Boolean).join(' '),title=p.name||st||p.city||p.state||p.country||'Unknown place';
 return{title,sub:[p.name?st:'',p.city,p.state,p.country].filter(x=>x&&x!==title).join(', ')}};
const msg=t=>`<div class="rrow sub">${t}</div>`;
const here=()=>navigator.geolocation?`<button class="rrow" data-a="here"><span class="ico blue">${ARROW}</span><span class="rtxt"><b>Current Location</b></span></button>`:'';
let qt,qa;
function search(q){clearTimeout(qt);qa?.abort();const out=$('#found');if(!out)return;q=q.trim();
 if(q.length<2){out.innerHTML=q?'':here();return}
 out.innerHTML=msg('Searching…');
 qt=setTimeout(async()=>{qa=new AbortController();
  const near=S.stops.find(x=>x.date==day&&located(x))||S.stops.find(located),bias=near?`&lat=${+near.lat}&lon=${+near.lon}`:'';
  try{const j=await(await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=6&lang=en${bias}`,{signal:qa.signal})).json();
   if(!$('#q')||$('#q').value.trim()!=q)return;
   out.innerHTML=j.features.map(f=>{const i=info(f),[lon,lat]=f.geometry.coordinates;
    return `<button class="rrow" data-a="pick" data-lat="${+lat}" data-lon="${+lon}" data-name="${esc(i.title)}" data-sub="${esc(i.sub)}"><span class="ico">${PIN}</span><span class="rtxt"><b>${esc(i.title)}</b><small>${esc(i.sub)}</small></span></button>`}).join('')||msg('No results')}
  catch(err){if(err.name!='AbortError')out.innerHTML=msg('Search unavailable. Check your connection.')}},300)}

function view(id){viewing=id;open=null;viewSheet()}
function endTime(s){if(!s.time||!+s.dur)return'';const t=mins(s.time)+ +s.dur;return String(Math.floor(t/60)%24).padStart(2,'0')+':'+String(t%60).padStart(2,'0')}
function viewSheet(){const s=S.stops.find(x=>x.id==viewing);if(!s)return;if(vmap){vmap.remove();vmap=null}
 const when=s.time?s.time+(endTime(s)?'–'+endTime(s):''):'Anytime',safe=u=>/^https?:\/\//i.test(u)?esc(u):'#';
 $('#sheet').innerHTML=`<div class="row"><button data-a="edit" data-id="${esc(s.id)}">Edit</button><span class="grow"></span><button data-a="close">Close</button></div>
 <h1>${esc(s.title)}</h1><p class="sub">${esc(when)}${s.place?' · '+esc(s.place):''}</p>${s.addr?`<p class="sub">${esc(s.addr)}</p>`:''}
 ${located(s)?`<div id="vmap" class="vmapbox"></div><p><a href="${directions(null,s)}" target="_blank" rel="noopener">Open in ${S.set.app=='apple'?'Apple':'Google'} Maps</a></p>`:''}
 ${s.items.length?`<h2>Checklist</h2><div id="vchk">${items(s)}</div>`:''}
 ${s.notes?`<h2>Notes</h2><p class="pre">${esc(s.notes)}</p>`:''}
 ${s.links.length?`<h2>Links</h2>${s.links.map(l=>`<div><a target="_blank" rel="noopener" href="${safe(l.u)}">${esc(l.l||l.u)}</a></div>`).join('')}`:''}
 ${s.photos.length?`<h2>Photos</h2><div class="photos">${s.photos.map((p,i)=>`<img src="${/^data:image\//.test(p)?esc(p):''}" alt="Photo ${i+1}">`).join('')}</div>`:''}
 <p><button data-a="done" data-id="${esc(s.id)}">${s.done?'Reopen':'Mark done'}</button></p>`;
 if(!$('#sheet').open)$('#sheet').showModal();
 if(located(s)){vmap=newMap({container:'vmap',style:mapStyle(),center:[s.lon,s.lat],zoom:15,interactive:false,attributionControl:{compact:true}});
  new maplibregl.Marker({color:'#ff3b30'}).setLngLat([s.lon,s.lat]).addTo(vmap)}}

function sheet(){if(vmap){vmap.remove();vmap=null}viewing=null;const s=S.stops.find(x=>x.id==open),f=(k,l,t='text')=>`<label><small>${l}</small><input type="${t}" data-f="${k}" value="${esc(s[k])}"></label>`;
 $('#sheet').innerHTML=`<div class="row"><span class="grow"></span><button data-a="close">Close</button></div>
 ${f('title','Title')}
 <div class="grid2"><label><small>Start</small><input type="time" data-f="time" value="${esc(s.time)}"></label><label><small>End</small><input type="time" id="endt" value="${endTime(s)}"></label></div>
 ${f('date','Date','date')}
 <h2>Place</h2>
 ${located(s)?`<div class="picked"><span class="ico red">${PIN}</span><span class="rtxt"><b>${esc(s.place)}</b><small>${esc(s.addr)}</small></span><button data-a="unplace">Remove</button></div>`:''}
 <div class="search"><span class="mag">${MAG}</span><input id="q" type="search" placeholder="${located(s)?'Change place':'Search or enter an address'}" enterkeyhint="search" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"><button class="clr" data-a="qclear" aria-label="Clear search">×</button></div>
 <div id="found" class="results"></div>
 <h2>Checklist</h2>${s.items.map((c,i)=>`<div class="row"><button class="tick" data-a="tick" data-id="${esc(s.id)}" data-i="${i}" aria-label="Toggle">${c.d?'●':'○'}</button><input class="grow" data-item="${i}" value="${esc(c.t)}"><button data-a="iup" data-i="${i}" aria-label="Move up">↑</button><button data-a="idel" data-i="${i}" aria-label="Delete item">×</button></div>`).join('')}
 <input id="new" placeholder="New item, then Return" enterkeyhint="enter">
 <h2>Notes</h2><textarea data-f="notes" rows="4">${esc(s.notes)}</textarea>
 <h2>Links</h2>${s.links.map((l,i)=>`<div class="row"><a class="grow" target="_blank" rel="noopener" href="${/^https?:\/\//i.test(l.u)?esc(l.u):'#'}">${esc(l.l||l.u)}</a><button data-a="ldel" data-i="${i}" aria-label="Delete link">×</button></div>`).join('')}
 <input id="url" placeholder="Web address"><div class="row"><input id="label" class="grow" placeholder="Label (optional)"><button data-a="link">Add link</button></div>
 <h2>Photos</h2><div class="photos">${s.photos.map((p,i)=>`<div><img src="${/^data:image\//.test(p)?esc(p):''}" alt="Photo ${i+1}"><br><button data-a="pdel" data-i="${i}">Remove</button></div>`).join('')}</div>
 <input type="file" id="photo" accept="image/*" multiple>
 <p><button data-a="del" class="warn">Delete stop</button></p>`;
 if(!$('#sheet').open)$('#sheet').showModal()}

function settings(){open=null;const o=(k,v)=>`<p><select data-set="${k}" aria-label="${k}">${v.map(([a,b])=>`<option value="${a}" ${S.set[k]==a?'selected':''}>${b}</option>`).join('')}</select></p>`;
 $('#sheet').innerHTML=`<div class="row"><h2 class="grow">Settings</h2><button data-a="close">Close</button></div>
 ${o('theme',[['auto','Appearance: system'],['light','Light'],['dark','Dark']])}${o('app',[['apple','Directions in Apple Maps'],['google','Directions in Google Maps']])}${o('mode',[['driving','Default transport: Driving'],['walking','Default transport: Walking'],['transit','Default transport: Transit']])}
 <button data-a="export">Export backup</button><h2>Restore a backup</h2><input type="file" id="restore" accept=".json">`;$('#sheet').showModal()}

const shrink=async file=>{const b=await createImageBitmap(file),k=Math.min(1,1200/Math.max(b.width,b.height)),c=document.createElement('canvas');c.width=b.width*k;c.height=b.height*k;c.getContext('2d').drawImage(b,0,0,c.width,c.height);return c.toDataURL('image/jpeg',.8)};

document.addEventListener('click',async e=>{
 if(e.target.matches('.photos img')){$('#viewer img').src=e.target.src;return $('#viewer').showModal()}
 if(e.target.closest('#viewer'))return $('#viewer').close();
 const t=e.target.closest('#add,[data-a]');
 if(!t){const c=e.target.closest('#app .card[data-id]');if(c&&!e.target.closest('a,input,textarea,select'))view(c.dataset.id);return}
 const a=t.id=='add'?'add':t.dataset.a,i=+t.dataset.i,s=S.stops.find(x=>x.id==(t.dataset.id||open));
 if(a=='add'){const n={id:uid(),date:day,title:'',place:'',time:'',dur:'',notes:'',items:[],links:[],photos:[]};S.stops.push(n);open=n.id;save();return sheet()}
 if(a=='edit'){open=s.id;return sheet()}
 if(a=='close')return $('#sheet').close();
 if(a=='settings')return settings();
 if(a=='day')day=t.dataset.d;
 if(a=='shift'){const d=date(day);d.setDate(d.getDate()+ +t.dataset.n);day=iso(d)}
 if(a=='carry')S.stops.forEach(x=>{if(x.date<today()&&!x.done){x.date=today();x.time=''}});
 if(a=='skip')asked=true;
 if(a=='tab')tab=t.dataset.t;
 if(a=='filt')filt=t.dataset.f;
 if(a=='done')s.done=!s.done;
 if(a=='rmode')s.mode=t.dataset.m;
 if(a=='tick')s.items[i].d=!s.items[i].d;
 if(a=='up'){const u=sorted().filter(x=>!x.time),n=u.indexOf(s);if(n>0){const x=S.stops.indexOf(u[n-1]),y=S.stops.indexOf(s);[S.stops[x],S.stops[y]]=[s,u[n-1]]}}
 if(a=='iup'&&i)[s.items[i-1],s.items[i]]=[s.items[i],s.items[i-1]];
 if(a=='idel')s.items.splice(i,1);
 if(a=='ldel')s.links.splice(i,1);
 if(a=='pdel')s.photos.splice(i,1);
 if(a=='link'){let u=$('#url').value.trim();if(!u)return;if(!/^https?:\/\//i.test(u))u='https://'+u;s.links.push({u,l:$('#label').value.trim()})}
 if(a=='unplace'){s.lat=s.lon=null;s.place=s.addr=''}
 if(a=='del'){if(!confirm('Delete this stop?'))return;S.stops=S.stops.filter(x=>x!=s);save();return $('#sheet').close()}
 if(a=='qclear'){const q=$('#q');q.value='';search('');q.focus();return}
 if(a=='here'){const out=$('#found');out.innerHTML=msg('Locating…');
  try{const pos=await new Promise((ok,no)=>navigator.geolocation.getCurrentPosition(ok,no,{enableHighAccuracy:true,timeout:10000})),lat=pos.coords.latitude,lon=pos.coords.longitude;
   let i={title:'Current Location',sub:''};
   try{const f=(await(await fetch(`https://photon.komoot.io/reverse?lon=${lon}&lat=${lat}&lang=en`)).json()).features[0];if(f)i=info(f)}catch{}
   s.lat=lat;s.lon=lon;s.place=i.title;s.addr=i.sub}
  catch{out.innerHTML=msg('Location unavailable. Allow location access for this site in your browser settings.');return}}
 if(a=='pick'){s.lat=+t.dataset.lat;s.lon=+t.dataset.lon;s.place=t.dataset.name;s.addr=t.dataset.sub;s.title||=t.dataset.name}
 if(a=='export'){const l=document.createElement('a');l.href=URL.createObjectURL(new Blob([JSON.stringify(S)],{type:'application/json'}));l.download=`errands-${today()}.json`;return l.click()}
 save();
 if($('#sheet').open&&open)sheet();
 else if($('#sheet').open&&viewing){if(a=='tick')$('#vchk').innerHTML=items(s);else viewSheet();render()}
 else render()});

document.addEventListener('input',e=>{const t=e.target,s=S.stops.find(x=>x.id==open);
 if(t.id=='q')return search(t.value);
 if(t.id=='endt'&&s){let d=s.time&&t.value?mins(t.value)-mins(s.time):NaN;if(d<0)d+=1440;s.dur=isNaN(d)?'':String(d);return save()}
 if(t.id=='daynote')S.notes[day]=t.value;
 else if(s&&t.dataset.f){s[t.dataset.f]=t.value||(t.dataset.f=='date'?s.date:'');if(t.dataset.f=='time'&&$('#endt'))$('#endt').value=endTime(s)}
 else if(s&&t.dataset.item)s.items[t.dataset.item].t=t.value;
 else return;save()});
document.addEventListener('focusin',e=>{if(e.target.id=='q'&&!e.target.value)search('')});
document.addEventListener('keydown',e=>{if(e.target.id=='q'&&e.key=='Enter'){e.preventDefault();$('#found [data-a=pick]')?.click()}});
document.addEventListener('keydown',e=>{if(e.target.id=='new'&&e.key=='Enter'&&e.target.value.trim()){S.stops.find(x=>x.id==open).items.push({t:e.target.value.trim()});save();sheet();$('#new').focus()}});
document.addEventListener('change',async e=>{const t=e.target;
 if(t.id=='photo'){const s=S.stops.find(x=>x.id==open);for(const f of t.files)try{s.photos.push(await shrink(f))}catch{alert('Could not read '+f.name)}save();sheet()}
 if(t.dataset.set){S.set[t.dataset.set]=t.value;save();render()}
 if(t.id=='restore'&&t.files[0])try{const d=JSON.parse(await t.files[0].text());if(!d.stops.every(x=>x.items&&x.links&&x.photos)||!d.set||!d.notes)throw 0;if(confirm('Replace everything on this device with this backup?')){S=d;save();$('#sheet').close()}}catch{alert('That file is not an Errands backup.')}});
$('#sheet').addEventListener('close',()=>{viewing=null;if(vmap){vmap.remove();vmap=null}const s=S.stops.find(x=>x.id==open);if(s&&!s.title){if(s.place||s.items.length||s.notes||s.links.length||s.photos.length)s.title='Untitled stop';else S.stops=S.stops.filter(x=>x!=s);save()}open=null;render()});
matchMedia('(prefers-color-scheme:dark)').addEventListener('change',()=>render());

idb().then(d=>{db=d;d.transaction('s').objectStore('s').get('state').onsuccess=e=>{S=e.target.result||S;render()}}).catch(()=>$('#app').textContent='Storage is unavailable. Try leaving private browsing.');
navigator.storage?.persist?.();
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js');
