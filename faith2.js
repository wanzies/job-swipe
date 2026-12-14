/* FAITH 2: daily reminders (pins), video notes + "Add from YouTube" queue, feelings journal, Doa tab, and offline-first
   sync to a separate Google Sheet web app. Loaded after the main script (uses its globals: $, esc, safeUrl, LS, PT, PN, sgParts, fmt12, ptAt, ymd, RM).
   NEW localStorage keys only (never touches older keys):
     dash-faith-v1        {videos,pins,feelings,queue} rows by id, each {u:updatedMs, del:0|1}. In backups (USER_KEYS).
                          Video rows may also carry (added later, all optional): mynotes (his own notes text), mu (ms, own-notes clock),
                          watched (YYYY-MM-DD). src:"history" rows are the daily "Recently watched" list; others stay in "Video notes".
     dash-faith-sync-v1   {url, k?, last, err}. Sheet web app link (+ key only if no Telegram key on this device). NOT in backups.
     dash-doa-v1          {day, c:{id:count}, tr, en}. Doa tap counters (reset daily) + display prefs. In backups.
   Nothing personal is ever in this file. */
"use strict";
const FAITH2=(()=>{
const FK="dash-faith-v1",SK="dash-faith-sync-v1",DK="dash-doa-v1",TGK2="dash-tasks-tg-v1",TABLES=["videos","pins","feelings","queue"];
const uid=p=>(p||"x")+Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const now=()=>Date.now();
function loadF(){let o=null;try{o=JSON.parse(localStorage.getItem(FK)||"null")}catch(e){}o=o&&typeof o==="object"?o:{};TABLES.forEach(t=>{if(!o[t]||typeof o[t]!=="object"||Array.isArray(o[t]))o[t]={}});return o}
let F=loadF();
function saveF(){try{localStorage.setItem(FK,JSON.stringify(F))}catch(e){toast2("Storage full: couldn't save")}}
function loadS(){let o=null;try{o=JSON.parse(localStorage.getItem(SK)||"null")}catch(e){}return Object.assign({url:"",k:"",last:0,err:""},o&&typeof o==="object"?o:{})}
let S=loadS();const saveS=()=>{try{localStorage.setItem(SK,JSON.stringify(S))}catch(e){}};
function loadD(){let o=null;try{o=JSON.parse(localStorage.getItem(DK)||"null")}catch(e){}o=Object.assign({day:"",c:{},tr:true,en:true},o&&typeof o==="object"?o:{});const d=sgDay2();if(o.day!==d){o.day=d;o.c={}}return o}
function sgDay2(){const p=sgParts();return p.y+"-"+String(p.m).padStart(2,"0")+"-"+String(p.d).padStart(2,"0")}
let D2=loadD();const saveD=()=>{try{localStorage.setItem(DK,JSON.stringify(D2))}catch(e){}};
const live=t=>Object.values(F[t]).filter(r=>r&&!r.del);
function put(t,row){row.u=Math.max(now(),(F[t][row.id]&&F[t][row.id].u||0)+1);F[t][row.id]=row;saveF();queueSync()}
function del(t,id){const r=F[t][id];if(!r)return;put(t,{id,del:1,u:0})}
let tt;function toast2(m){let el=$("f2Toast");if(!el){el=document.createElement("div");el.id="f2Toast";el.setAttribute("role","status");el.setAttribute("aria-live","polite");document.body.appendChild(el)}el.textContent=m;el.classList.add("on");clearTimeout(tt);tt=setTimeout(()=>el.classList.remove("on"),2600)}
const fmtDay=ms=>{const p=sgParts(ms);return p.d+" "+["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][p.m-1]+" "+p.y};
const fmtWhen=ms=>{const p=sgParts(ms),t=sgParts();const same=p.y===t.y&&p.m===t.m&&p.d===t.d;return (same?"Today":fmtDay(ms))+", "+fmt12(p.h,p.min)};
const ytId=u=>{const m=String(u||"").match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|live\/|shorts\/|embed\/)|youtu\.be\/)([\w-]{11})/i);return m?m[1]:""};
const ICON={pin:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4h6l-1 5 3 3v2h-4v6l-1 1-1-1v-6H7v-2l3-3z"/></svg>',
 x:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
 edit:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4"/></svg>',
 play:'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="5" width="19" height="14" rx="4"/><path d="M10 9.2v5.6l4.8-2.8z" fill="currentColor" stroke="none"/></svg>',
 sync:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11a8 8 0 0 0-14.3-4.9L4 8M4 4v4h4M4 13a8 8 0 0 0 14.3 4.9L20 16M20 20v-4h-4"/></svg>'};

/* ---------------- pins ---------------- */
const isPinned=id=>{const r=F.pins[id];return !!(r&&!r.del)};
function togglePin(id,info){if(isPinned(id)){del("pins",id);toast2("Removed from daily reminders")}else{put("pins",Object.assign({id,at:now()},info));toast2("Pinned to daily reminders")}renderAll()}
const pinBtn=(id,label)=>'<button type="button" class="f2-pin'+(isPinned(id)?" on":"")+'" data-pin="'+esc(id)+'" aria-pressed="'+isPinned(id)+'" aria-label="'+(isPinned(id)?"Unpin":"Pin")+" "+esc(label||"")+' as a daily reminder" title="'+(isPinned(id)?"Pinned":"Pin as daily reminder")+'">'+ICON.pin+"</button>";
function pinInfo(id){const [kind,a,b]=id.split(":");
 if(kind==="note"){const v=F.videos[a],n=v&&(v.notes||[]).find(x=>x.id===b);return n?{kind,text:n.t,src:v.title||"Video note"}:null}
 if(kind==="vdoa"){const v=F.videos[a],d=v&&(v.doas||[]).find(x=>x.id===b);return d?{kind,ar:d.ar||"",tr:d.tr||"",text:d.en||"",src:v.title||"Video"}:null}
 if(kind==="book"){const d=(window.DOA_DATA&&DOA_DATA.items||[]).find(x=>x.id===a);return d?{kind,ar:d.ar,text:d.en,tr:d.tr,src:d.title,lbl:d.lbl}:null}
 if(kind==="intent"){const I=window.DOA_DATA&&DOA_DATA.intention;return I?{kind,text:I.lines.join(" "),src:I.title}:null}
 return null}

/* ---------------- Faith: reminders ---------------- */
function renderRem(){const el=$("f2Rem");if(!el)return;const P=live("pins").sort((a,b)=>(a.at||0)-(b.at||0));
 const p=sgParts(),hi=["Late night","Good morning","Good afternoon","Good evening","Good night"][p.h<5?0:p.h<12?1:p.h<15?2:p.h<19?3:4];
 let h='<div class="f2-hello"><div><div class="f2-greet">'+hi+', Syazwan</div><div class="f2-date num">'+esc(fmtDay(Date.now()))+'<span id="f2Hijri"></span></div></div><div class="f2-dot" aria-hidden="true"></div></div>';
 h+='<div class="lbl"><span>Daily reminders</span><span class="xs mu">'+(P.length?P.length+" pinned":"")+'</span></div>';
 if(!P.length)h+='<p class="f2-empty">Pin a note from a video, or a doa, and it will show here every day.</p>';
 else h+='<ul class="f2-rems">'+P.map(r=>{const cur=pinInfo(r.id)||r;const ar=cur.ar||r.ar||"";
  return '<li class="f2-rem'+(ar?" has-ar":"")+'">'+(ar?'<div class="f2-ar" lang="ar" dir="rtl">'+esc(ar.split("\n")[0])+"</div>":"")+'<div class="f2-rt">'+esc(cur.text||r.text||"")+'</div><div class="f2-rs"><span>'+esc(cur.src||r.src||"")+(cur.lbl?" · "+esc(cur.lbl):"")+'</span>'+pinBtn(r.id,"reminder")+"</div></li>"}).join("")+"</ul>";
 el.innerHTML=h;const hj=$("hijri");if(hj&&hj.textContent)$("f2Hijri").textContent=" · "+hj.textContent}

/* ---------------- Faith: prayer times (calm list) ---------------- */
function renderPray(){const el=$("f2Pray");if(!el)return;if(typeof PT==="undefined"||!PT.today){el.innerHTML='<div class="lbl"><span>Prayer times</span><span class="xs mu">Singapore · MUIS</span></div><p class="f2-empty" id="f2PrayMsg">Loading prayer times…</p>';return}
 const n=Date.now(),T=PN.map(([k])=>ptAt(ymd,PT.today[k]));let ni=T.findIndex(t=>t>n);
 const next=ni===-1?(PT.tom?ptAt(sgDay(Date.now()+864e5),PT.tom.Fajr):T[0]+864e5):T[ni],nm=ni===-1?"Subuh":PN[ni][1];
 const s=Math.max(0,Math.floor((next-n)/1000)),hh=Math.floor(s/3600),mm=Math.floor(s/60)%60;
 el.innerHTML='<div class="lbl"><span>Prayer times</span><span class="xs mu">Singapore · MUIS</span></div><div class="f2-next"><div><div class="xs mu">Next</div><div class="f2-nn">'+esc(nm)+'</div></div><div class="f2-cd num">'+(hh?hh+"h "+String(mm).padStart(2,"0")+"m":mm+"m")+'</div></div><div class="f2-pts">'+PN.map(([k,nmy],i)=>'<div class="f2-pt'+(i===ni?" nx":"")+(T[i]<=n?" past":"")+'"><span>'+esc(nmy)+'</span><b class="num">'+esc(PT.today[k])+"</b></div>").join("")+"</div>"}

/* ---------------- Faith: video notes ---------------- */
const ui={edit:"",open:new Set(),feelN:15,mood:"",rOpen:{},recN:5};
function statusOf(v){const q=F.queue[v.id];if(v.status==="pending"||v.status==="failed")return v.status;if(!v.status&&q&&!q.del)return q.status;return v.status||"done"}
function noteRow(v,n){const pid="note:"+v.id+":"+n.id;return '<li class="f2-note"><span>'+esc(n.t)+"</span>"+pinBtn(pid,"note")+"</li>"}
function doaRow(v,d){const pid="vdoa:"+v.id+":"+d.id;return '<li class="f2-vdoa">'+(d.ar?'<div class="f2-ar" lang="ar" dir="rtl">'+esc(d.ar)+"</div>":"")+(d.tr?'<div class="f2-tr">'+esc(d.tr)+"</div>":"")+(d.en?'<div class="f2-en">'+esc(d.en)+"</div>":"")+'<div class="f2-rs"><span>Doa learnt</span>'+pinBtn(pid,"doa")+"</div></li>"}
function editor(v){const d=v||{id:"",title:"",url:"",date:sgDay2(),notes:[],doas:[]};
 const drow=(x,i)=>'<fieldset class="f2-dfs" data-di="'+i+'"><legend>Doa '+(i+1)+'</legend><textarea class="f2-in f2-arin" lang="ar" dir="rtl" rows="2" placeholder="Arabic" data-f="ar">'+esc(x.ar||"")+'</textarea><input class="f2-in" placeholder="Transliteration (optional)" data-f="tr" value="'+esc(x.tr||"")+'"><textarea class="f2-in" rows="2" placeholder="Meaning in English" data-f="en">'+esc(x.en||"")+'</textarea><input type="hidden" data-f="id" value="'+esc(x.id||"")+'"><button type="button" class="f2-lnk" data-act="drm">Remove this doa</button></fieldset>';
 return '<form class="f2-ed" data-id="'+esc(d.id)+'" autocomplete="off"><label>Title<input class="f2-in" name="title" required value="'+esc(d.title)+'" placeholder="e.g. Tafsir of Surah al-Kahf"></label><div class="f2-2"><label>YouTube link<input class="f2-in" name="url" inputmode="url" value="'+esc(d.url)+'" placeholder="https://youtu.be/…"></label><label>Date<input class="f2-in" type="date" name="date" value="'+esc(d.date||"")+'"></label></div><label>Key notes <small>one per line</small><textarea class="f2-in" name="notes" rows="5" placeholder="What stayed with you?">'+esc((d.notes||[]).map(n=>n.t).join("\n"))+'</textarea></label><div class="f2-dl">'+(d.doas||[]).map(drow).join("")+'</div><button type="button" class="f2-lnk" data-act="dadd">+ Add a doa</button><div class="f2-acts"><button type="submit" class="btn pri">Save</button><button type="button" class="btn ghost" data-act="cancel">Cancel</button>'+(d.id?'<button type="button" class="btn ghost f2-danger" data-act="vdel">Delete</button>':"")+"</div></form>"}
function renderNotes(){const el=$("f2Notes");if(!el)return;const V=live("videos").filter(v=>v.src!=="history").sort((a,b)=>String(b.date||"").localeCompare(String(a.date||""))||(b.at||b.u||0)-(a.at||a.u||0));
 let h='<div class="lbl"><span>Video notes</span><button type="button" class="btn sm ghost" data-act="new">+ Add notes</button></div>';
 h+='<form class="f2-yt" id="f2YtF" autocomplete="off"><span class="f2-yti" aria-hidden="true">'+ICON.play+'</span><input class="f2-in" id="f2YtU" inputmode="url" placeholder="Paste a YouTube link to extract notes" aria-label="YouTube link"><button type="submit" class="btn pri sm">Extract</button></form>';
 h+='<p class="f2-hint">Notes and any doas taught are pulled out for you and appear here, usually within a day. You can edit them after.</p>';
 if(ui.edit==="new")h+=editor(null);
 if(!V.length&&ui.edit!=="new")h+='<p class="f2-empty">No video notes yet. Paste a link above, or add your own notes.</p>';
 h+=V.map(v=>{if(ui.edit===v.id)return '<div class="f2-vid">'+editor(v)+"</div>";const st=statusOf(v),id=ytId(v.url);
  const chip=st==="pending"?'<span class="f2-chip pend">Extracting…</span>':st==="failed"?'<span class="f2-chip fail">Couldn’t extract</span>':"";
  const open=ui.open.has(v.id)||V.length===1;
  return '<details class="f2-vid"'+(open?" open":"")+' data-vid="'+esc(v.id)+'"><summary><div class="f2-vh">'+(id?'<img class="f2-th" alt="" loading="lazy" src="https://i.ytimg.com/vi/'+esc(id)+'/mqdefault.jpg">':'<span class="f2-th f2-thx" aria-hidden="true">'+ICON.play+"</span>")+'<div class="f2-vm"><div class="f2-vt">'+esc(v.title||(st==="pending"?"New video":"Untitled"))+'</div><div class="xs mu">'+esc([v.channel,v.date?fmtDay(Date.parse(v.date+"T12:00:00+08:00")):""].filter(Boolean).join(" · "))+"</div>"+chip+"</div></div></summary>"+
   '<div class="f2-vb">'+(st==="pending"?'<p class="f2-hint">Queued for extraction. The notes will fill in here automatically.</p>':"")+(st==="failed"?'<p class="f2-hint">'+esc(v.err||(F.queue[v.id]&&F.queue[v.id].err)||"The video’s captions couldn’t be read.")+' <button type="button" class="f2-lnk" data-act="retry" data-id="'+esc(v.id)+'">Try again</button></p>':"")+
   ((v.notes||[]).length?'<div class="f2-sub">Key notes</div><ul class="f2-notes">'+v.notes.map(n=>noteRow(v,n)).join("")+"</ul>":"")+
   ((v.doas||[]).length?'<div class="f2-sub">Doas learnt</div><ul class="f2-vdoas">'+v.doas.map(d=>doaRow(v,d)).join("")+"</ul>":"")+
   '<div class="f2-acts">'+(v.url?'<a class="btn sm ghost" href="'+safeUrl(v.url)+'" target="_blank" rel="noopener">Watch ↗</a>':"")+'<button type="button" class="btn sm ghost" data-act="edit" data-id="'+esc(v.id)+'">'+ICON.edit+" Edit</button></div></div></details>"}).join("");
 el.innerHTML=h}
function onNotesClick(e){const b=e.target.closest("[data-act],[data-pin]");if(!b)return;
 if(b.dataset.pin!==undefined){e.preventDefault();const id=b.dataset.pin,info=pinInfo(id)||{};togglePin(id,info);return}
 const a=b.dataset.act,form=b.closest("form");
 if(a==="new"){ui.edit="new";renderNotes();const t=$("f2Notes").querySelector('[name=title]');if(t)t.focus()}
 else if(a==="edit"){ui.edit=b.dataset.id;renderNotes()}
 else if(a==="cancel"){ui.edit="";renderNotes()}
 else if(a==="dadd"){const dl=form.querySelector(".f2-dl"),i=dl.children.length,w=document.createElement("div");w.innerHTML=editor({notes:[],doas:[{}]}).match(/<fieldset[\s\S]*?<\/fieldset>/)[0].replace('data-di="0"','data-di="'+i+'"').replace("Doa 1","Doa "+(i+1));dl.appendChild(w.firstChild);dl.lastChild.querySelector("textarea").focus()}
 else if(a==="drm"){b.closest("fieldset").remove()}
 else if(a==="vdel"){const id=form.dataset.id;if(!confirm("Delete these notes? Pinned reminders from it will be removed too."))return;del("videos",id);if(F.queue[id]&&!F.queue[id].del)del("queue",id);live("pins").filter(p=>p.id.split(":")[1]===id).forEach(p=>del("pins",p.id));ui.edit="";renderAll();toast2("Deleted")}
 else if(a==="retry"){const id=b.dataset.id,v=F.videos[id];const q=F.queue[id]||{id,url:v&&v.url,at:now()};put("queue",Object.assign({},q,{status:"pending",err:"",del:0}));if(v)put("videos",Object.assign({},v,{status:"pending",err:""}));renderNotes();toast2("Queued again")}}
function onNotesSubmit(e){e.preventDefault();const f=e.target;
 if(f.id==="f2YtF"){const u=$("f2YtU").value.trim(),vid=ytId(u);if(!vid){toast2("That doesn't look like a YouTube link");return}
  const dup=live("videos").find(v=>ytId(v.url)===vid);if(dup){ui.open.add(dup.id);renderNotes();toast2("That video is already in your notes");return}
  const id=uid("v"),url="https://www.youtube.com/watch?v="+vid,t=now();put("queue",{id,url,status:"pending",err:"",at:t});put("videos",{id,url,title:"",channel:"",date:sgDay2(),notes:[],doas:[],src:"youtube",status:"pending",at:t});
  ui.open.add(id);renderNotes();toast2("Queued: notes will appear once extracted");return}
 if(!f.classList.contains("f2-ed"))return;const id=f.dataset.id||uid("v"),old=F.videos[id]||{},title=f.title.value.trim();if(!title){f.title.focus();return}
 const oldN=old.notes||[],used=new Set(),notes=f.notes.value.split("\n").map(s=>s.replace(/^\s*[-•*]\s*/,"").trim()).filter(Boolean).map(t=>{const m=oldN.find(n=>n.t===t&&!used.has(n.id));const nid=m?m.id:uid("n");used.add(nid);return{id:nid,t}});
 const doas=[...f.querySelectorAll(".f2-dfs")].map(fs=>{const g=k=>fs.querySelector('[data-f="'+k+'"]').value.trim();return{id:g("id")||uid("d"),ar:g("ar"),tr:g("tr"),en:g("en")}}).filter(d=>d.ar||d.en||d.tr);
 const url=f.url.value.trim();put("videos",Object.assign({},old,{id,title,url,date:f.date.value||sgDay2(),notes,doas,src:old.src||"manual",status:old.status==="pending"&&!notes.length?"pending":"done",err:"",at:old.at||now()}));
 if(F.queue[id]&&!F.queue[id].del&&F.queue[id].status==="pending"&&notes.length)put("queue",Object.assign({},F.queue[id],{status:"done"}));
 /* refresh pinned text snapshots */
 live("pins").filter(p=>p.id.split(":")[1]===id).forEach(p=>{const i=pinInfo(p.id);if(i)F.pins[p.id]=Object.assign({},p,i,{u:now()});else F.pins[p.id]={id:p.id,del:1,u:now()}});saveF();
 ui.edit="";ui.open.add(id);renderAll();toast2("Saved")}


/* ---------------- Faith: recently watched (daily history routine, src:"history") ---------------- */
const pendMy={id:"",val:"",t:0};
function saveMy(id,val){const v=F.videos[id];if(!v||v.del||(v.mynotes||"")===val)return;put("videos",Object.assign({},v,{mynotes:val,mu:now()}));
 const el=document.querySelector('[data-mysv="'+(window.CSS&&CSS.escape?CSS.escape(id):id)+'"]');if(el){el.textContent="Saved";clearTimeout(el._t);el._t=setTimeout(()=>{el.textContent=""},1800)}}
function flushMy(){if(pendMy.t){clearTimeout(pendMy.t);pendMy.t=0;saveMy(pendMy.id,pendMy.val)}}
const recentList=()=>live("videos").filter(v=>v.src==="history").sort((a,b)=>String(b.watched||"").localeCompare(String(a.watched||""))||(b.at||b.u||0)-(a.at||a.u||0));
const watchedMs=v=>v.watched&&/^\d{4}-\d\d-\d\d/.test(v.watched)?Date.parse(v.watched.slice(0,10)+"T12:00:00+08:00"):(v.at||0);
function recentCard(v,first){const vid=ytId(v.url)||(/^yt_[\w-]{11}$/.test(v.id)?v.id.slice(3):""),link=v.url&&/^https?:\/\//i.test(v.url)?v.url:(vid?"https://www.youtube.com/watch?v="+vid:""),
  nn=(v.notes||[]).length,nd=(v.doas||[]).length,has=nn||nd,wm=watchedMs(v),meta=[v.channel,wm?"Watched "+fmtDay(wm):""].filter(Boolean).join(" · "),
  open=ui.rOpen[v.id]!==undefined?ui.rOpen[v.id]:first,ttl=v.title||"Untitled video";
 const th=vid?'<img class="f2-th" alt="" loading="lazy" src="https://i.ytimg.com/vi/'+esc(vid)+'/mqdefault.jpg">':'<span class="f2-th f2-thx" aria-hidden="true">'+ICON.play+"</span>";
 return '<article class="f2-vid f2-rc" data-rid="'+esc(v.id)+'"><div class="f2-vh">'+(link?'<a class="f2-thl" href="'+esc(link)+'" target="_blank" rel="noopener" tabindex="-1" aria-hidden="true">'+th+"</a>":th)+'<div class="f2-vm"><div class="f2-vt">'+(link?'<a class="f2-vtl" href="'+esc(link)+'" target="_blank" rel="noopener">'+esc(ttl)+"</a>":esc(ttl))+'</div><div class="xs mu">'+esc(meta)+"</div></div></div>"+
  (has?'<details class="f2-rn" data-rn="'+esc(v.id)+'"'+(open?" open":"")+"><summary>Notes from the video<span>"+[nn?nn+" note"+(nn>1?"s":""):"",nd?nd+" doa"+(nd>1?"s":""):""].filter(Boolean).join(" · ")+"</span></summary>"+
   (nn?'<ul class="f2-notes">'+v.notes.map(n=>noteRow(v,n)).join("")+"</ul>":"")+(nd?'<div class="f2-sub">Doas learnt</div><ul class="f2-vdoas">'+v.doas.map(d=>doaRow(v,d)).join("")+"</ul>":"")+"</details>"
   :'<p class="f2-hint f2-nocap">No captions — add your own notes</p>')+
  '<div class="f2-mylbl"><label for="f2my_'+esc(v.id)+'">My notes</label><span class="f2-sv" data-mysv="'+esc(v.id)+'" role="status" aria-live="polite"></span></div><textarea class="f2-in f2-my" id="f2my_'+esc(v.id)+'" data-my="'+esc(v.id)+'" rows="3" placeholder="What stayed with you? Your notes save automatically.">'+esc(v.mynotes||"")+"</textarea></article>"}
function renderRecent(){const el=$("f2Recent");if(!el)return;
 const a=document.activeElement,keep=a&&a.dataset&&a.dataset.my&&el.contains(a)?{id:a.dataset.my,s:a.selectionStart,e:a.selectionEnd}:null;flushMy();
 const L=recentList();let h='<div class="lbl"><span>Recently watched</span><span class="xs mu">'+(L.length?"Newest first":"Updated each morning")+"</span></div>";
 if(!L.length)h+='<p class="f2-empty">New videos appear here each morning. Islamic videos you’ve watched show up with notes, and a space for your own.</p>';
 else h+=L.slice(0,ui.recN).map((v,i)=>recentCard(v,i===0)).join("")+(L.length>ui.recN?'<button type="button" class="btn sm ghost f2-more" data-act="rmore">Show '+Math.min(10,L.length-ui.recN)+" older</button>":"");
 el.innerHTML=h;
 if(keep){const t=el.querySelector('[data-my="'+(window.CSS&&CSS.escape?CSS.escape(keep.id):keep.id)+'"]');if(t){t.focus();try{t.setSelectionRange(keep.s,keep.e)}catch(x){}}}}
function onRecentClick(e){const b=e.target.closest("[data-pin],[data-act]");if(!b)return;
 if(b.dataset.pin!==undefined){e.preventDefault();togglePin(b.dataset.pin,pinInfo(b.dataset.pin)||{});return}
 if(b.dataset.act==="rmore"){ui.recN+=10;renderRecent()}}
function onRecentInput(e){const t=e.target;if(!t.dataset||t.dataset.my===undefined)return;
 if(pendMy.t&&pendMy.id!==t.dataset.my)flushMy();pendMy.id=t.dataset.my;pendMy.val=t.value;clearTimeout(pendMy.t);
 const sv=document.querySelector('[data-mysv="'+(window.CSS&&CSS.escape?CSS.escape(t.dataset.my):t.dataset.my)+'"]');if(sv)sv.textContent="Saving…";
 pendMy.t=setTimeout(()=>{pendMy.t=0;saveMy(pendMy.id,pendMy.val)},700)}

/* ---------------- Faith: feelings journal ---------------- */
const MOODS=[["grateful","Grateful"],["calm","Calm"],["happy","Happy"],["hopeful","Hopeful"],["tired","Tired"],["anxious","Anxious"],["sad","Sad"],["frustrated","Frustrated"]];
const moodName=k=>(MOODS.find(m=>m[0]===k)||[k,k])[1];
function renderFeel(){const el=$("f2Feel");if(!el)return;const L=live("feelings").sort((a,b)=>(b.at||0)-(a.at||0));
 let h='<div class="lbl"><span>How I feel</span><span class="xs mu">'+(L.length?L.length+" entr"+(L.length===1?"y":"ies"):"Private journal")+'</span></div><form id="f2FeelF" autocomplete="off"><div class="f2-moods" role="radiogroup" aria-label="Mood">'+MOODS.map(([k,n])=>'<button type="button" role="radio" class="f2-mood m-'+k+'" data-mood="'+k+'" aria-checked="'+(ui.mood===k)+'">'+n+"</button>").join("")+'</div><textarea class="f2-in" id="f2FeelT" rows="3" placeholder="What’s on your heart right now?"></textarea><div class="f2-acts"><button type="submit" class="btn pri">Save entry</button></div></form>';
 if(L.length){let last="";h+='<div class="f2-hist">'+L.slice(0,ui.feelN).map(r=>{const d=fmtDay(r.at||0),hd=d!==last?'<div class="f2-day">'+esc(d===fmtDay(Date.now())?"Today":d)+"</div>":"";last=d;const p=sgParts(r.at||0);
  return hd+'<div class="f2-fe"><span class="f2-md m-'+esc(r.mood||"")+'">'+esc(r.mood?moodName(r.mood):"Note")+'</span><div class="f2-ft">'+esc(r.text||"")+'</div><div class="f2-fm"><span class="num">'+fmt12(p.h,p.min)+'</span><button type="button" class="f2-x" data-fdel="'+esc(r.id)+'" aria-label="Delete entry">'+ICON.x+"</button></div></div>"}).join("")+"</div>"+(L.length>ui.feelN?'<button type="button" class="btn sm ghost f2-more" data-act="fmore">Show older entries</button>':"")}
 else h+='<p class="f2-empty">Your entries will be listed here, newest first.</p>';
 el.innerHTML=h}
function onFeelClick(e){const m=e.target.closest("[data-mood]");if(m){ui.mood=ui.mood===m.dataset.mood?"":m.dataset.mood;$("f2Feel").querySelectorAll("[data-mood]").forEach(x=>x.setAttribute("aria-checked",String(x.dataset.mood===ui.mood)));return}
 const d=e.target.closest("[data-fdel]");if(d){if(!confirm("Delete this entry?"))return;del("feelings",d.dataset.fdel);renderFeel();return}
 if(e.target.closest('[data-act="fmore"]')){ui.feelN+=20;renderFeel()}}
function onFeelSubmit(e){e.preventDefault();const t=$("f2FeelT").value.trim();if(!t&&!ui.mood){toast2("Pick a mood or write a few words");return}const at=now();put("feelings",{id:uid("f"),at,mood:ui.mood,text:t});ui.mood="";renderFeel();toast2("Saved")}

/* ---------------- Settings / sync ---------------- */
function tgKey(){try{const o=JSON.parse(localStorage.getItem(TGK2)||"null");return o&&o.k?String(o.k):""}catch(e){return""}}
const key=()=>tgKey()||S.k||"";
const sy={busy:false,again:false,t:0};
function renderSet(){const el=$("f2SetBody");if(!el)return;const has=!!S.url,k=key(),viaTg=!!tgKey();
 const st=!has?"Not connected · everything is saved on this device":sy.busy?"Syncing…":S.err?S.err:S.last?"Synced "+fmtWhen(S.last):"Connected · waiting for first sync";
 el.innerHTML='<p class="f2-hint">Notes, pins, journal entries and YouTube requests are saved on this device straight away. Connect your Faith sheet to sync them across devices.</p><div class="f2-syst'+(S.err?" bad":has&&S.last?" ok":"")+'" role="status">'+ICON.sync+"<span>"+esc(st)+'</span></div><form id="f2SyF" autocomplete="off"><label>Sheet web app link<input class="f2-in" id="f2SyU" inputmode="url" placeholder="https://script.google.com/macros/s/…/exec" value="'+esc(S.url)+'"></label>'+(viaTg?'<p class="f2-hint">Uses the sync key already saved for Telegram reminders on this device.</p>':'<label>Sync key<input class="f2-in" id="f2SyK" type="password" autocomplete="off" placeholder="'+(S.k?"Saved on this device":"Paste your dashboard sync key")+'"></label>')+'<div class="f2-acts"><button type="submit" class="btn pri sm">Save</button>'+(has?'<button type="button" class="btn sm ghost" data-act="synow">Sync now</button><button type="button" class="btn sm ghost" data-act="syoff">Disconnect</button>':"")+"</div></form>"+(has&&!k?'<p class="f2-hint bad">Add your sync key to start syncing.</p>':"")}
function onSetSubmit(e){e.preventDefault();const u=$("f2SyU").value.trim();if(u&&!/^https:\/\/script\.google(usercontent)?\.com\/macros\/s\/[\w-]+\/exec$/.test(u)){toast2("Paste the web app link that ends in /exec");return}
 S.url=u;const ki=$("f2SyK");if(ki&&ki.value.trim()){S.k=ki.value.trim();ki.value=""}S.err="";saveS();renderSet();if(S.url)sync();else toast2("Saved")}
function onSetClick(e){const b=e.target.closest("[data-act]");if(!b)return;if(b.dataset.act==="synow")sync({manual:true});else if(b.dataset.act==="syoff"){if(!confirm("Stop syncing this device? Your notes stay on this device."))return;S={url:"",k:"",last:0,err:""};saveS();renderSet()}}
function queueSync(){if(!S.url||!key())return;clearTimeout(sy.t);sy.t=setTimeout(()=>sync(),1500)}
function mergeIn(rows){let ch=0;TABLES.forEach(t=>{(rows&&Array.isArray(rows[t])?rows[t]:[]).forEach(r=>{if(!r||!r.id)return;r.u=+r.u||0;const l=F[t][r.id];
  if(t==="videos"&&l&&(+l.mu||0)>(+r.mu||0)){r.mynotes=l.mynotes||"";r.mu=l.mu;r.u=Math.max(r.u,+l.u||0)}/* his own notes merge on their own clock */
  if(!l||r.u>(+l.u||0)){F[t][r.id]=r;ch++}
  else if(t==="videos"&&(+r.mu||0)>(+l.mu||0)){l.mynotes=r.mynotes||"";l.mu=r.mu;ch++}})});if(ch)saveF();return ch}
async function sync(o){o=o||{};if(!S.url||!key())return;if(sy.busy){sy.again=true;return}sy.busy=true;renderSet();
 const ac=typeof AbortController!=="undefined"?new AbortController():null,to=setTimeout(()=>{if(ac)ac.abort()},25000);
 try{const rows={};TABLES.forEach(t=>rows[t]=Object.values(F[t]).filter(r=>r&&(+r.u||0)>(S.sent||0)-60e3||o.full));
  const r=await fetch(S.url,{method:"POST",headers:{"Content-Type":"text/plain;charset=utf-8"},body:JSON.stringify({a:"sync",k:key(),rows,full:true}),redirect:"follow",signal:ac?ac.signal:undefined});
  const j=await r.json();if(!j||!j.ok){S.err=j&&j.err==="auth"?"Sync key not accepted":j&&j.err==="setup"?"Sheet script needs its setup step":"Sync failed, will retry";}
  else{const ch=mergeIn(j.rows);S.last=Date.now();S.sent=S.last;S.err="";if(ch)renderAll();if(o.manual)toast2(ch?ch+" update"+(ch>1?"s":"")+" from your sheet":"Up to date")}
 }catch(x){S.err=navigator.onLine===false?"Offline · will sync when back online":"Couldn’t reach the sheet, will retry"}
 finally{clearTimeout(to);sy.busy=false;saveS();renderSet();if(sy.again){sy.again=false;queueSync()}}}

/* ---------------- Doa tab ---------------- */
function renderDoa(){const el=$("doaRoot");if(!el)return;const DD=window.DOA_DATA;if(!DD){el.innerHTML='<p class="f2-empty">Couldn’t load the doa booklet.</p>';return}
 const its=DD.items,done=its.filter(x=>(D2.c[x.id]||0)>=x.n).length,flags=its.filter(x=>x.flag);
 let h='<div class="doa-wrap"><header class="doa-hero"><div class="doa-k">Prayers for the anxious heart</div><h2>'+esc(DD.source.title.split(":")[1]||DD.source.title).trim()+'</h2><div class="doa-by">'+esc(DD.source.author)+'</div><div class="doa-prog"><div class="doa-bar"><i style="width:'+Math.round(done/its.length*100)+'%"></i></div><span class="num">'+done+" of "+its.length+' done today</span></div><div class="doa-tools"><label class="doa-tg"><input type="checkbox" id="doaTr"'+(D2.tr?" checked":"")+'> Transliteration</label><label class="doa-tg"><input type="checkbox" id="doaEn"'+(D2.en?" checked":"")+'> Translation</label><button type="button" class="f2-lnk" data-act="dreset">Reset today’s counts</button></div></header>';
 const I=DD.intention;h+='<article class="doa-card doa-int"><div class="doa-h"><span class="doa-n">✦</span><h3>'+esc(I.title)+"</h3>"+pinBtn("intent","daily intention")+'</div><div class="doa-intl">'+I.lines.map(l=>"<p>"+esc(l)+"</p>").join("")+'</div><div class="doa-ref">'+esc(I.by)+"</div></article>";
 h+=its.map((x,i)=>{const c=D2.c[x.id]||0,ok=c>=x.n,pid="book:"+x.id;const ar=x.ar.split("\n").map(l=>/^\(/.test(l)?'<span class="doa-alt">'+esc(l)+"</span>":esc(l)).join("<br>");
  return '<article class="doa-card'+(ok?" ok":"")+'" id="doa-'+esc(x.id)+'"><div class="doa-h"><span class="doa-n num">'+(i+1)+"</span><h3>"+esc(x.title)+"</h3>"+pinBtn(pid,x.title)+'</div><div class="doa-ar" lang="ar" dir="rtl">'+ar+"</div>"+(D2.tr?'<div class="doa-tr">'+esc(x.tr).replace(/\n/g,"<br>")+"</div>":"")+(D2.en?'<div class="doa-en">'+esc(x.en).replace(/\n/g,"<br>")+"</div>":"")+
   '<div class="doa-foot"><span class="doa-ref">'+esc(x.ref||"")+"</span>"+(x.flag?'<details class="doa-flag"><summary>Check wording</summary><p>'+esc(x.flag)+"</p></details>":"")+'</div><div class="doa-cnt"><span class="doa-times">'+esc(x.lbl)+'</span><button type="button" class="doa-tap'+(ok?" ok":"")+'" data-tap="'+esc(x.id)+'" aria-label="Count one recitation of '+esc(x.title)+", "+c+" of "+x.n+'"><span class="num">'+c+"</span><small>/ "+x.n+"</small></button>"+(c?'<button type="button" class="f2-x" data-untap="'+esc(x.id)+'" aria-label="Undo one">↺</button>':"")+"</div></article>"}).join("");
 h+='<footer class="doa-note"><b>Please check the Arabic against your printed booklet.</b> It was typed from the standard wording of each Quran passage and hadith, because the PDF’s Arabic text couldn’t be copied cleanly. The translations and transliterations were written for this dashboard.'+(flags.length?" Items to double-check: "+flags.map(x=>esc(x.title)).join("; ")+".":"")+"</footer></div>";
 el.innerHTML=h}
function onDoaClick(e){const p=e.target.closest("[data-pin]");if(p){togglePin(p.dataset.pin,pinInfo(p.dataset.pin)||{});return}
 const t=e.target.closest("[data-tap]");if(t){const it=DOA_DATA.items.find(x=>x.id===t.dataset.tap);D2=loadD();D2.c[it.id]=(D2.c[it.id]||0)+1;saveD();const c=D2.c[it.id];
  if(c===it.n){try{navigator.vibrate&&navigator.vibrate([18,40,18])}catch(x){}renderDoa()}else{try{navigator.vibrate&&navigator.vibrate(8)}catch(x){}t.querySelector(".num").textContent=c;t.classList.toggle("ok",c>=it.n);if(c===1)renderDoa()}return}
 const u=e.target.closest("[data-untap]");if(u){D2=loadD();D2.c[u.dataset.untap]=Math.max(0,(D2.c[u.dataset.untap]||0)-1);saveD();renderDoa();return}
 if(e.target.closest('[data-act="dreset"]')){if(!confirm("Reset today’s counts?"))return;D2=loadD();D2.c={};saveD();renderDoa()}}
function onDoaChange(e){if(e.target.id==="doaTr"){D2.tr=e.target.checked;saveD();renderDoa()}if(e.target.id==="doaEn"){D2.en=e.target.checked;saveD();renderDoa()}}

/* ---------------- wiring ---------------- */
function renderAll(){renderRem();renderRecent();renderNotes();renderFeel();renderSet();if($("doaRoot")&&$("doaRoot").childElementCount)renderDoa()}
function init(){const rc=$("f2Recent"),n=$("f2Notes"),fe=$("f2Feel"),st=$("f2Set"),dr=$("doaRoot"),rm=$("f2Rem");
 if(n){n.addEventListener("click",onNotesClick);n.addEventListener("submit",onNotesSubmit);n.addEventListener("toggle",e=>{const d=e.target.closest&&e.target.closest("details[data-vid]");if(d){if(d.open)ui.open.add(d.dataset.vid);else ui.open.delete(d.dataset.vid)}},true)}
 if(rc){rc.addEventListener("click",onRecentClick);rc.addEventListener("input",onRecentInput);rc.addEventListener("focusout",e=>{if(e.target.dataset&&e.target.dataset.my!==undefined)flushMy()});
  rc.addEventListener("toggle",e=>{const d=e.target;if(d&&d.dataset&&d.dataset.rn)ui.rOpen[d.dataset.rn]=d.open},true)}
 if(rm)rm.addEventListener("click",e=>{const p=e.target.closest("[data-pin]");if(p)togglePin(p.dataset.pin,{})});
 if(fe){fe.addEventListener("click",onFeelClick);fe.addEventListener("submit",onFeelSubmit)}
 if(st){st.addEventListener("submit",onSetSubmit);st.addEventListener("click",onSetClick);const dc=$("dataCard");const slot=$("f2DataSlot");if(dc&&slot){slot.appendChild(dc);dc.classList.add("f2-datacard")}}
 if(dr){dr.addEventListener("click",onDoaClick);dr.addEventListener("change",onDoaChange)}
 renderRem();renderPray();renderRecent();renderNotes();renderFeel();renderSet();renderDoa();
 setInterval(()=>{if(!document.hidden)renderPray()},30e3);let tries=0;const w=setInterval(()=>{tries++;if((typeof PT!=="undefined"&&PT.today)||tries>40){clearInterval(w);renderPray()}const hj=$("hijri"),f=$("f2Hijri");if(hj&&f&&hj.textContent&&!f.textContent)f.textContent=" · "+hj.textContent},500);
 addEventListener("storage",e=>{if(e.key===FK){F=loadF();renderAll()}if(e.key===SK){S=loadS();renderSet()}if(e.key===DK){D2=loadD();renderDoa()}});
 addEventListener("online",()=>queueSync());addEventListener("pagehide",flushMy);document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="hidden")flushMy();if(document.visibilityState==="visible"){D2=loadD();renderRem();renderPray();if(S.url)sync()}});
 setInterval(()=>{if(!document.hidden&&S.url)sync()},120e3);if(S.url)sync()}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
return{sync,renderAll,active(id){if(id==="faith"){renderRem();renderPray()}if(id==="doa"){D2=loadD();renderDoa()}}};
})();
