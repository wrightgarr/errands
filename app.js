const $=s=>document.querySelector(s),uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const iso=d=>new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,10);
const today=()=>iso(new Date()),date=s=>new Date(s+'T12:00');
let S={stops:[],notes:{},set:{theme:'auto',app:'apple',mode:'driving'}},day=today(),db,open,maps=[],travel={},asked;
const dark=()=>S.set.theme=='dark'||S.set.theme=='auto'&&matchMedia('(prefers-color-scheme:dark)').matches;

const idb=()=>new Promise((ok,no)=>{const r=indexedDB.open('errands',1);r.onupgradeneeded=()=>r.result.createObjectStore('s');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const save=()=>{const t=db.transaction('s','readwrite');t.objectStore('s').put(S,'state');t.onabort=()=>alert('Could not save. Device storage may be full.')};

const sorted=()=>{const a=S.stops.filter(s=>s.date==day);return[...a.filter(s=>s.time).sort((x,y)=>x.time.localeCompare(y.time)),...a.filter(s=>!s.time)]};
const located=s=>s.lat!=null;
function directions(a,b){const m=S.set.mode,p=s=>+s.lat+','+ +s.lon;
 return S.set.app=='apple'?`https://maps.apple.com/?${a?'saddr='+p(a)+'&':''}daddr=${p(b)}&dirflg=${{driving:'d',walking:'w',transit:'r'}[m]}`
 :`https://www.google.com/maps/dir/?api=1${a?'&origin='+p(a):''}&destination=${p(b)}&travelmode=${m}`}

const items=s=>s.items.map((c,i)=>`<div class="row"><button class="tick" data-a="tick" data-id="${esc(s.id)}" data-i="${i}" aria-label="Toggle">${c.d?'●':'○'}</button><span class="grow ${c.d?'struck':''}">${esc(c.t)}</span></div>`).join('');
function card(s){return `<article class="card ${s.done?'done':''}"><div class="row"><div class="grow"><h2>${s.time?esc(s.time)+' ':''}${esc(s.title)}</h2><small>${esc(s.place)}</small></div>
<button data-a="done" data-id="${esc(s.id)}">${s.done?'Reopen':'Done'}</button><button data-a="edit" data-id="${esc(s.id)}">Edit</button></div>
${s.done?'':`${located(s)?`<div class="map" data-id="${esc(s.id)}"></div>`:''}${items(s)}
<small>${[s.links.length&&'🔗 '+s.links.length,s.photos.length&&'🖼 '+s.photos.length,s.notes&&'📝 Note'].filter(Boolean).join('&emsp;')}</small>`}
${!s.time?`<div><button data-a="up" data-id="${esc(s.id)}">Move up</button></div>`:''}</article>`}

function render(){
 maps.forEach(m=>m.remove());maps=[];watcher.disconnect();
 document.documentElement.dataset.theme=S.set.theme;
 const list=sorted(),d=date(day),mon=new Date(d);mon.setDate(d.getDate()-(d.getDay()+6)%7);
 const week=[...Array(7)].map((_,i)=>{const x=new Date(mon);x.setDate(mon.getDate()+i);const k=iso(x);return `<button data-a="day" data-d="${k}" class="${k==day?'on':''}">${'MTWTFSS'[i]}<br>${x.getDate()}</button>`}).join('');
 const old=S.stops.filter(s=>s.date<today()&&!s.done);
 let h=`<div class="row"><h1 class="grow">${d.toLocaleDateString(undefined,{weekday:'long',day:'numeric',month:'long'})}</h1><button data-a="settings" aria-label="Settings">⚙︎</button></div>
 <div class="row"><button data-a="shift" data-n="-7" aria-label="Previous week">‹</button><div class="row week grow">${week}</div><button data-a="shift" data-n="7" aria-label="Next week">›</button></div>
 <p class="sub">${list.filter(s=>s.done).length} of ${list.length} done</p>`;
 if(day==today()&&old.length&&!asked)h+=`<div class="card">${old.length} unfinished from earlier days.<div><button data-a="carry">Move to today</button><button data-a="skip">Not now</button></div></div>`;
 list.forEach((s,i)=>{const p=list[i-1];
  if(!s.time&&(!p||p.time))h+='<h2>Anytime</h2>';
  if(p&&p.time&&s.time&&located(p)&&located(s))h+=`<div class="travel"><span data-leg="${i}">Directions</span><a href="${directions(p,s)}" target="_blank" rel="noopener">Open route</a></div>`;
  h+=card(s)});
 if(!list.length)h+='<p class="card">No stops yet. Tap + to add your first errand.</p>';
 h+=`<h2>Day notes</h2><textarea id="daynote" rows="3">${esc(S.notes[day])}</textarea>`;
 $('#app').innerHTML=h;
 document.querySelectorAll('.map').forEach(e=>watcher.observe(e));
 legs(list);
}

// Maps are created only while on screen: browsers limit how many can exist at once.
const watcher=new IntersectionObserver(es=>es.forEach(({target:e,isIntersecting:v})=>{
 if(v&&!e.map){const s=S.stops.find(x=>x.id==e.dataset.id);
  e.map=new maplibregl.Map({container:e,style:'https://tiles.openfreemap.org/styles/'+(dark()?'dark':'liberty'),center:[s.lon,s.lat],zoom:14,interactive:false,attributionControl:{compact:true}});
  new maplibregl.Marker({color:'#ff3b30'}).setLngLat([s.lon,s.lat]).addTo(e.map);maps.push(e.map);
  e.onclick=ev=>{if(!ev.target.closest('.maplibregl-ctrl'))window.open(directions(null,s),'_blank','noopener')}}
 else if(!v&&e.map){maps=maps.filter(m=>m!=e.map);e.map.remove();e.map=null}}),{rootMargin:'200px'});

let queue=Promise.resolve(),run=0;
function legs(list){const r=++run;list.forEach((b,i)=>{const a=list[i-1];if(!a||!a.time||!b.time||!located(a)||!located(b))return;
 queue=queue.then(async()=>{if(r!=run)return;const el=$(`[data-leg="${i}"]`),m=S.set.mode;if(m=='transit'){el.textContent='Transit';return}
  const k=[m,a.lat,a.lon,b.lat,b.lon].join();
  if(!travel[k]){try{const j=await(await fetch(`https://routing.openstreetmap.de/routed-${m=='walking'?'foot':'car'}/route/v1/driving/${+a.lon},${+a.lat};${+b.lon},${+b.lat}?overview=false`)).json();travel[k]=Math.ceil(j.routes[0].duration/60)}catch{el.textContent='Time unavailable';return}
   await new Promise(f=>setTimeout(f,1100))}
  const min=t=>+t.slice(0,2)*60+ +t.slice(3),late=travel[k]>min(b.time)-min(a.time)-(+a.dur||0);
  el.textContent=`${m=='walking'?'🚶':'🚗'} ${travel[k]} min${late?' (not enough time)':''}`;el.className=late?'warn':''})})}

function sheet(){const s=S.stops.find(x=>x.id==open),f=(k,l,t='text')=>`<label><small>${l}</small><input type="${t}" data-f="${k}" value="${esc(s[k])}"></label>`;
 $('#sheet').innerHTML=`<div class="row"><span class="grow"></span><button data-a="close">Close</button></div>
 ${f('title','Title')}<div class="row"><div class="grow">${f('time','Start time','time')}</div><div class="grow">${f('dur','Minutes there','number')}</div></div>${f('date','Date','date')}
 <h2>Place</h2><div class="row"><input id="q" class="grow" placeholder="Search name or address" value="${esc(s.place)}"><button data-a="find">Search</button></div><div id="found"></div>
 ${located(s)?'<button data-a="unplace">Remove place</button>':''}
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
 ${o('theme',[['auto','Appearance: system'],['light','Light'],['dark','Dark']])}${o('app',[['apple','Directions in Apple Maps'],['google','Directions in Google Maps']])}${o('mode',[['driving','Driving'],['walking','Walking'],['transit','Transit']])}
 <button data-a="export">Export backup</button><h2>Restore a backup</h2><input type="file" id="restore" accept=".json">`;$('#sheet').showModal()}

const shrink=async file=>{const b=await createImageBitmap(file),k=Math.min(1,1200/Math.max(b.width,b.height)),c=document.createElement('canvas');c.width=b.width*k;c.height=b.height*k;c.getContext('2d').drawImage(b,0,0,c.width,c.height);return c.toDataURL('image/jpeg',.8)};

document.addEventListener('click',async e=>{
 if(e.target.matches('.photos img')){$('#viewer img').src=e.target.src;return $('#viewer').showModal()}
 if(e.target.closest('#viewer'))return $('#viewer').close();
 const t=e.target.closest('#add,[data-a]');if(!t)return;
 const a=t.id=='add'?'add':t.dataset.a,i=+t.dataset.i,s=S.stops.find(x=>x.id==(t.dataset.id||open));
 if(a=='add'){const n={id:uid(),date:day,title:'',place:'',time:'',dur:'',notes:'',items:[],links:[],photos:[]};S.stops.push(n);open=n.id;save();return sheet()}
 if(a=='edit'){open=s.id;return sheet()}
 if(a=='close')return $('#sheet').close();
 if(a=='settings')return settings();
 if(a=='day')day=t.dataset.d;
 if(a=='shift'){const d=date(day);d.setDate(d.getDate()+ +t.dataset.n);day=iso(d)}
 if(a=='carry')S.stops.forEach(x=>{if(x.date<today()&&!x.done){x.date=today();x.time=''}});
 if(a=='skip')asked=true;
 if(a=='done')s.done=!s.done;
 if(a=='tick')s.items[i].d=!s.items[i].d;
 if(a=='up'){const u=sorted().filter(x=>!x.time),n=u.indexOf(s);if(n>0){const x=S.stops.indexOf(u[n-1]),y=S.stops.indexOf(s);[S.stops[x],S.stops[y]]=[s,u[n-1]]}}
 if(a=='iup'&&i)[s.items[i-1],s.items[i]]=[s.items[i],s.items[i-1]];
 if(a=='idel')s.items.splice(i,1);
 if(a=='ldel')s.links.splice(i,1);
 if(a=='pdel')s.photos.splice(i,1);
 if(a=='link'){let u=$('#url').value.trim();if(!u)return;if(!/^https?:\/\//i.test(u))u='https://'+u;s.links.push({u,l:$('#label').value.trim()})}
 if(a=='unplace'){s.lat=s.lon=null;s.place=''}
 if(a=='del'){if(!confirm('Delete this stop?'))return;S.stops=S.stops.filter(x=>x!=s);save();return $('#sheet').close()}
 if(a=='find'){const q=$('#q').value.trim(),out=$('#found');if(!q)return;out.textContent='Searching…';
  try{const r=await(await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=5&q='+encodeURIComponent(q))).json();
   out.innerHTML=r.map(p=>`<button data-a="pick" data-lat="${+p.lat}" data-lon="${+p.lon}" data-name="${esc(p.display_name)}">${esc(p.display_name)}</button>`).join('')||'No match. Try adding the suburb or city.'}catch{out.textContent='Search failed. Check your connection.'}return}
 if(a=='pick'){s.lat=+t.dataset.lat;s.lon=+t.dataset.lon;s.place=t.dataset.name.split(',').slice(0,2).join(',');s.title||=t.dataset.name.split(',')[0]}
 if(a=='export'){const l=document.createElement('a');l.href=URL.createObjectURL(new Blob([JSON.stringify(S)],{type:'application/json'}));l.download=`errands-${today()}.json`;return l.click()}
 save();if($('#sheet').open&&open)sheet();else render()});

document.addEventListener('input',e=>{const t=e.target,s=S.stops.find(x=>x.id==open);
 if(t.id=='daynote')S.notes[day]=t.value;
 else if(s&&t.dataset.f)s[t.dataset.f]=t.value||(t.dataset.f=='date'?s.date:'');
 else if(s&&t.dataset.item)s.items[t.dataset.item].t=t.value;
 else return;save()});
document.addEventListener('keydown',e=>{if(e.target.id=='new'&&e.key=='Enter'&&e.target.value.trim()){S.stops.find(x=>x.id==open).items.push({t:e.target.value.trim()});save();sheet();$('#new').focus()}});
document.addEventListener('change',async e=>{const t=e.target;
 if(t.id=='photo'){const s=S.stops.find(x=>x.id==open);for(const f of t.files)try{s.photos.push(await shrink(f))}catch{alert('Could not read '+f.name)}save();sheet()}
 if(t.dataset.set){S.set[t.dataset.set]=t.value;save();render()}
 if(t.id=='restore'&&t.files[0])try{const d=JSON.parse(await t.files[0].text());if(!d.stops.every(x=>x.items&&x.links&&x.photos)||!d.set||!d.notes)throw 0;if(confirm('Replace everything on this device with this backup?')){S=d;save();$('#sheet').close()}}catch{alert('That file is not an Errands backup.')}});
$('#sheet').addEventListener('close',()=>{const s=S.stops.find(x=>x.id==open);if(s&&!s.title){if(s.place||s.items.length||s.notes||s.links.length||s.photos.length)s.title='Untitled stop';else S.stops=S.stops.filter(x=>x!=s);save()}open=null;render()});
matchMedia('(prefers-color-scheme:dark)').addEventListener('change',()=>render());

idb().then(d=>{db=d;d.transaction('s').objectStore('s').get('state').onsuccess=e=>{S=e.target.result||S;render()}}).catch(()=>$('#app').textContent='Storage is unavailable. Try leaving private browsing.');
navigator.storage?.persist?.();
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js');
