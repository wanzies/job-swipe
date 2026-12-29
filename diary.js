/* Binder Diary + Ideas (diary.js)
   New localStorage keys ONLY:
     dash-diary-v1       Daily diary entries + AI reflections (in backups / USER_KEYS)
     dash-ideas-v1       Idea pages + AI roadmaps + first-action ticks (in backups / USER_KEYS)
     dash-diary-sync-v1  Encrypted cross-device sync state (device metadata; not in backups)
   Never touches or renames any existing keys. */
const DIARY=(()=>{
"use strict";
const DK="dash-diary-v1",IK="dash-ideas-v1",SK="dash-diary-sync-v1",TGK="dash-tasks-tg-v1";
const SEP="\n\u2014 from other device \u2014\n";
const CHUNK=1350,SINGLE_MAX=1400;
const TE=new TextEncoder(),TD=new TextDecoder();
const NOW=()=>Date.now();
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const escH=s=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));

function sgToday(){return typeof sgDay==="function"?sgDay():new Date(Date.now()+8*3600e3).toISOString().slice(0,10)}
function addDays(ymd,delta){const [y,m,d]=ymd.split("-").map(Number);const dt=new Date(Date.UTC(y,m-1,d+delta));return dt.toISOString().slice(0,10)}
function diffDays(a,b){const pa=a.split("-").map(Number),pb=b.split("-").map(Number);return Math.round((Date.UTC(pa[0],pa[1]-1,pa[2])-Date.UTC(pb[0],pb[1]-1,pb[2]))/864e5)}
function fmtDateLong(ymd){
  const [y,m,d]=ymd.split("-").map(Number);
  const dt=new Date(Date.UTC(y,m-1,d));
  const WD=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"],MO=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  return WD[dt.getUTCDay()]+", "+d+" "+MO[m-1]+" "+y;
}
function fmtRel(ymd){
  const diff=diffDays(sgToday(),ymd);
  if(diff===0)return "Today";
  if(diff===1)return "Yesterday";
  if(diff>1)return diff+" days ago";
  return "";
}

/* ---------- local storage ---------- */
function loadD(){
  try{const o=JSON.parse(localStorage.getItem(DK)||"null");if(o&&typeof o==="object"&&o.days&&typeof o.days==="object")return{v:1,days:o.days}}catch(e){}
  return{v:1,days:{}};
}
function saveD(){try{localStorage.setItem(DK,JSON.stringify(D))}catch(e){}}
function loadI(){
  try{const o=JSON.parse(localStorage.getItem(IK)||"null");if(o&&typeof o==="object"&&Array.isArray(o.items))return{v:1,items:o.items}}catch(e){}
  return{v:1,items:[]};
}
function saveI(){try{localStorage.setItem(IK,JSON.stringify(I))}catch(e){}}
function loadS(){
  try{const o=JSON.parse(localStorage.getItem(SK)||"null");if(o&&typeof o==="object"&&o.items&&typeof o.items==="object")return{v:1,init:!!o.init,items:o.items}}catch(e){}
  return{v:1,init:false,items:{}};
}
function saveS(){try{localStorage.setItem(SK,JSON.stringify(S))}catch(e){}}

function syncKey(){try{const o=JSON.parse(localStorage.getItem(TGK)||"null");return o&&o.k?String(o.k):""}catch(e){return""}}
function gasUrl(){return (typeof BAK!=="undefined"&&BAK.url)||""}
async function gasPost(body){
  const u=gasUrl();if(!u)throw new Error("Sync endpoint unavailable");
  const r=await fetch(u,{method:"POST",headers:{"Content-Type":"text/plain;charset=utf-8"},body:JSON.stringify(body),redirect:"follow"});
  const j=await r.json().catch(()=>null);
  if(!j)throw new Error("No response from server");
  return j;
}

let D=loadD(),I=loadI(),S=loadS();
let ui={
  btab:location.hash==="#ideas"?"ideas":"diary",
  day:sgToday(),
  ideaIdx:0,
  drawer:false,
  turn:"",
  aiBusy:false,
  aiErr:"",
  saveMsg:"",
  undo:null,
  undoT:null
};
let root=null,isActive=false,saveT=null,syncT=null,syncBusy=false,syncAgain=false,syncErr="";

/* ---------- entry helpers ---------- */
function dayEntry(ymd){
  const e=D.days[ymd];
  if(e&&typeof e==="object")return{d:ymd,g:String(e.g||""),im:String(e.im||""),doa:String(e.doa||""),o:String(e.o||""),ref:String(e.ref||""),refAt:+e.refAt||0,u:+e.u||0};
  return{d:ymd,g:"",im:"",doa:"",o:"",ref:"",refAt:0,u:0};
}
function dayHasContent(e){return !!(e&&(e.g||e.im||e.doa||e.o||e.ref))}
function ensureIdea(){
  if(!I.items.length){
    const it={id:uid(),t:"",desc:"",map:null,chk:{},c:NOW(),u:0};
    I.items.unshift(it);
    ui.ideaIdx=0;
  }
  if(ui.ideaIdx<0)ui.ideaIdx=0;
  if(ui.ideaIdx>=I.items.length)ui.ideaIdx=I.items.length-1;
  return I.items[ui.ideaIdx];
}
function ideaHasContent(it){return !!(it&&((it.t&&it.t.trim())||(it.desc&&it.desc.trim())||it.map))}

/* ---------- AES-GCM + HKDF encrypted chunked sync ---------- */
let keyCache={k:"",p:null};
const ridCache={};
function toHex(buf){return [...new Uint8Array(buf)].map(b=>b.toString(16).padStart(2,"0")).join("")}
function toB64(u8){let s="";for(let i=0;i<u8.length;i++)s+=String.fromCharCode(u8[i]);return btoa(s)}
function fromB64(s){const b=atob(s),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u}
async function sha256(s){return toHex(await crypto.subtle.digest("SHA-256",TE.encode(s)))}
function aesKey(){
  const k=syncKey();if(!k||!crypto.subtle)return Promise.resolve(null);
  if(keyCache.k===k&&keyCache.p)return keyCache.p;
  keyCache.k=k;
  keyCache.p=crypto.subtle.importKey("raw",TE.encode(k),"HKDF",false,["deriveKey"])
    .then(b=>crypto.subtle.deriveKey({name:"HKDF",hash:"SHA-256",salt:TE.encode("job-swipe-diary-v1"),info:TE.encode("diary-sync-aes-gcm-v1")},b,{name:"AES-GCM",length:256},false,["encrypt","decrypt"]))
    .catch(()=>{keyCache={k:"",p:null};return null});
  return keyCache.p;
}
async function baseRid(sid){
  if(!ridCache[sid]){
    const pfx=sid.startsWith("d:")?"d1_":"i1_";
    const dom=sid.startsWith("d:")?"drd|":"dri|";
    ridCache[sid]=pfx+(await sha256(dom+sid.slice(2))).slice(0,28);
  }
  return ridCache[sid];
}
function isDiaryRec(id){return typeof id==="string"&&/^(d1|i1)_[0-9a-f]{28}(_\d+)?$/.test(id)}
function splitRid(id){const m=String(id||"").match(/^((?:d1|i1)_[0-9a-f]{28})(?:_(\d+))?$/);return m?{base:m[1],idx:m[2]?+m[2]:0}:null}

async function encPayload(rid,obj){
  const key=await aesKey();if(!key)return null;
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const pt=TE.encode(JSON.stringify(obj));
  const ct=new Uint8Array(await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:TE.encode("diary|"+rid)},key,pt));
  const out=new Uint8Array(12+ct.length);out.set(iv,0);out.set(ct,12);
  return "drx1."+toB64(out);
}
async function decSingle(rid,ctStr){
  const key=await aesKey();if(!key||typeof ctStr!=="string"||!ctStr.startsWith("drx1."))return null;
  try{
    const raw=fromB64(ctStr.slice(5));if(raw.length<29)return null;
    const pt=await crypto.subtle.decrypt({name:"AES-GCM",iv:raw.slice(0,12),additionalData:TE.encode("diary|"+rid)},key,raw.slice(12));
    const o=JSON.parse(TD.decode(pt));
    return o&&typeof o==="object"?o:null;
  }catch(e){return null}
}

/* Encode one encrypted ciphertext string into 1 or N chunk notes */
async function packChunks(ct){
  if(ct.length<=SINGLE_MAX)return[ct];
  const h8=(await sha256(ct)).slice(0,8);
  const parts=[];
  for(let i=0;i<ct.length;i+=CHUNK)parts.push(ct.slice(i,i+CHUNK));
  const M=parts.length;
  return parts.map((p,i)=>i===0?("drc1:"+M+":"+h8+":"+p):("drp1:"+i+":"+h8+":"+p));
}

/* Decode all server records belonging to one baseRid (handles single, chunked, and SEP-merged notes) */
async function decGroup(base,recs){
  // Collect all candidate segments from chunk 0 and extra chunks
  const c0=recs.find(r=>r.idx===0);if(!c0||typeof c0.n!=="string")return null;
  const segs0=c0.n.split(SEP).map(s=>s.trim()).filter(Boolean);
  let best=null;
  const consider=(obj,ct)=>{if(!obj)return;if(!best||(+obj.u||0)>(+best.u||0))best=Object.assign({},obj,{_ct:ct})};

  // Index extra chunks by hash8 -> idx -> payload
  const extra={};
  for(const r of recs){
    if(r.idx===0||typeof r.n!=="string")continue;
    for(const seg of r.n.split(SEP).map(s=>s.trim()).filter(Boolean)){
      const m=seg.match(/^drp1:(\d+):([0-9a-f]{8}):([\s\S]+)$/);
      if(!m)continue;
      const idx=+m[1],h8=m[2],body=m[3];
      if(!extra[h8])extra[h8]={};
      extra[h8][idx]=body;
    }
  }

  for(const seg of segs0){
    if(seg.startsWith("drx1.")){
      const o=await decSingle(base,seg);
      consider(o,seg);
    }else{
      const m=seg.match(/^drc1:(\d+):([0-9a-f]{8}):([\s\S]+)$/);
      if(!m)continue;
      const M=+m[1],h8=m[2];
      let full=m[3],ok=true;
      const map=extra[h8]||{};
      for(let j=1;j<M;j++){if(typeof map[j]!=="string"){ok=false;break}full+=map[j]}
      if(!ok)continue;
      if((await sha256(full)).slice(0,8)!==h8)continue;
      const o=await decSingle(base,full);
      consider(o,full);
    }
  }
  return best;
}

function localMap(){
  const m=new Map();
  for(const ymd of Object.keys(D.days)){
    const e=dayEntry(ymd);
    if(!dayHasContent(e))continue;
    m.set("d:"+ymd,{v:1,k:"d",id:ymd,g:e.g,im:e.im,doa:e.doa,o:e.o,ref:e.ref,refAt:e.refAt,u:e.u||NOW(),x:0});
  }
  for(const it of I.items){
    if(!it||!it.id||!ideaHasContent(it))continue;
    m.set("i:"+it.id,{v:1,k:"i",id:it.id,t:String(it.t||""),desc:String(it.desc||""),map:it.map||null,chk:it.chk&&typeof it.chk==="object"?it.chk:{},c:+it.c||NOW(),u:+it.u||NOW(),x:0});
  }
  return m;
}
function sigOf(o){
  if(!o)return"";
  if(o.x)return"X";
  if(o.k==="d")return JSON.stringify([o.g,o.im,o.doa,o.o,o.ref,o.refAt]);
  return JSON.stringify([o.t,o.desc,o.map,o.chk]);
}

function scanLocal(){
  const cur=localMap(),now=NOW();let ch=false;
  for(const [sid,obj] of cur){
    const sg=sigOf(obj),m=S.items[sid];
    if(!m){S.items[sid]={sg,u:obj.u||now,p:obj.u||now,x:0,sh:"",ch:0};ch=true}
    else if(m.sg!==sg||m.x){m.sg=sg;m.u=Math.max(now,(m.u||0)+1);m.p=m.u;m.x=0;ch=true}
  }
  for(const sid of Object.keys(S.items)){
    const m=S.items[sid];
    if(!cur.has(sid)&&!m.x){m.sg="X";m.x=1;m.u=Math.max(now,(m.u||0)+1);m.p=m.u;ch=true}
  }
  if(ch)saveS();
  return cur;
}

function applyRemote(states){
  let chD=false,chI=false;
  for(const [sid,o] of states){
    if(!o)continue;
    if(o.k==="d"){
      if(o.x){if(D.days[o.id]){delete D.days[o.id];chD=true}}
      else{
        const cur=D.days[o.id];
        const next={d:o.id,g:String(o.g||""),im:String(o.im||""),doa:String(o.doa||""),o:String(o.o||""),ref:String(o.ref||""),refAt:+o.refAt||0,u:+o.u||NOW()};
        if(!cur||sigOf({k:"d",...cur})!==sigOf({k:"d",...next})){D.days[o.id]=next;chD=true}
      }
    }else if(o.k==="i"){
      const idx=I.items.findIndex(x=>x&&x.id===o.id);
      if(o.x){if(idx>=0){I.items.splice(idx,1);chI=true}}
      else{
        const next={id:o.id,t:String(o.t||""),desc:String(o.desc||""),map:o.map||null,chk:o.chk&&typeof o.chk==="object"?o.chk:{},c:+o.c||NOW(),u:+o.u||NOW()};
        if(idx<0){I.items.unshift(next);chI=true}
        else if(sigOf({k:"i",...I.items[idx]})!==sigOf({k:"i",...next})){I.items[idx]=next;chI=true}
      }
    }
  }
  if(chD)saveD();
  if(chI){I.items.sort((a,b)=>(+b.c||0)-(+a.c||0));saveI()}
  return chD||chI;
}

function drsQueue(ms){if(!syncKey())return;clearTimeout(syncT);syncT=setTimeout(()=>drsSync(),ms==null?1500:ms)}
async function drsSync(){
  const k=syncKey();if(!k||!crypto.subtle)return;
  if(navigator.onLine===false)return;
  if(syncBusy){syncAgain=true;return}
  syncBusy=true;
  try{
    const cur=scanLocal();
    const pull=await gasPost({a:"dsync",k,ns:"test",ops:[]});
    if(!pull||!pull.ok){syncErr=pull&&pull.err||"net";updateSyncPill();return}
    const srvTasks=Array.isArray(pull.tasks)?pull.tasks:[];
    // Group server records by baseRid
    const groups=new Map();
    for(const r of srvTasks){
      if(!r||!isDiaryRec(r.id))continue;
      const sp=splitRid(r.id);if(!sp)continue;
      if(!groups.has(sp.base))groups.set(sp.base,[]);
      groups.get(sp.base).push({id:r.id,idx:sp.idx,n:r.n,ua:r.ua});
    }
    const remote=new Map();
    const srvBySid=new Map();
    for(const [base,recs] of groups){
      const o=await decGroup(base,recs);
      if(!o||!o.id||(o.k!=="d"&&o.k!=="i"))continue;
      const sid=o.k+":"+o.id;
      remote.set(sid,o);
      srvBySid.set(sid,{base,recs,o});
    }
    const toApply=new Map(),toPush=[];
    const allSids=new Set([...Object.keys(S.items),...remote.keys()]);
    for(const sid of allSids){
      const m=S.items[sid],ro=remote.get(sid),srv=srvBySid.get(sid);
      const localObj=cur.get(sid)||(m&&m.x?{v:1,k:sid[0],id:sid.slice(2),u:m.u,x:1}:null);
      if(ro&&!m){
        toApply.set(sid,ro);
        S.items[sid]={sg:sigOf(ro),u:+ro.u||NOW(),p:null,x:ro.x?1:0,sh:await sha256(ro._ct||""),ch:srv.recs.length};
      }else if(ro&&m){
        const rHash=await sha256(ro._ct||"");
        if(m.p!=null){
          if((+ro.u||0)>(+m.p||0)){
            toApply.set(sid,ro);
            m.sg=sigOf(ro);m.u=+ro.u||NOW();m.p=null;m.x=ro.x?1:0;m.sh=rHash;m.ch=srv.recs.length;
          }else if(localObj){
            toPush.push({sid,obj:Object.assign({},localObj,{u:m.p}),srv});
          }
        }else if(rHash!==m.sh){
          if((+ro.u||0)>=(+m.u||0)){
            toApply.set(sid,ro);
            m.sg=sigOf(ro);m.u=+ro.u||NOW();m.x=ro.x?1:0;m.sh=rHash;m.ch=srv.recs.length;
          }
        }
      }else if(!ro&&m&&localObj){
        const pu=m.p!=null?m.p:m.u||NOW();
        if(!localObj.x||m.p!=null)toPush.push({sid,obj:Object.assign({},localObj,{u:pu}),srv:null});
      }
    }

    let changed=false;
    if(toApply.size)changed=applyRemote(toApply);

    const ops=[];
    const pushedMeta=[];
    for(const item of toPush){
      const base=await baseRid(item.sid);
      const ct=await encPayload(base,item.obj);
      if(!ct)continue;
      const chunks=await packChunks(ct);
      const hFull=await sha256(ct);
      const existing=item.srv?item.srv.recs:[];
      const byIdx=new Map(existing.map(r=>[r.idx,r]));
      const nowAt=Math.max(NOW(),(+item.obj.u||0)+1);
      for(let j=0;j<chunks.length;j++){
        const rid=j===0?base:(base+"_"+j);
        const ex=byIdx.get(j);
        if(!ex){
          ops.push({opId:uid()+uid(),kind:"add",id:rid,at:nowAt,task:{id:rid,t:"Diary item",u:1,g:"g",n:chunks[j],c:nowAt,dn:0,ua:{n:nowAt}}});
        }else if(ex.n!==chunks[j]){
          const at=Math.max(nowAt,+((ex.ua&&ex.ua.n)||0)+1);
          ops.push({opId:uid()+uid(),kind:"upd",id:rid,at,f:{n:chunks[j]},ts:{n:at},b:{n:ex.n}});
        }
      }
      // Clean up any leftover extra chunks if entry shrank
      for(const ex of existing){
        if(ex.idx>=chunks.length){
          ops.push({opId:uid()+uid(),kind:"del",id:ex.id,at:nowAt});
        }
      }
      pushedMeta.push({sid:item.sid,hFull,u:item.obj.u,ch:chunks.length});
    }

    let fin=pull;
    if(ops.length){
      const res=await gasPost({a:"dsync",k,ns:"test",ops});
      if(res&&res.ok){
        fin=res;
        for(const pm of pushedMeta){
          const m=S.items[pm.sid];
          if(m&&m.p===pm.u){m.p=null;m.sh=pm.hFull;m.ch=pm.ch}
        }
      }else{syncErr=res&&res.err||"net";updateSyncPill();return}
    }

    // Collapse any SEP-merged notes on server once no local edit is pending
    try{
      if(fin&&Array.isArray(fin.tasks)){
        const cops=[];
        const fg=new Map();
        for(const r of fin.tasks){
          if(!r||!isDiaryRec(r.id))continue;
          const sp=splitRid(r.id);if(!sp)continue;
          if(!fg.has(sp.base))fg.set(sp.base,[]);
          fg.get(sp.base).push({id:r.id,idx:sp.idx,n:r.n,ua:r.ua});
        }
        for(const [base,recs] of fg){
          if(!recs.some(r=>typeof r.n==="string"&&r.n.includes(SEP)))continue;
          const o=await decGroup(base,recs);
          if(!o||!o._ct)continue;
          const sid=o.k+":"+o.id;
          const m=S.items[sid];if(m&&m.p!=null)continue;
          const chunks=await packChunks(o._ct);
          const byIdx=new Map(recs.map(r=>[r.idx,r]));
          for(let j=0;j<chunks.length;j++){
            const ex=byIdx.get(j);if(!ex||!ex.n||!ex.n.includes(SEP))continue;
            const at=Math.max(NOW(),+((ex.ua&&ex.ua.n)||0)+1,(+o.u||0)+1);
            cops.push({opId:uid()+uid(),kind:"upd",id:ex.id,at,f:{n:chunks[j]},ts:{n:at},b:{n:ex.n}});
          }
        }
        if(cops.length)await gasPost({a:"dsync",k,ns:"test",ops:cops});
      }
    }catch(e){}

    if(!S.init)S.init=true;
    saveS();syncErr="";
    if(changed&&root&&!isEditingFocus())render();
    else updateSyncPill();
  }catch(e){syncErr="net";updateSyncPill()}
  finally{
    syncBusy=false;
    if(syncAgain){syncAgain=false;drsQueue(800)}
    else if(!syncErr&&Object.values(S.items).some(m=>m.p!=null))drsQueue(2500);
  }
}

function isEditingFocus(){
  const ae=document.activeElement;
  return !!(ae&&root&&root.contains(ae)&&(ae.tagName==="TEXTAREA"||ae.tagName==="INPUT"));
}

/* ---------- AI endpoints (ONLY on explicit button tap) ---------- */
async function doReflect(){
  if(ui.aiBusy)return;
  const k=syncKey();
  if(!k){ui.aiErr="Set up Device sync in Tasks first so your reflection can reach your Google script.";render();return}
  const e=dayEntry(ui.day);
  if(!e.g.trim()&&!e.im.trim()&&!e.doa.trim()&&!e.o.trim()){
    ui.aiErr="Write a few lines in any section first, then tap Reflect.";render();return;
  }
  ui.aiBusy=true;ui.aiErr="";render();
  try{
    const res=await gasPost({a:"reflect",k,date:ui.day,fields:{grateful:e.g,improve:e.im,doa:e.doa,other:e.o}});
    if(!res||!res.ok||!res.reflection){
      ui.aiErr=friendlyAiErr(res&&res.err);
    }else{
      const cur=dayEntry(ui.day);
      cur.ref=String(res.reflection).trim();
      cur.refAt=NOW();
      cur.u=NOW();
      D.days[ui.day]=cur;
      saveD();drsQueue(800);
      ui.saveMsg="Saved";
    }
  }catch(err){ui.aiErr="Couldn't reach your reflection service. Check your connection and try again."}
  finally{ui.aiBusy=false;render()}
}

async function doMapIdea(){
  if(ui.aiBusy)return;
  const k=syncKey();
  if(!k){ui.aiErr="Set up Device sync in Tasks first so Map it can reach your Google script.";render();return}
  const it=ensureIdea();
  if(!it.t.trim()&&!it.desc.trim()){
    ui.aiErr="Give your idea a title or short description first, then tap Map it.";render();return;
  }
  ui.aiBusy=true;ui.aiErr="";render();
  try{
    const res=await gasPost({a:"mapidea",k,title:it.t,desc:it.desc});
    if(!res||!res.ok||!res.roadmap){
      ui.aiErr=friendlyAiErr(res&&res.err);
    }else{
      it.map=res.roadmap;
      if(!it.chk||typeof it.chk!=="object")it.chk={};
      it.u=NOW();
      saveI();drsQueue(800);
      ui.saveMsg="Saved";
    }
  }catch(err){ui.aiErr="Couldn't reach your roadmap service. Check your connection and try again."}
  finally{ui.aiBusy=false;render()}
}

function friendlyAiErr(err){
  const s=String(err||"");
  if(s==="auth")return "Sync key was not accepted. Check Device sync in Tasks.";
  if(s==="ai_not_configured")return "Gemini API key is not configured on your Google script yet.";
  if(/credit|quota|billing|depleted/i.test(s))return "Your Gemini AI Studio credits are depleted. Top up credits in AI Studio to enable reflections and roadmaps.";
  return s?("AI error: "+s):"Couldn't generate a response right now. Please try again.";
}

/* ---------- Winding hand-drawn-style SVG roadmap ---------- */
function renderRoadmapSvg(steps){
  if(!steps||!steps.length)return"";
  const n=steps.length,rowH=56,topY=24,W=320,H=topY*2+(n-1)*rowH;
  const pts=steps.map((_,i)=>({x:i%2===0?62:258,y:topY+i*rowH}));
  let d="M "+pts[0].x+" "+pts[0].y;
  for(let i=1;i<n;i++){
    const a=pts[i-1],b=pts[i],midY=(a.y+b.y)/2;
    d+=" C "+a.x+" "+midY+", "+b.x+" "+midY+", "+b.x+" "+b.y;
  }
  const nodes=pts.map((p,i)=>{
    const s=steps[i],right=i%2===0;
    const tx=right?p.x+24:p.x-24,anchor=right?"start":"end";
    const lbl=s.title.length>26?s.title.slice(0,25)+"…":s.title;
    return `<g>
      <circle cx="${p.x}" cy="${p.y}" r="14" fill="#faf4e8" stroke="#2d241c" stroke-width="2.2"/>
      <text x="${p.x}" y="${p.y+4.5}" text-anchor="middle" font-family="Inter,sans-serif" font-size="12" font-weight="700" fill="#2d241c">${i+1}</text>
      <text x="${tx}" y="${p.y+4}" text-anchor="${anchor}" font-family="Georgia,serif" font-size="12.5" font-weight="700" fill="#3a2c1e">${escH(lbl)}</text>
    </g>`;
  }).join("");
  return `<div class="dr-trail"><svg class="dr-trail-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Visual roadmap path with ${n} steps">
    <path d="${d}" fill="none" stroke="rgba(143,92,30,.32)" stroke-width="6" stroke-linecap="round"/>
    <path d="${d}" fill="none" stroke="#8f5c1e" stroke-width="2.2" stroke-dasharray="6 5" stroke-linecap="round"/>
    ${nodes}
  </svg></div>`;
}

/* ---------- rendering ---------- */
function autoGrow(ta){if(!ta)return;ta.style.height="auto";ta.style.height=Math.max(56,ta.scrollHeight)+"px"}
function updateSyncPill(){
  if(!root)return;
  const el=root.querySelector("#drSyncPill");if(!el)return;
  const has=!!syncKey();
  el.className="dr-sync-pill"+(has&&!syncErr?" ok":"");
  el.textContent=!has?"Local only":syncErr?"Sync paused":"Encrypted sync";
}

function render(){
  if(!root)return;
  const today=sgToday();
  const hasKey=!!syncKey();
  const rings="<div class='dr-spine' aria-hidden='true'>"+Array(6).fill("<div class='dr-ring'></div>").join("")+"</div>";
  const turnCls=ui.turn?(" "+ui.turn):"";
  ui.turn="";

  let pageHtml="";
  if(ui.btab==="diary"){
    const e=dayEntry(ui.day);
    const isToday=ui.day>=today;
    const rel=fmtRel(ui.day);
    const writtenDays=Object.keys(D.days).filter(d=>dayHasContent(D.days[d])).sort().reverse();
    const drawerHtml=ui.drawer?`<div class="dr-drawer" role="region" aria-label="Past diary entries">
      <div class="dr-drawer-hd"><span>Written pages (${writtenDays.length})</span><button type="button" class="dr-pillbtn" style="min-height:32px;padding:0 9px" data-dr="drawer">Close</button></div>
      <div class="dr-dlist">${writtenDays.length?writtenDays.map(d=>{
        const de=dayEntry(d);
        const sn=(de.g||de.o||de.doa||de.im||"").trim().slice(0,36);
        return `<button type="button" class="dr-ditem${d===ui.day?" cur":""}" data-jump-day="${escH(d)}"><span>${escH(fmtDateLong(d))}${sn?" — "+escH(sn):""}</span><span class="m">${de.ref?"✨":""}</span></button>`;
      }).join(""):"<div class='dr-hint'>No entries yet — start writing on today's page.</div>"}</div>
    </div>`:"";

    const noteHtml=e.ref?`<aside class="dr-note" aria-label="AI reflection note">
      <div class="dr-note-hd"><span>Pinned reflection</span><span>${e.refAt?new Date(e.refAt).toLocaleTimeString("en-SG",{hour:"numeric",minute:"2-digit"}):""}</span></div>
      <div class="dr-note-body">${escH(e.ref)}</div>
    </aside>`:"";

    pageHtml=`<article class="dr-page${turnCls}" aria-label="Diary page for ${escH(fmtDateLong(ui.day))}">
      <div class="dr-head">
        <button type="button" class="dr-navbtn" data-dr="prev" aria-label="Previous day">‹</button>
        <div class="dr-datewrap">
          <div class="dr-date" id="drDateLbl">${escH(fmtDateLong(ui.day))}</div>
          <div class="dr-sub">${rel?`<span class="dr-badge">${escH(rel)}</span>`:""}<span>Swipe or use arrows</span></div>
        </div>
        <button type="button" class="dr-navbtn" data-dr="next" aria-label="Next day" ${isToday?"disabled":""}>›</button>
        <div class="dr-head-acts">
          <div style="display:flex;gap:6px">
            ${!isToday?'<button type="button" class="dr-pillbtn pri" data-dr="today">Today</button>':""}
            <button type="button" class="dr-pillbtn" data-dr="drawer" aria-expanded="${ui.drawer?"true":"false"}">Entries (${writtenDays.length})</button>
          </div>
          <span class="dr-save" id="drSaveMsg" role="status" aria-live="polite">${escH(ui.saveMsg)}</span>
        </div>
      </div>
      ${drawerHtml}
      <div class="dr-sec">
        <label class="dr-lbl" for="drG">Things I'm grateful for today:</label>
        <textarea class="dr-ta" id="drG" data-df="g" rows="2" placeholder="Small blessings, family moments, calm parts of the day…">${escH(e.g)}</textarea>
      </div>
      <div class="dr-sec">
        <label class="dr-lbl" for="drIm">Things I can improve on:</label>
        <textarea class="dr-ta" id="drIm" data-df="im" rows="2" placeholder="One gentle step forward for tomorrow…">${escH(e.im)}</textarea>
      </div>
      <div class="dr-sec">
        <label class="dr-lbl" for="drDoa">One doa for today:</label>
        <textarea class="dr-ta" id="drDoa" data-df="doa" rows="2" placeholder="Ya Allah…">${escH(e.doa)}</textarea>
      </div>
      <div class="dr-sec">
        <label class="dr-lbl" for="drO">Everything else:</label>
        <textarea class="dr-ta" id="drO" data-df="o" rows="3" placeholder="Anything on your mind — work, marriage, family, Ramadan…">${escH(e.o)}</textarea>
      </div>
      <div class="dr-foot">
        <button type="button" class="dr-actbtn" data-dr="reflect" ${ui.aiBusy?"disabled":""}>${ui.aiBusy?"Writing a note…":(e.ref?"✨ Reflect again":"✨ Reflect")}</button>
        <span class="dr-hint">Sent to AI only when you tap Reflect.</span>
        ${ui.aiErr?`<div class="dr-err" role="alert">${escH(ui.aiErr)}</div>`:""}
      </div>
      ${noteHtml}
    </article>`;
  }else{
    const it=ensureIdea();
    const total=I.items.length,idx=ui.ideaIdx;
    const drawerHtml=ui.drawer?`<div class="dr-drawer" role="region" aria-label="Ideas list">
      <div class="dr-drawer-hd"><span>All ideas (${total})</span><button type="button" class="dr-pillbtn" style="min-height:32px;padding:0 9px" data-dr="drawer">Close</button></div>
      <div class="dr-dlist">${I.items.map((x,k)=>`<button type="button" class="dr-ditem${k===idx?" cur":""}" data-jump-idea="${k}"><span>${escH(x.t||"Untitled idea")}</span><span class="m">${x.map?"🗺️":""}</span></button>`).join("")}</div>
    </div>`:"";

    let mapHtml="";
    if(it.map&&typeof it.map==="object"){
      const rm=it.map,steps=Array.isArray(rm.steps)?rm.steps:[],ms=Array.isArray(rm.milestones)?rm.milestones:[],fa=Array.isArray(rm.firstActions)?rm.firstActions:[],wo=Array.isArray(rm.watchOut)?rm.watchOut:[];
      const chk=it.chk&&typeof it.chk==="object"?it.chk:{};
      const doneN=fa.filter((_,i)=>!!chk[i]).length;
      mapHtml=`<div class="dr-roadmap" aria-label="Idea visual roadmap">
        ${rm.goal?`<div class="dr-goal"><b>Goal</b>${escH(rm.goal)}</div>`:""}
        ${renderRoadmapSvg(steps)}
        ${steps.length?`<div class="dr-steps">${steps.map((s,i)=>`<div class="dr-step"><div class="dr-step-num">${i+1}</div><div><div class="dr-step-t">${escH(s.title)}</div>${s.detail?`<div class="dr-step-d">${escH(s.detail)}</div>`:""}</div></div>`).join("")}</div>`:""}
        ${ms.length?`<div class="dr-subhd">Milestone stamps</div><div class="dr-stamps">${ms.map(m=>`<div class="dr-stamp"><div class="dr-stamp-w">${escH(m.when||"Milestone")}</div><div class="dr-stamp-t">${escH(m.title)}</div></div>`).join("")}</div>`:""}
        ${fa.length?`<div class="dr-subhd">First actions <span class="dr-prog">${doneN}/${fa.length} done</span></div><div class="dr-checks">${fa.map((a,i)=>{
          const on=!!chk[i];
          return `<label class="dr-chk${on?" done":""}"><input type="checkbox" data-chk="${i}" ${on?"checked":""}><span>${escH(a)}</span></label>`;
        }).join("")}</div>`:""}
        ${wo.length?`<div class="dr-watch"><b>Watch out &amp; halal guardrails</b><ul>${wo.map(w=>`<li>${escH(w)}</li>`).join("")}</ul></div>`:""}
      </div>`;
    }

    pageHtml=`<article class="dr-page ideas-paper${turnCls}" aria-label="Idea page ${idx+1} of ${total}">
      <div class="dr-head">
        <button type="button" class="dr-navbtn" data-dr="prev" aria-label="Previous idea" ${idx<=0?"disabled":""}>‹</button>
        <div class="dr-datewrap">
          <div class="dr-date">Idea ${idx+1} of ${total}</div>
          <div class="dr-sub"><span>Swipe or tap + New</span></div>
        </div>
        <button type="button" class="dr-navbtn" data-dr="next" aria-label="Next idea" ${idx>=total-1?"disabled":""}>›</button>
        <div class="dr-head-acts">
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button type="button" class="dr-pillbtn pri" data-dr="new-idea">+ New</button>
            <button type="button" class="dr-pillbtn" data-dr="drawer" aria-expanded="${ui.drawer?"true":"false"}">List (${total})</button>
            <button type="button" class="dr-pillbtn danger" data-dr="del-idea" aria-label="Delete idea">Delete</button>
          </div>
          <span class="dr-save" id="drSaveMsg" role="status" aria-live="polite">${escH(ui.saveMsg)}</span>
        </div>
      </div>
      ${drawerHtml}
      <input type="text" class="dr-title-in" id="drIdeaT" data-if="t" value="${escH(it.t)}" placeholder="Idea title…" aria-label="Idea title">
      <div class="dr-sec">
        <label class="dr-lbl" for="drIdeaD">The idea:</label>
        <textarea class="dr-ta" id="drIdeaD" data-if="desc" rows="4" placeholder="Write down what you want to build or try, who it helps, and why it matters…">${escH(it.desc)}</textarea>
      </div>
      <div class="dr-foot">
        <button type="button" class="dr-actbtn" data-dr="map" ${ui.aiBusy?"disabled":""}>${ui.aiBusy?"Drawing roadmap…":(it.map?"🗺️ Map again":"🗺️ Map it")}</button>
        <span class="dr-hint">Sent to AI only when you tap Map it.</span>
        ${ui.aiErr?`<div class="dr-err" role="alert">${escH(ui.aiErr)}</div>`:""}
      </div>
      ${mapHtml}
    </article>`;
  }

  const undoHtml=ui.undo?`<div class="dr-undo" role="status" aria-live="polite"><span>Idea deleted</span><button type="button" data-dr="undo">Undo</button></div>`:"";

  root.innerHTML=`<div class="dr-wrap">
    <div class="dr-tabs" role="tablist" aria-label="Binder sections">
      <button type="button" role="tab" class="dr-tab" data-btab="diary" aria-selected="${ui.btab==="diary"?"true":"false"}"><svg viewBox="0 0 24 24"><path d="M5 4h11a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5V4zM9 4v16M12 9h4M12 13h4"/></svg>Diary</button>
      <button type="button" role="tab" class="dr-tab" data-btab="ideas" aria-selected="${ui.btab==="ideas"?"true":"false"}"><svg viewBox="0 0 24 24"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.7.5 1.1 1.2 1.2 2.1h4.6c.1-.9.5-1.6 1.2-2.1A6 6 0 0 0 12 3z"/></svg>Ideas</button>
      <span class="dr-sync-pill${hasKey&&!syncErr?" ok":""}" id="drSyncPill">${!hasKey?"Local only":syncErr?"Sync paused":"Encrypted sync"}</span>
    </div>
    <div class="dr-cover">
      <div class="dr-stage" id="drStage">${rings}<div class="dr-page-shell">${pageHtml}</div></div>
    </div>
    ${undoHtml}
  </div>`;

  root.querySelectorAll(".dr-ta").forEach(autoGrow);
  bindStageSwipe();
}

/* ---------- page navigation ---------- */
function flushSave(){
  if(saveT){clearTimeout(saveT);saveT=null;saveD();saveI();drsQueue(1200)}
}
function goPrev(){
  flushSave();ui.aiErr="";
  if(ui.btab==="diary"){ui.day=addDays(ui.day,-1);ui.turn="turn-prev";render()}
  else if(ui.ideaIdx>0){ui.ideaIdx--;ui.turn="turn-prev";render()}
}
function goNext(){
  flushSave();ui.aiErr="";
  if(ui.btab==="diary"){
    const t=sgToday();if(ui.day>=t)return;
    ui.day=addDays(ui.day,1);if(ui.day>t)ui.day=t;
    ui.turn="turn-next";render();
  }else if(ui.ideaIdx<I.items.length-1){ui.ideaIdx++;ui.turn="turn-next";render()}
}
function goToday(){
  flushSave();ui.aiErr="";
  const t=sgToday();if(ui.day===t)return;
  ui.day=t;ui.turn="turn-next";render();
}
function newIdea(){
  flushSave();ui.aiErr="";ui.drawer=false;
  const it={id:uid(),t:"",desc:"",map:null,chk:{},c:NOW(),u:0};
  I.items.unshift(it);ui.ideaIdx=0;ui.turn="turn-next";
  saveI();render();
  const inp=root&&root.querySelector("#drIdeaT");if(inp)inp.focus();
}
function delIdea(){
  flushSave();ui.aiErr="";
  if(!I.items.length)return;
  const removed=I.items.splice(ui.ideaIdx,1)[0];
  if(ui.ideaIdx>=I.items.length)ui.ideaIdx=Math.max(0,I.items.length-1);
  saveI();drsQueue(800);
  clearTimeout(ui.undoT);
  ui.undo={item:removed,idx:ui.ideaIdx};
  ui.undoT=setTimeout(()=>{ui.undo=null;render()},6500);
  render();
}
function undoDelete(){
  if(!ui.undo)return;
  clearTimeout(ui.undoT);
  const it=Object.assign({},ui.undo.item,{u:NOW()});
  I.items.splice(Math.min(ui.undo.idx,I.items.length),0,it);
  ui.ideaIdx=Math.min(ui.undo.idx,I.items.length-1);
  ui.undo=null;
  saveI();drsQueue(800);render();
}

/* ---------- swipe on binder stage (stops propagation so dashboard #pager doesn't hijack it) ---------- */
function bindStageSwipe(){
  const stg=root&&root.querySelector("#drStage");if(!stg)return;
  let pt=null;
  stg.addEventListener("touchstart",e=>{
    if(e.touches.length!==1){pt=null;return}
    if(e.target.closest&&e.target.closest("input,textarea,button,label"))return;
    const t=e.touches[0];pt={x:t.clientX,y:t.clientY,axis:null};
    e.stopPropagation();
  },{passive:true});
  stg.addEventListener("touchmove",e=>{
    if(!pt||e.touches.length!==1)return;
    const t=e.touches[0],dx=t.clientX-pt.x,dy=t.clientY-pt.y;
    if(!pt.axis){if(Math.hypot(dx,dy)<12)return;pt.axis=Math.abs(dx)>Math.abs(dy)*1.1?"x":"y"}
    if(pt.axis==="x"){e.stopPropagation();if(e.cancelable)e.preventDefault()}
  },{passive:false});
  const end=e=>{
    if(!pt)return;
    const wasX=pt.axis==="x";
    if(wasX){
      e.stopPropagation();
      const t=(e.changedTouches&&e.changedTouches[0]);
      if(t){const dx=t.clientX-pt.x;if(dx>42)goPrev();else if(dx<-42)goNext()}
    }
    pt=null;
  };
  stg.addEventListener("touchend",end,{passive:true});
  stg.addEventListener("touchcancel",()=>{pt=null},{passive:true});
}

/* ---------- delegated event listeners ---------- */
function bindEvents(){
  root.addEventListener("click",e=>{
    const tab=e.target.closest("[data-btab]");
    if(tab){flushSave();ui.btab=tab.dataset.btab;ui.drawer=false;ui.aiErr="";render();return}
    const jd=e.target.closest("[data-jump-day]");
    if(jd){flushSave();ui.day=jd.dataset.jumpDay;ui.drawer=false;ui.turn="turn-prev";render();return}
    const ji=e.target.closest("[data-jump-idea]");
    if(ji){flushSave();ui.ideaIdx=+ji.dataset.jumpIdea||0;ui.drawer=false;ui.turn="turn-next";render();return}
    const act=e.target.closest("[data-dr]");
    if(!act)return;
    const a=act.dataset.dr;
    if(a==="prev")goPrev();
    else if(a==="next")goNext();
    else if(a==="today")goToday();
    else if(a==="drawer"){ui.drawer=!ui.drawer;render()}
    else if(a==="reflect")doReflect();
    else if(a==="map")doMapIdea();
    else if(a==="new-idea")newIdea();
    else if(a==="del-idea")delIdea();
    else if(a==="undo")undoDelete();
  });

  root.addEventListener("input",e=>{
    const df=e.target.dataset&&e.target.dataset.df;
    if(df){
      autoGrow(e.target);
      const cur=dayEntry(ui.day);
      cur[df]=e.target.value;
      cur.u=NOW();
      if(dayHasContent(cur))D.days[ui.day]=cur;
      else delete D.days[ui.day];
      scheduleSave();
      return;
    }
    const ifd=e.target.dataset&&e.target.dataset.if;
    if(ifd){
      if(e.target.tagName==="TEXTAREA")autoGrow(e.target);
      const it=ensureIdea();
      it[ifd]=e.target.value;
      it.u=NOW();
      scheduleSave();
    }
  });

  root.addEventListener("change",e=>{
    if(e.target.dataset&&e.target.dataset.chk!=null){
      const i=+e.target.dataset.chk,it=ensureIdea();
      if(!it.chk||typeof it.chk!=="object")it.chk={};
      it.chk[i]=!!e.target.checked;
      it.u=NOW();
      saveI();drsQueue(800);
      render();
    }
  });

  root.addEventListener("focusout",e=>{
    if(e.target.matches&&e.target.matches("textarea,input"))flushSave();
  });
}

function scheduleSave(){
  ui.saveMsg="Saving…";
  const el=root&&root.querySelector("#drSaveMsg");if(el)el.textContent=ui.saveMsg;
  clearTimeout(saveT);
  saveT=setTimeout(()=>{
    saveT=null;
    saveD();saveI();
    ui.saveMsg="Saved";
    const s=root&&root.querySelector("#drSaveMsg");if(s)s.textContent="Saved";
    const eb=root&&root.querySelector('[data-dr="drawer"]');
    if(eb&&ui.btab==="diary"){eb.textContent="Entries ("+Object.keys(D.days).filter(d=>dayHasContent(D.days[d])).length+")"}
    drsQueue(1400);
  },250);
}

function handleKey(e){
  if(!isActive)return false;
  if(e.target&&e.target.closest&&e.target.closest("input,textarea,select"))return false;
  if(e.key==="ArrowLeft"){goPrev();return true}
  if(e.key==="ArrowRight"){goNext();return true}
  return false;
}

function init(){
  root=document.getElementById("diaryRoot");
  if(!root)return;
  bindEvents();
  render();
  if(syncKey())drsQueue(3400);
  addEventListener("online",()=>{if(syncKey())drsQueue(2400)});
  document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible"&&syncKey())drsQueue(2900)});
  setInterval(()=>{if(!document.hidden&&syncKey())drsSync()},60e3);
  addEventListener("storage",e=>{
    if(e.key===DK){D=loadD();if(!isEditingFocus())render()}
    if(e.key===IK){I=loadI();if(!isEditingFocus())render()}
    if(e.key===SK){S=loadS()}
    if(e.key===TGK){updateSyncPill();if(syncKey())drsQueue(1200)}
  });
}

function active(on){
  isActive=!!on;
  if(isActive){
    if(!root)init();
    else render();
    if(syncKey())drsQueue(800);
  }
}

if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);
else init();

return{active,key:handleKey,sync:drsSync,render};
})();
