/* Stormfront: storm-city screensaver for the dashboard (also usable standalone, see stormfront-screensaver.html).
   API: createStormScreensaver(canvas, opt) -> { start, stop, strike(n), destroy, resize, stats }
   Layers, bottom to top:
     1. canvas (2D)  storm sky, clouds, flooded harbor water, far skyline, harbor bridge, mid-ground fog, knee-height towers
     2. WebGL canvas Harbour Standoff: Hollowcrest kaiju + Harbor Warden mech (strike event 0 only; rendering pauses when no strike is active, renderer is freed on stop)
     3. fg canvas    foreground tower, rain, near lightning, flash
   Every shape, material and motion is procedural: no textures, no external assets. Three.js is the dashboard's self-hosted r170. */
const THREE_URL="./vendor/three-r170.module.min.js";
const TAU=Math.PI*2,D2R=Math.PI/180,cl=(v,a,b)=>v<a?a:v>b?b:v,lerp=(a,b,t)=>a+(b-a)*t,sm=t=>{t=cl(t,0,1);return t*t*(3-2*t)};
export const EVENTS=["Harbour Standoff \u00b7 Outer Harbor","Forked strike \u00b7 Skyline spire","Spider lightning \u00b7 Cloud deck","Searchlight sweep \u00b7 Harbor patrol","Backlit \u00b7 Harbor bridge","Transformer arc \u00b7 Blackout"];
function rng(seed){let s=(seed>>>0)||1;return()=>{s=(s+0x6D2B79F5)>>>0;let t=s;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296}}
/* 3D simplex noise (Gustavson), range about -1..1 */
const SN=(()=>{const g=[1,1,0,-1,1,0,1,-1,0,-1,-1,0,1,0,1,-1,0,1,1,0,-1,-1,0,-1,0,1,1,0,-1,1,0,1,-1,0,-1,-1],p=new Uint8Array(512),r=rng(1337),q=[...Array(256).keys()];
 for(let i=255;i>0;i--){const j=(r()*(i+1))|0;const t=q[i];q[i]=q[j];q[j]=t}for(let i=0;i<512;i++)p[i]=q[i&255];const F3=1/3,G3=1/6;
 const c=(gi,X,Y,Z)=>{let t=.6-X*X-Y*Y-Z*Z;if(t<0)return 0;gi=(gi%12)*3;t*=t;return t*t*(g[gi]*X+g[gi+1]*Y+g[gi+2]*Z)};
 return(x,y,z)=>{const s=(x+y+z)*F3,i=Math.floor(x+s),j=Math.floor(y+s),k=Math.floor(z+s),t=(i+j+k)*G3,x0=x-(i-t),y0=y-(j-t),z0=z-(k-t);let i1,j1,k1,i2,j2,k2;
  if(x0>=y0){if(y0>=z0){i1=1;j1=0;k1=0;i2=1;j2=1;k2=0}else if(x0>=z0){i1=1;j1=0;k1=0;i2=1;j2=0;k2=1}else{i1=0;j1=0;k1=1;i2=1;j2=0;k2=1}}
  else{if(y0<z0){i1=0;j1=0;k1=1;i2=0;j2=1;k2=1}else if(x0<z0){i1=0;j1=1;k1=0;i2=0;j2=1;k2=1}else{i1=0;j1=1;k1=0;i2=1;j2=1;k2=0}}
  const ii=i&255,jj=j&255,kk=k&255;
  return 32*(c(p[ii+p[jj+p[kk]]],x0,y0,z0)+c(p[ii+i1+p[jj+j1+p[kk+k1]]],x0-i1+G3,y0-j1+G3,z0-k1+G3)+c(p[ii+i2+p[jj+j2+p[kk+k2]]],x0-i2+2*G3,y0-j2+2*G3,z0-k2+2*G3)+c(p[ii+1+p[jj+1+p[kk+1]]],x0-1+3*G3,y0-1+3*G3,z0-1+3*G3))}})();

/* ---------- shared look: fog and silhouette colours (the 3D layer uses the same formulas so the creature sinks into the 2D haze) ---------- */
const FOG_DENS=5e-4,FOG_H=120,CAM_Y=46;
const fogC=F=>[24+58*F,31+66*F,44+88*F];
const bldC=F=>[8+15*F,11+18*F,17+26*F];
const fogAmt=(d,h)=>(1-Math.exp(-FOG_DENS*d))*(.72+.28*Math.exp(-Math.max(h,0)/FOG_H));
const mixc=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
const css=(c,a=1)=>"rgba("+(c[0]|0)+","+(c[1]|0)+","+(c[2]|0)+","+a.toFixed(3)+")";

/* ---------- pinhole camera shared by the 2D layers and the Three.js camera (rotation order YXZ: yaw, then pitch) ---------- */
const mkCam=()=>({x:0,y:CAM_Y,z:0,yaw:0,pitch:0,fov:15,f:1,cx:0,cy:0,cyw:1,syw:0,cp:1,sp:0});
function camPrep(c){c.cyw=Math.cos(c.yaw);c.syw=Math.sin(c.yaw);c.cp=Math.cos(c.pitch);c.sp=Math.sin(c.pitch)}
const PP=[0,0,0];
function proj(c,x,y,z){const dx=x-c.x,dy=y-c.y,dz=z-c.z,x1=c.cyw*dx-c.syw*dz,z1=c.syw*dx+c.cyw*dz,y2=dy*c.cp+z1*c.sp,z2=-dy*c.sp+z1*c.cp,d=Math.max(.5,-z2);
 PP[0]=c.cx+x1/d*c.f;PP[1]=c.cy-y2/d*c.f;PP[2]=d;return PP}

/* ---------- city layout (fixed seed, world metres; camera at the origin looking down -Z, water at y=0) ---------- */
const PATHS={wide:{p0:[-150,-1280],dir:[.75,.55],v:22},tall:{p0:[-75,-1140],dir:[.45,.9],v:13}};
function nrm2(d){const l=Math.hypot(d[0],d[1]);return[d[0]/l,d[1]/l]}
function nearPath(x,z,m){for(const k in PATHS){const P=PATHS[k],D=nrm2(P.dir),L=420;const ax=x-P.p0[0],az=z-P.p0[1];let t=(ax*D[0]+az*D[1]);t=cl(t,-60,L);const dx=ax-D[0]*t,dz=az-D[1]*t;if(Math.hypot(dx,dz)<m)return true}return false}
function buildCity(){const r=rng(90210),far=[],knee=[],WIN=[[255,196,128],[255,214,160],[205,225,255],[150,240,230],[255,170,110]];
 for(let i=0;i<170;i++){const z=-(2800+r()*3900),x=(r()*2-1)*2700,cb=Math.exp(-((x/1100)**2)),h=45+Math.pow(r(),1.7)*210+cb*190*r(),w=26+r()*70,d=w*(.6+r()*.6),win=[];
  const nw=Math.min(110,Math.round(w*h/320));const cols=Math.max(3,Math.round(w/9)),rows=Math.max(4,Math.round(h/7)),lit=.18+r()*.4;for(let k=0;k<nw;k++)if(r()<lit)win.push([(.5+((r()*cols)|0))/cols*.86+.07,(.5+((r()*rows)|0))/rows*.92+.04,(r()*WIN.length)|0]);
  far.push({x,z,w,h,d,win,beacon:h>210||r()<.12,spire:h>250&&r()<.55?20+r()*50:0,ph:r()*1.5})}
 far.sort((a,b)=>a.z-b.z);
 let tries=0;while(knee.length<44&&tries<4000){tries++;const z=-(760+r()*920),x=(r()*2-1)*(.36*-z),w=16+r()*38,d=14+r()*30,h=8+Math.pow(r(),1.4)*40;
  if(nearPath(x,z,w*.7+48))continue;if(knee.some(b=>Math.abs(b.x-x)<(b.w+w)*.55&&Math.abs(b.z-z)<(b.d+d)*.55))continue;
  const win=[];const nw=Math.round(w*h/260);for(let k=0;k<nw;k++)if(r()<.3)win.push([.12+r()*.76,.12+r()*.8,(r()*WIN.length)|0]);
  knee.push({x,z,w,h,d,win,beacon:h>18&&r()<.75,ph:r()*1.5,fl:Math.max(2,Math.round(h/4.2)),mast:r()<.45?6+r()*14:0,tank:r()<.5?[r()*.6+.2,3+r()*3]:null})}
 knee.sort((a,b)=>a.z-b.z);
 return{far,knee,WIN,bridge:{z:-2300,x0:-1500,x1:1300,deck:40,towers:[-520,480],th:186}}}
const CITY=buildCity();
function boxPath(ctx,c,b){const x0=b.x-b.w/2,x1=b.x+b.w/2,z0=b.z-b.d/2,z1=b.z+b.d/2,h=b.h,y0=0;
 const quad=(a,bb,cc,dd)=>{let p=proj(c,...a);ctx.moveTo(p[0],p[1]);p=proj(c,...bb);ctx.lineTo(p[0],p[1]);p=proj(c,...cc);ctx.lineTo(p[0],p[1]);p=proj(c,...dd);ctx.lineTo(p[0],p[1]);ctx.closePath()};
 quad([x0,y0,z1],[x1,y0,z1],[x1,h,z1],[x0,h,z1]);
 if(c.x<x0)quad([x0,y0,z0],[x0,y0,z1],[x0,h,z1],[x0,h,z0]);else if(c.x>x1)quad([x1,y0,z1],[x1,y0,z0],[x1,h,z0],[x1,h,z1]);
 if(c.y>h)quad([x0,h,z0],[x1,h,z0],[x1,h,z1],[x0,h,z1])}

const ICO={};
function ico(n){if(ICO[n])return ICO[n];const t=(1+Math.sqrt(5))/2;let v=[[-1,t,0],[1,t,0],[-1,-t,0],[1,-t,0],[0,-1,t],[0,1,t],[0,-1,-t],[0,1,-t],[t,0,-1],[t,0,1],[-t,0,-1],[-t,0,1]].map(a=>{const l=Math.hypot(...a);return a.map(x=>x/l)});
 let f=[[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],[1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],[3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],[4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]];
 for(let k=0;k<n;k++){const cache=new Map(),nf=[];const mid=(a,b)=>{const key=a<b?a*100000+b:b*100000+a;let r=cache.get(key);if(r===undefined){const p=v[a],q=v[b],m=[p[0]+q[0],p[1]+q[1],p[2]+q[2]],l=Math.hypot(...m);v.push(m.map(x=>x/l));r=v.length-1;cache.set(key,r)}return r};
  for(const[a,b,c]of f){const ab=mid(a,b),bc=mid(b,c),ca=mid(c,a);nf.push([a,ab,ca],[b,bc,ab],[c,ca,bc],[ab,bc,ca])}f=nf}
 const [a,b,c]=f[0],A=v[a],B=v[b],C=v[c],u=[B[0]-A[0],B[1]-A[1],B[2]-A[2]],w=[C[0]-A[0],C[1]-A[1],C[2]-A[2]],nx=u[1]*w[2]-u[2]*w[1],ny=u[2]*w[0]-u[0]*w[2],nz=u[0]*w[1]-u[1]*w[0];
 const out=nx*A[0]+ny*A[1]+nz*A[2]>0;const flat=[];for(const t of f)out?flat.push(t[0],t[1],t[2]):flat.push(t[0],t[2],t[1]);
 return ICO[n]={v,f:flat}}
function rotE(p,r){let x=p[0],y=p[1],z=p[2];if(r[0]){const c=Math.cos(r[0]),s=Math.sin(r[0]),Y=y*c-z*s;z=y*s+z*c;y=Y}if(r[1]){const c=Math.cos(r[1]),s=Math.sin(r[1]),X=x*c+z*s;z=-x*s+z*c;x=X}if(r[2]){const c=Math.cos(r[2]),s=Math.sin(r[2]),X=x*c-y*s;y=x*s+y*c;x=X}return[x,y,z]}

/* ---------- generic procedural rig builder: bones + parts (blobs, lofts, angular boxes) merged per material into skinned geometry ---------- */
function mkRig(T,BD){const bone={},head={},tailp={},idx={},bones=[];
 for(const[n,p,pos,tl]of BD){const b=new T.Bone();b.name=n;const pp=p?head[p]:[0,0,0];b.position.set(pos[0]-pp[0],pos[1]-pp[1],pos[2]-pp[2]);if(p)bone[p].add(b);bone[n]=b;head[n]=pos;tailp[n]=tl;idx[n]=bones.length;bones.push(b)}
 const segD=(p,a,b)=>{const ax=b[0]-a[0],ay=b[1]-a[1],az=b[2]-a[2],l=ax*ax+ay*ay+az*az||1;let t=((p[0]-a[0])*ax+(p[1]-a[1])*ay+(p[2]-a[2])*az)/l;t=cl(t,0,1);return Math.hypot(p[0]-a[0]-ax*t,p[1]-a[1]-ay*t,p[2]-a[2]-az*t)};
 const weights=(p,cand)=>{const ws=cand.map(n=>[idx[n],1/Math.pow(segD(p,head[n],tailp[n])**2+9,2)]).sort((a,b)=>b[1]-a[1]).slice(0,4);let s=0;for(const w of ws)s+=w[1];while(ws.length<4)ws.push([0,0]);return ws.map(w=>[w[0],w[1]/s])};
 const A={};const acc=k=>A[k]||(A[k]={p:[],i:[],c:[],si:[],sw:[],vt:[]});
 const put=(k,g,cand,col,vt)=>{const a=acc(k),o=a.p.length/3;g.v.forEach((v,j)=>{a.p.push(v[0],v[1],v[2]);const c=typeof col==="function"?col(v,j):col;a.c.push(c[0],c[1],c[2]);for(const q of weights(v,cand)){a.si.push(q[0]);a.sw.push(q[1])}a.vt.push(typeof vt==="function"?vt(j,g):(vt||0))});for(const f of g.f)a.i.push(f+o)};
 const blob=(c,r,det,o={})=>{const S=ico(det),amp=o.amp??1,fq=o.fq??.11,v=[];for(const u of S.v){let p=[u[0]*r[0],u[1]*r[1],u[2]*r[2]],n=[u[0]/r[0],u[1]/r[1],u[2]/r[2]];const nl=Math.hypot(...n);n=n.map(x=>x/nl);
  if(o.rot){p=rotE(p,o.rot);n=rotE(n,o.rot)}const wx=p[0]+c[0],wy=p[1]+c[1],wz=p[2]+c[2],d=amp*(SN(wx*fq,wy*fq,wz*fq)*.7+SN(wx*fq*2.9+7,wy*fq*2.9,wz*fq*2.9)*.3);v.push([wx+n[0]*d,wy+n[1]*d,wz+n[2]*d])}return{v,f:S.f}};
 const loft=(ctrl,rf,radial,segs,o={})=>{const cv=new T.CatmullRomCurve3(ctrl.map(p=>new T.Vector3(p[0],p[1],p[2])),false,"centripetal"),pts=cv.getPoints(segs),n=pts.length,v=[],f=[],s=[];let N=null;
  for(let i=0;i<n;i++){const a=pts[Math.max(0,i-1)],b=pts[Math.min(n-1,i+1)],Tg=b.clone().sub(a).normalize();
   if(!N){N=new T.Vector3(...(o.up||[0,1,0]));N.sub(Tg.clone().multiplyScalar(N.dot(Tg)));if(N.lengthSq()<1e-4)N.set(1,0,0).sub(Tg.clone().multiplyScalar(Tg.x));N.normalize()}else N.sub(Tg.clone().multiplyScalar(N.dot(Tg))).normalize();
   const Bn=Tg.clone().cross(N),u=i/(n-1),r=rf(u),p=pts[i];
   for(let j=0;j<radial;j++){const an=j/radial*TAU,ca=Math.cos(an)*r*(o.sx||1),sa=Math.sin(an)*r*(o.sy||1);let x=p.x+Bn.x*ca+N.x*sa,y=p.y+Bn.y*ca+N.y*sa,z=p.z+Bn.z*ca+N.z*sa;
    if(o.amp){const dx=x-p.x,dy=y-p.y,dz=z-p.z,l=Math.hypot(dx,dy,dz)||1,fq=o.fq||.15,d=o.amp*(SN(x*fq,y*fq,z*fq)*.75+SN(x*fq*3.1,y*fq*3.1+3,z*fq*3.1)*.25);x+=dx/l*d;y+=dy/l*d;z+=dz/l*d}
    v.push([x,y,z]);s.push(u)}}
  for(let i=0;i<n-1;i++)for(let j=0;j<radial;j++){const a=i*radial+j,b=i*radial+(j+1)%radial,c=(i+1)*radial+j,d=(i+1)*radial+(j+1)%radial;f.push(a,c,b,b,c,d)}
  const p0=pts[0],pn=pts[n-1],c0=v.length;v.push([p0.x,p0.y,p0.z]);s.push(0);const c1=v.length;v.push([pn.x,pn.y,pn.z]);s.push(1);const e=(n-1)*radial;
  for(let j=0;j<radial;j++){const j1=(j+1)%radial;f.push(c0,j,j1,c1,e+j1,e+j)}return{v,f,s,len:cv.getLength()}};
 /* angular armour block: per-face vertices (flat shading), optional taper at top/bottom, top slant and rotation */
 const box=(c,s,o={})=>{const hw=s[0]/2,hh=s[1]/2,hd=s[2]/2,tx=o.tx??1,tz=o.tz??1,bx=o.bx??1,bz=o.bz??1,sk=o.sk||0;
  const C=[[-hw*bx,-hh,-hd*bz],[hw*bx,-hh,-hd*bz],[hw*bx,-hh,hd*bz],[-hw*bx,-hh,hd*bz],[-hw*tx,hh,-hd*tz+sk],[hw*tx,hh,-hd*tz+sk],[hw*tx,hh,hd*tz+sk],[-hw*tx,hh,hd*tz+sk]].map(p=>{const q=o.rot?rotE(p,o.rot):p;return[q[0]+c[0],q[1]+c[1],q[2]+c[2]]});
  const v=[],f=[];for(const q of[[4,7,6,5],[0,1,2,3],[3,2,6,7],[1,0,4,5],[2,1,5,6],[0,3,7,4]]){const o_=v.length;for(const k of q)v.push(C[k]);f.push(o_,o_+1,o_+2,o_,o_+2,o_+3)}return{v,f}};
 const finish=()=>{const geos={};let tris=0;for(const k in A){const a=A[k],g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(a.p,3));g.setAttribute("color",new T.Float32BufferAttribute(a.c,3));
  g.setAttribute("skinIndex",new T.Uint16BufferAttribute(a.si,4));g.setAttribute("skinWeight",new T.Float32BufferAttribute(a.sw,4));g.setAttribute("vt",new T.Float32BufferAttribute(a.vt,1));g.setIndex(a.i);g.computeVertexNormals();geos[k]=g;tris+=a.i.length/3}return{geos,tris}};
 return{bones,bone,head,put,blob,loft,box,finish}}

/* =====================================================================================================
   HOLLOWCREST: original procedural kaiju for the Harbour Standoff (strike event 0). ~150 m tall, wades
   waist-deep. Hunched brute, broad shoulders, an up-swept fan crest of bony vanes, two heavy clawed arms,
   ridged spine, thick barbed tail. Glows faintly only in the mouth, throat and gill slits.
   ===================================================================================================== */
function buildKaiju(T){const BD=[],B=(n,p,pos,tl)=>BD.push([n,p,pos,tl]);
 B("root",null,[0,0,0],[0,70,0]);B("hips","root",[0,70,0],[0,84,6]);B("spine1","hips",[0,84,6],[0,97,14]);B("spine2","spine1",[0,97,14],[0,108,24]);
 B("lungs","spine2",[0,103,20],[0,100,36]);B("chest","spine2",[0,108,24],[0,116,38]);B("neck","chest",[0,116,38],[0,123,52]);B("head","neck",[0,123,52],[0,124,80]);B("jaw","head",[0,118,55],[0,115,80]);
 for(const s of[1,-1]){const S=s>0?"L":"R";
  B("clav"+S,"chest",[s*8,112,27],[s*20,113,28]);B("upArm"+S,"clav"+S,[s*20,113,28],[s*31,92,36]);B("foreArm"+S,"upArm"+S,[s*31,92,36],[s*35,72,48]);
  B("hand"+S,"foreArm"+S,[s*35,72,48],[s*37,64,55]);B("finger"+S,"hand"+S,[s*36,65,55],[s*37,55,63]);
  B("thigh"+S,"hips",[s*13,68,2],[s*16,44,16]);B("shin"+S,"thigh"+S,[s*16,44,16],[s*16,22,-4]);B("meta"+S,"shin"+S,[s*16,22,-4],[s*16,5,10])}
 const TP=[[0,70,-10],[0,66.5,-30],[0,63.6,-52],[0,62.2,-74],[0,61.8,-96],[0,62.4,-116],[0,63.4,-136]];
 for(let i=0;i<6;i++)B("tail"+(i+1),i?"tail"+i:"hips",TP[i],TP[i+1]);
 const R=mkRig(T,BD),{put,blob,loft}=R;
 const hideCol=v=>{const k=.75+.4*(SN(v[0]*.045,v[1]*.045,v[2]*.045)*.5+.5);return[.085*k,.11*k,.15*k]};
 const chitCol=v=>{const k=.8+.35*(SN(v[0]*.09+3,v[1]*.09,v[2]*.09)*.5+.5);return[.07*k,.085*k,.11*k]};
 const bone_=[.5,.5,.46],hornCol=g=>(v,k)=>mixc([.12,.13,.15],bone_,Math.pow(g.s[k],1.5)*.7);
 const S2=(s,p)=>[s*p[0],p[1],p[2]];
 put("hide",blob([0,76,2],[19,15,18],3,{amp:1.1}),["hips","spine1","thighL","thighR","tail1"],hideCol);
 put("hide",blob([0,90,10],[21,16,19],2,{amp:1.2}),["spine1","spine2","hips"],hideCol);
 put("hide",blob([0,104,22],[25,18,21],3,{amp:1.3,rot:[-.35,0,0]}),["spine2","lungs","chest","clavL","clavR"],hideCol);
 put("hide",loft([[0,108,28],[0,116,40],[0,121,50]],u=>14.5-3.8*u,14,10,{sx:1.2,amp:.8}),["chest","neck","head"],hideCol);
 put("hide",blob([0,126,62],[11,8.5,15],3,{amp:.7,fq:.16}),["head"],hideCol);
 put("hide",blob([0,122.5,76],[7,5,8],2,{amp:.5,fq:.2}),["head"],hideCol);
 put("hide",blob([0,117,68],[10.5,4,16],2,{amp:.6,fq:.18}),["jaw"],hideCol);
 for(const s of[1,-1]){const S=s>0?"L":"R";
  put("hide",blob([s*19,113,22],[11,10.5,11.5],3,{amp:1.1}),["clav"+S,"upArm"+S,"chest"],hideCol);
  put("hide",loft([[s*19,113,27],[s*25.5,104,31],[s*31,92,36]],u=>8.4+1.5*Math.sin(u*Math.PI)-1.8*u,12,12,{amp:.8,up:[0,0,1]}),["clav"+S,"upArm"+S,"foreArm"+S],hideCol);
  put("hide",loft([[s*31,92,36],[s*33.5,82,41],[s*35,72,48]],u=>7.4+1.2*Math.sin(u*Math.PI*.8)-1.8*u,12,12,{amp:.7,up:[0,0,1]}),["upArm"+S,"foreArm"+S,"hand"+S],hideCol);
  put("hide",blob([s*36,67,52],[7.5,6,8.5],2,{amp:.5}),["foreArm"+S,"hand"+S],hideCol);
  for(let k=0;k<3;k++){const g=loft([[s*(31.5+k*4),64,58],[s*(32+k*4.2),58,64.5],[s*(32.5+k*4.3),53.5,63.5]],u=>2.5*(1-u)+.15,6,6,{});put("chit",g,["hand"+S,"finger"+S],hornCol(g))}
  put("hide",loft([[s*13,70,2],[s*15,57,10],[s*16,44,16]],u=>12-4*u,10,6,{amp:.8}),["hips","thigh"+S,"shin"+S],hideCol);
  put("hide",loft([[s*16,44,16],[s*16,33,6],[s*16,22,-4]],u=>7.5-2.5*u,8,5,{}),["thigh"+S,"shin"+S,"meta"+S],hideCol);
  put("hide",loft([[s*16,22,-4],[s*16,13,3],[s*16,5,10]],u=>5-1*u,8,4,{}),["shin"+S,"meta"+S],hideCol)}
 put("hide",loft(TP,u=>13*Math.pow(1-u,.85)+.8,12,32,{amp:.7}),["hips","tail1","tail2","tail3","tail4","tail5","tail6"],hideCol);
 /* ridged spine: overlapping plates plus a row of back-swept dorsal fins down onto the tail */
 const spine=new T.CatmullRomCurve3([[0,118,40],[0,124,26],[0,119,12],[0,107,2],[0,92.5,-6],[0,82.5,-16],[0,74.5,-34],[0,70.5,-56],[0,68.5,-76],[0,67,-98]].map(p=>new T.Vector3(...p)));
 const SPC=["chest","spine2","spine1","hips","tail1","tail2","tail3","tail4"];
 for(let k=0;k<16;k++){const u=k/15,p=spine.getPointAt(u),tg=spine.getTangentAt(u),th=Math.atan2(-tg.y,tg.z)-.18,sz=1-u*.65;
  put("chit",blob([p.x,p.y+1,p.z],[8.5*sz,2*sz+.6,10*sz],1,{amp:.4,fq:.3,rot:[th,0,0]}),SPC,chitCol);
  const fh=(k<10?9:6)*sz*(1+.35*Math.sin(u*Math.PI));const g=loft([[0,p.y+1.5,p.z+2*sz],[0,p.y+1.5+fh*.6,p.z-fh*.2],[0,p.y+1.5+fh,p.z-fh*.75]],q=>3.2*sz*(1-q)+.12,5,4,{sx:.35});put("chit",g,SPC,hornCol(g))}
 for(const s of[1,-1]){const S=s>0?"L":"R";for(const[c,r,rot]of[[[20,124,25],[9,2.2,10],[-.15,0,-.3]],[[27,119.5,21],[7.5,2,8],[0,0,-.75]],[[15,123.5,16],[7,2,7],[.3,0,-.2]]])put("chit",blob(S2(s,c),r,1,{amp:.35,fq:.3,rot:[rot[0],0,s*rot[2]]}),["clav"+S,"upArm"+S,"chest"],chitCol)}
 /* head armour and the up-swept fan crest (five bony vanes) */
 for(const s of[1,-1]){put("chit",blob([s*6.4,132.5,68],[5.5,2,5.5],1,{amp:.25,fq:.4,rot:[.2,s*.2,s*-.25]}),["head"],chitCol);put("chit",blob([s*10.5,126,61],[2,4.5,8],1,{amp:.25,fq:.4,rot:[0,s*.15,s*.2]}),["head"],chitCol)}
 put("chit",blob([0,128.6,76],[4.6,1.8,7],1,{amp:.3,fq:.35,rot:[.42,0,0]}),["head"],chitCol);
 for(const[x,base,mid,tip,r]of[[0,[0,133.5,63],[0,146,53],[0,155,38],3],[1,[4.8,133,61],[8.5,143,51],[12,149,38],2.6],[2,[8.5,131,59],[13.5,137.5,49],[18,140,37],2.1]])
  for(const s of(x?[1,-1]:[1])){const g=loft([S2(s,base),S2(s,mid),S2(s,tip)],u=>r*(1-u)+.2,6,9,{sx:.32,up:[1,0,0]});put("chit",g,["head"],hornCol(g))}
 for(const s of[1,-1])for(let k=0;k<6;k++){const a=s*(.15+k*.17);
  put("chit",loft([[9.6*Math.sin(a),120.2,68+15*Math.cos(a)],[9.7*Math.sin(a),123.6-Math.abs(a)*1.2,68.5+15*Math.cos(a)]],u=>.95*(1-u)+.06,4,1,{}),["jaw"],bone_);
  put("chit",loft([[7.4*Math.sin(a),121.8,69.5+12.5*Math.cos(a)],[7.5*Math.sin(a),119.2+Math.abs(a)*.6,69.8+12.5*Math.cos(a)]],u=>.8*(1-u)+.05,4,1,{}),["head"],bone_)}
 /* bioluminescence: gill slits, lip line, dim eyes (steady) and the throat/mouth (roar) */
 const GL=[.25,.95,.95];
 for(const s of[1,-1]){for(let k=0;k<3;k++)put("glow",blob([s*12.6,116.5-k*2.6,41+k*3.6],[.55,1.3,3.6],1,{amp:0,rot:[.15,s*.42,0]}),["neck","chest"],GL,-1);
  put("glow",loft([[s*9.4,119.4,60],[s*8.6,119.5,72],[s*4,119.7,82.5]],()=>.42,4,8,{}),["jaw"],GL,-1);
  put("glow",blob([s*6.8,129,72.5],[.9,.6,.9],1,{amp:0}),["head"],[.5,.9,1],-1)}
 put("glow",blob([0,120,69],[6,1.3,10],2,{amp:0}),["jaw"],[.45,1,1],-2);
 const out=R.finish(),anchors=[];const anc=(n,p,kind,col,size)=>anchors.push({b:R.bone[n],o:new T.Vector3(p[0]-R.head[n][0],p[1]-R.head[n][1],p[2]-R.head[n][2]),kind,col,size});
 for(const s of[1,-1])anc("neck",[s*13.4,114,45],3,[.3,1,.95],7);anc("jaw",[0,121,75],2,[.35,1,1],14);
 return{bones:R.bones,bone:R.bone,head:R.head,geos:out.geos,tris:out.tris,anchors}}

/* =====================================================================================================
   HARBOR WARDEN: original procedural giant defence mech (~74 m). Angular gunmetal armour with weathered
   teal trim, single amber visor slit, round chest reactor, back vents that steam, shoulder floodlights
   (soft beams into the fog) and forearm blades that extend and heat up when it braces.
   ===================================================================================================== */
function buildMech(T){const BD=[],B=(n,p,pos,tl)=>BD.push([n,p,pos,tl]);
 B("root",null,[0,0,0],[0,34,0]);B("pelvis","root",[0,34,0],[0,42,0]);B("torso","pelvis",[0,42,0],[0,52,0]);B("chest","torso",[0,52,0],[0,62,0]);B("head","chest",[0,63,1.5],[0,70,1.5]);
 for(const s of[1,-1]){const S=s>0?"L":"R";
  B("shoulder"+S,"chest",[s*11,59,0],[s*18,60,0]);B("upArm"+S,"shoulder"+S,[s*18,58,0],[s*20,45,3]);B("foreArm"+S,"upArm"+S,[s*20,45,3],[s*21,32,8]);B("hand"+S,"foreArm"+S,[s*21,32,8],[s*21,26,10]);
  B("blade"+S,"foreArm"+S,[s*24.2,40,7],[s*24.2,22,8]);
  B("thigh"+S,"pelvis",[s*7.5,33,0],[s*8,18,3]);B("shin"+S,"thigh"+S,[s*8,18,3],[s*8,4,0]);B("foot"+S,"shin"+S,[s*8,4,0],[s*8,0,8])}
 const R=mkRig(T,BD),{put,box,blob,loft}=R;
 const gm=(v,k)=>{const n=.85+.3*(SN(v[0]*.21,v[1]*.21,v[2]*.21)*.5+.5);return[.2*n,.215*n,.235*n]},dk=[.1,.11,.125],tl=[.13,.24,.25],GM=(c,s,o)=>box(c,s,o);
 const P=(g,b,c=gm)=>put("arm",g,[b],c),L=(g,b,c,vt)=>put("glw",g,[b],c,vt);
 P(GM([0,33,0],[16,7,11],{tx:.95}),"pelvis");P(GM([0,29.5,3],[6,5,5]),"pelvis",dk);
 P(GM([0,40,0],[12,8,9.5],{tx:1.12,tz:1.05}),"torso",dk);P(GM([0,52,0],[22,13,13],{bx:.6,tx:1.1,tz:.9}),"chest");
 P(GM([0,53,-8.6],[14,11,4],{tx:.9}),"chest",dk);P(GM([0,60.5,0],[12,3,10],{tx:.8}),"chest",dk);
 P(GM([0,53,7.5],[6.4,6.4,1.6]),"chest",dk);
 P(GM([0,65,1.5],[8,7,9],{tx:.75,tz:.8}),"head");P(GM([0,63.6,5.4],[6,3.6,1.6],{rot:[.25,0,0],tx:.8}),"head",dk);P(GM([0,68.6,0],[.8,2.6,5],{rot:[-.3,0,0]}),"head",tl);
 L(GM([0,65.3,5.7],[5.2,.8,.4]),"head",[1,.62,.18],-2);
 L(blob([0,53,8.5],[2.5,2.5,.6],1,{amp:0}),"chest",[.65,.95,1],-1);
 for(let k=0;k<3;k++)L(GM([-4+k*4,56.5,-10.7],[1.5,4.6,.3]),"chest",[1,.55,.2],-5);
 for(const s of[1,-1]){const S=s>0?"L":"R";
  P(GM([s*6.6,53.5,7.2],[10,10,2],{rot:[-.15,s*.28,0]}),"chest");P(GM([s*8.5,32,1],[6,9,10],{rot:[0,0,s*.12]}),"pelvis",dk);
  P(GM([s*17,61.5,0],[11,8,13],{tx:.85,rot:[0,0,s*-.18]}),"shoulder"+S);P(GM([s*17.6,57.4,0],[11.6,1.6,13.6],{rot:[0,0,s*-.18]}),"shoulder"+S,tl);
  P(GM([s*17,66.4,3.8],[4.2,2.4,3.4]),"shoulder"+S,dk);L(GM([s*17,66.4,5.6],[3.2,1.6,.3]),"shoulder"+S,[1,.95,.85],-4);
  P(GM([s*19,51.5,1.5],[7,13,7],{tx:.9}),"upArm"+S);P(GM([s*20,45,3],[6,4,6]),"upArm"+S,dk);
  P(GM([s*20.5,38,5.5],[9,13,9],{bx:.85,tx:1.05}),"foreArm"+S);P(GM([s*24.8,38,5.5],[1,11,7]),"foreArm"+S,tl);
  P(GM([s*24.2,31,7],[.7,18,2.6],{tz:.3,bz:.3}),"blade"+S,[.3,.31,.33]);L(GM([s*24.2,30.5,8.35],[.32,17,.3]),"blade"+S,[1,.5,.15],-3);
  P(GM([s*21,29,8.5],[6.5,5.5,6.5]),"hand"+S,dk);P(GM([s*21,27,11.5],[6.5,2.5,2]),"hand"+S);
  P(GM([s*8,26,1],[8.5,14,8.5],{bx:.85}),"thigh"+S);P(GM([s*8,18.5,5.5],[6,5,2.5],{rot:[.2,0,0]}),"shin"+S,tl);
  P(GM([s*8,11,1],[8,14,8.5],{bx:.8}),"shin"+S);P(GM([s*8,11,5.4],[6,12,1.2]),"shin"+S,dk);P(GM([s*8,2.2,3],[8,4.4,14],{tx:.8}),"foot"+S,dk);
  /* soft floodlight beam: open cone from the shoulder lamp forward and slightly down into the fog */
  const g=loft([[s*17,66.4,6],[s*17,58,250]],u=>1.4+u*20,14,6,{});put("beam",g,["shoulder"+S],[1,.93,.8],(k,gg)=>gg.s[k])}
 const out=R.finish(),anchors=[];const anc=(n,p,kind,col,size)=>anchors.push({b:R.bone[n],o:new T.Vector3(p[0]-R.head[n][0],p[1]-R.head[n][1],p[2]-R.head[n][2]),kind,col,size});
 anc("head",[0,65.3,6.2],4,[1,.62,.2],6);anc("chest",[0,53,9.2],5,[.6,.95,1],6);for(const s of[1,-1]){const S=s>0?"L":"R";anc("shoulder"+S,[s*17,66.4,6.2],6,[1,.95,.85],12);anc("blade"+S,[s*24.2,24,8.4],7,[1,.55,.2],8)}
 return{bones:R.bones,bone:R.bone,head:R.head,geos:out.geos,tris:out.tris,anchors}}

/* ---------- shader patches (per-material, never global ShaderChunk edits: the Three module is shared with Redline/Garage/Flights) ---------- */
function fogify(sh,U,mul,dim=1){sh.uniforms.uFogH={value:FOG_H};sh.uniforms.uFade=U;sh.uniforms.uFogMul={value:mul};sh.uniforms.uFogDim={value:dim};
 sh.vertexShader=sh.vertexShader.replace("#include <fog_pars_vertex>","#include <fog_pars_vertex>\nvarying float vWY;").replace("#include <fog_vertex>","#include <fog_vertex>\nvWY=(modelMatrix*vec4(transformed,1.0)).y;");
 sh.fragmentShader=sh.fragmentShader.replace("#include <fog_pars_fragment>","#include <fog_pars_fragment>\nvarying float vWY;uniform float uFogH,uFade,uFogMul,uFogDim;").replace("#include <fog_fragment>",
 "#ifdef USE_FOG\nfloat sfF=(1.0-exp(-fogDensity*vFogDepth))*(0.72+0.28*exp(-max(vWY,0.0)/uFogH));\nsfF=clamp(max(sfF*uFogMul,uFade),0.0,1.0);\ngl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor*mix(uFogDim,1.0,uFade),sfF);\n#endif")}

/* ===================================================================================================== */
export function createStormScreensaver(canvas,opt={}){
 const RM=!!opt.RM,Q=new URLSearchParams(location.search),seedQ=+Q.get("sfseed")||0;let rnd=rng(seedQ||((Math.random()*1e9)>>>0));
 const host=canvas.parentElement;let glc=document.createElement("canvas");const fgc=document.createElement("canvas");
 canvas.classList.add("sf-l","sf-bg");glc.className="sf-l sf-gl";fgc.className="sf-l sf-fg";canvas.after(glc);glc.after(fgc);
 const bx=canvas.getContext("2d",{alpha:false}),fx=fgc.getContext("2d");
 let W=1,H=1,dB=1,dF=1,M=40,portrait=false,raf=0,running=false,last=0,t=0,fps=60,fpsAcc=0,fpsN=0,ro=null,dead=false;
 const base={fov:15,f:1,pitch:0},cam=mkCam(),cc=mkCam();/* cam = live camera, cc = cache camera (base pose, shifted by M) */
 let cache=null,cacheLit=null,clouds=null,cloudsLit=null,mist=null,refl=[],beaconSpr=null,cyanSpr=null;
 /* ---------- flashes: every strike owns pulses; F = summed flash intensity that drives 2D light AND the 3D key/rim/vein light ---------- */
 const strikes=[];let F=0,Fraw=0,glow=null,lightPos=[600,900,-3200];
 function mkStrike(at,pulses,o={}){const s={t0:at,pulses:pulses.map(p=>({t:at+p[0],a:p[1]*(RM?.35:1),d:p[2],fl:!RM&&!!p[3],ph:rnd()*9})),pos:o.pos||[0,900,-3000],bolts:o.bolts||[],tint:o.tint||null,end:at+Math.max(...pulses.map(p=>p[0]+p[2]*7))};strikes.push(s);return s}
 const sval=(s,tt)=>{let v=0;for(const p of s.pulses){const d=tt-p.t;if(d<0)continue;let e=d<.018?d/.018:Math.exp(-(d-.018)/p.d);if(p.fl&&d<.5)e*=.55+.45*Math.abs(Math.sin(d*61+p.ph)*Math.sin(d*23+p.ph*2));v+=p.a*e}return v};
 const BOLT=[[0,1,.07,1],[.12,.85,.06,1],[.26,.45,.05,1],[.02,.24,.9]];
 function bolt(x0,y0,z0,x1,y1,z1,o={}){const pts=[[x0,y0,z0],[x1,y1,z1]],L=Math.hypot(x1-x0,y1-y0);let amp=L*(o.amp||.13);
  for(let lv=0;lv<6;lv++){const np=[];for(let i=0;i<pts.length-1;i++){const a=pts[i],b=pts[i+1];const hx=o.horiz?.3:1,hy=o.horiz?1:.35;np.push(a,[(a[0]+b[0])/2+(rnd()*2-1)*amp*hx,(a[1]+b[1])/2+(rnd()*2-1)*amp*hy,(a[2]+b[2])/2])}np.push(pts[pts.length-1]);pts.length=0;pts.push(...np);amp*=.55}
  const br=[];if(!o.nobr)for(let k=0;k<(o.br??4);k++){const i=(4+rnd()*(pts.length*.7))|0,a=pts[i],dx=(rnd()*2-1)*L*.28,dy=-(.1+rnd()*.25)*L,sub=bolt(a[0],a[1],a[2],a[0]+dx,a[1]+dy,a[2],{nobr:1,amp:.16});br.push(sub.pts)}
  return{pts,br,grow:o.grow||0,layer:o.layer||"bg",w:o.w||1}}
 /* ---------- events ---------- */
 let E=null,K=null,G3=null,threeP=null,nextMajor=8+rnd()*6,nextAmb=2+rnd()*4,lastKaiju=-99,auto=Q.get("sfauto")!=="0",pendingKaiju=false,shake=0;
 const ev=(n,ph)=>{try{opt.onEvent&&opt.onEvent(n,EVENTS[n],ph)}catch(e){}};
 function farTallest(){let b=null;for(const q of CITY.far){const p=proj(cam,q.x,q.h,q.z);if(p[0]>W*.2&&p[0]<W*.8&&(!b||q.h+q.spire>b.h+b.spire))b=q}return b||CITY.far[CITY.far.length-1]}
 function strike(n){if(!running)return false;if(n==null||n==="")n=1+((rnd()*5)|0);n=cl(n|0,0,5);
  if(n===0){if(K||pendingKaiju)return false;pendingKaiju=true;loadThree().then(()=>{pendingKaiju=false;if(running&&!dead)startKaiju()}).catch(e=>{pendingKaiju=false;console.warn("stormfront 3D off:",e&&e.message);ev(0,"fail")});return true}
  E={n,t:0,dur:[0,4,4.5,14,5,10][n],d:{}};const d=E.d;
  if(n===1){const b=farTallest(),top=b.h+b.spire;const bl=bolt(b.x+(rnd()-.5)*300,1500,b.z,b.x,top,b.z+b.d/2,{br:5});mkStrike(t,[[0,1.2,.08,1],[.1,1,.07,1],[.21,.8,.06,1],[.36,.5,.05,1],[.02,.3,1]],{pos:[b.x,top+200,b.z],bolts:[bl]});d.hit=[b.x,top,b.z+b.d/2];d.sp=[];for(let i=0;i<16;i++)d.sp.push([rnd()*TAU,20+rnd()*60,rnd()])}
  if(n===2){const z=-5200,y=300+rnd()*120,x=cam.x-Math.sin(cam.yaw)*5200+(rnd()-.5)*300;const bls=[];for(let k=0;k<3;k++){const xa=x+(rnd()-.5)*600,b=bolt(xa-700-rnd()*500,y+rnd()*90,z,xa+700+rnd()*500,y-60+rnd()*120,z,{amp:.07,br:7,grow:.45+k*.3,horiz:1});bls.push(b)}
   mkStrike(t,[[0,.45,.25,1],[.4,.6,.3,1],[.9,.65,.35,1],[1.5,.5,.3,1],[0,.22,1.8]],{pos:[x,y,z],bolts:bls})}
  if(n===3){d.x0=290;d.x1=-290;d.z=-880}
  if(n===4){const bx_=-20+(rnd()-.5)*500,bl=bolt(bx_+(rnd()-.5)*400,1700,-6200,bx_,0,-6200,{br:6,w:1.6});mkStrike(t+.15,[[0,1.3,.09,1],[.13,1.1,.07,1],[.3,.7,.06,1],[.02,.45,1.3]],{pos:[bx_,400,-6000],bolts:[bl]});
   const b2=bolt(bx_+300,1700,-6400,bx_+520,0,-6400,{br:3});mkStrike(t+1.5,[[0,.8,.07,1],[.1,.6,.05,1],[.02,.25,.8]],{pos:[bx_+500,400,-6200],bolts:[b2]})}
  if(n===5){d.a=[-340,26,-3300];d.dist=CITY.far.filter(b=>Math.abs(b.x-d.a[0])<420&&Math.abs(b.z-d.a[2])<800);d.arcs=[];for(let k=0;k<7;k++){const at=k*.19+rnd()*.08;d.arcs.push({at,b:bolt(d.a[0]-30,d.a[1]+14,d.a[2],d.a[0]+30,d.a[1]-6,d.a[2],{amp:.4,br:2,nobr:k%2})});mkStrike(t+at,[[0,.12,.06,1]],{pos:[d.a[0],200,d.a[2]]})}}
  ev(n,"start");return true}
 /* ---------- Three.js layer (lazy; only exists while Stormfront is open) ---------- */
 function loadThree(){if(!threeP)threeP=import(THREE_URL).then(T=>{if(!G3)G3={T};return T});return threeP.catch(e=>{threeP=null;throw e})}
 function ensureGL(){const T=G3.T;if(!G3.model)buildModel(T);if(G3.r)return G3.r;
  const nc=document.createElement("canvas");nc.className="sf-l sf-gl";glc.replaceWith(nc);glc=nc;
  let r;try{r=new T.WebGLRenderer({canvas:glc,alpha:true,antialias:(devicePixelRatio||1)<2,powerPreference:"high-performance",premultipliedAlpha:true})}catch(e){console.warn("stormfront WebGL off:",e&&e.message);return null}
  r.setClearColor(0x000000,0);r.outputColorSpace=T.LinearSRGBColorSpace;r.setPixelRatio(Math.min(devicePixelRatio||1,2));r.setSize(W,H,false);G3.r=r;return r}
 function releaseGL(){if(!G3||!G3.r)return;try{G3.r.dispose();G3.r.forceContextLoss()}catch(e){}G3.r=null;glc.style.opacity=0}
 function col(T,c){return new T.Color().setRGB(c[0]/255,c[1]/255,c[2]/255,T.LinearSRGBColorSpace)}
 const STAGE={wide:{mech:[40,-540],turn:.7},tall:{mech:[32,-600],turn:.6}};
 function buildModel(T){const t0=performance.now();const g=buildKaiju(T),gm=buildMech(T),scene=new T.Scene();scene.fog=new T.FogExp2(0x1a2130,FOG_DENS);
  const U={t:{value:0},glow:{value:1},eye:{value:1},roar:{value:0},rimK:{value:.03},rimM:{value:.05},rimDir:{value:new T.Vector3(1,0,0)},rimCol:{value:new T.Color(.62,.76,1)},fade:{value:1},fadeM:{value:1},fade0:{value:0},uZ:{value:-1e9},
   beam:{value:0},self:{value:.12},mR:{value:1},mV:{value:1.4},mB:{value:.3},mL:{value:1.6}};
  /* rim: fresnel silhouette lit from the side the (backlighting) bolt sits on; this is what carves the outline between flashes of darkness */
  const rimify=(sh,rim)=>{sh.uniforms.uRim=rim;sh.uniforms.uRimDir=U.rimDir;sh.uniforms.uRimCol=U.rimCol;
   sh.fragmentShader="uniform float uRim;uniform vec3 uRimDir;uniform vec3 uRimCol;\n"+sh.fragmentShader.replace("#include <opaque_fragment>","{vec3 sfV=normalize(vViewPosition);float sfR=pow(1.0-clamp(dot(normal,sfV),0.0,1.0),4.5);vec2 sfN=normalize(normal.xy+vec2(1e-4)),sfL=normalize(uRimDir.xy+vec2(1e-4));float sfS=mix(1.0,clamp(0.5+0.5*dot(sfN,sfL),0.0,1.0),clamp(length(uRimDir.xy)*2.0,0.0,1.0))*(0.7+0.3*clamp(-uRimDir.z,0.0,1.0));outgoingLight+=uRimCol*sfR*sfS*uRim;}\n#include <opaque_fragment>")};
  const hide=new T.MeshPhongMaterial({color:0xffffff,vertexColors:true,shininess:30,specular:col(T,[40,50,64])});
  hide.onBeforeCompile=sh=>{rimify(sh,U.rimK);fogify(sh,U.fade,1.12,.6)};hide.customProgramCacheKey=()=>"sf2-hide";
  const chit=new T.MeshPhongMaterial({color:0xffffff,vertexColors:true,shininess:60,specular:col(T,[70,80,96])});
  chit.onBeforeCompile=sh=>{rimify(sh,U.rimK);fogify(sh,U.fade,1.12,.6)};chit.customProgramCacheKey=()=>"sf2-chit";
  const glowM=new T.MeshBasicMaterial({color:0xffffff,vertexColors:true});
  glowM.onBeforeCompile=sh=>{fogify(sh,U.fade,.95);sh.uniforms.uEye=U.eye;sh.uniforms.uRoar=U.roar;
   sh.vertexShader="attribute float vt;\nvarying float vVt;\n"+sh.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\nvVt=vt;");
   sh.fragmentShader="varying float vVt;\nuniform float uEye,uRoar;\n"+sh.fragmentShader.replace("#include <color_fragment>","#include <color_fragment>\nfloat sfP=vVt<-1.5?0.12+uRoar*1.9:uEye;\ndiffuseColor.rgb*=sfP;")};
  glowM.customProgramCacheKey=()=>"sf2-kglow";
  const armor=new T.MeshPhongMaterial({color:0xffffff,vertexColors:true,flatShading:true,shininess:64,specular:col(T,[78,86,98])});
  armor.onBeforeCompile=sh=>{sh.uniforms.uSelf=U.self;sh.fragmentShader="uniform float uSelf;\n"+sh.fragmentShader.replace("#include <opaque_fragment>","outgoingLight+=diffuseColor.rgb*uSelf;\n#include <opaque_fragment>");rimify(sh,U.rimM);fogify(sh,U.fadeM,1)};
  armor.customProgramCacheKey=()=>"sf2-armor";
  const mglow=new T.MeshBasicMaterial({color:0xffffff,vertexColors:true});
  mglow.onBeforeCompile=sh=>{fogify(sh,U.fadeM,.8);for(const k of["mR","mV","mB","mL"])sh.uniforms["u"+k]=U[k];
   sh.vertexShader="attribute float vt;\nvarying float vVt;\n"+sh.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\nvVt=vt;");
   sh.fragmentShader="varying float vVt;\nuniform float umR,umV,umB,umL;\n"+sh.fragmentShader.replace("#include <color_fragment>","#include <color_fragment>\nfloat sfP=vVt<-4.5?umR*0.45:vVt<-3.5?umL:vVt<-2.5?umB:vVt<-1.5?umV:umR;\ndiffuseColor.rgb*=sfP;")};
  mglow.customProgramCacheKey=()=>"sf2-mglow";
  /* floodlight beams: additive open cones, brightest at the lamp, soft at the edges, gone by ~250 m */
  const beamM=new T.MeshBasicMaterial({color:0xffffff,vertexColors:true,transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,fog:false});
  beamM.onBeforeCompile=sh=>{sh.uniforms.uBeam=U.beam;
   sh.vertexShader="attribute float vt;\nvarying float vVt;\nvarying vec3 vN2;\nvarying vec3 vV2;\n"+sh.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\nvVt=vt;").replace("#include <project_vertex>","#include <project_vertex>\nvN2=normalize(transformedNormal);vV2=-mvPosition.xyz;");
   sh.fragmentShader="varying float vVt;\nvarying vec3 vN2;\nvarying vec3 vV2;\nuniform float uBeam;\n"+sh.fragmentShader.replace("#include <opaque_fragment>","float sfE=smoothstep(0.0,0.3,abs(dot(normalize(vN2),normalize(vV2))));float sfA=sfE*pow(1.0-clamp(vVt,0.0,1.0),1.5)*smoothstep(0.0,0.05,vVt)*uBeam;gl_FragColor=vec4(diffuseColor.rgb,sfA);")};
  beamM.customProgramCacheKey=()=>"sf2-beam";
  const meshes=[];const rig=(gg,list)=>{const grp=new T.Group();grp.add(gg.bones[0]);const ms=[];for(const[k,m]of list){if(!gg.geos[k])continue;const s=new T.SkinnedMesh(gg.geos[k],m);s.frustumCulled=false;grp.add(s);ms.push(s);meshes.push(s)}
   grp.updateMatrixWorld(true);const skel=new T.Skeleton(gg.bones);for(const s of ms)s.bind(skel);scene.add(grp);return{grp,ms}};
  const KR=rig(g,[["hide",hide],["chit",chit],["glow",glowM]]),MR=rig(gm,[["arm",armor],["glw",mglow],["beam",beamM]]);for(const s of MR.ms)if(s.material===beamM)s.renderOrder=7;
  const grp=KR.grp,mgrp=MR.grp;
  const water=new T.Mesh(new T.PlaneGeometry(12000,12000),new T.MeshBasicMaterial({colorWrite:false}));water.rotation.x=-Math.PI/2;water.renderOrder=-10;scene.add(water);
  const bp=[],bi=[],bz=[];for(const b of CITY.knee){const o=bp.length/3,x0=b.x-b.w/2,x1=b.x+b.w/2,z0=b.z-b.d/2,z1=b.z+b.d/2,y0=-4,y1=b.h;
   const V=[[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1],[x0,y0,z0],[x1,y0,z0],[x1,y1,z0],[x0,y1,z0]];for(const v of V){bp.push(...v);bz.push(b.z)}
   for(const f of[[0,1,2,0,2,3],[1,5,6,1,6,2],[5,4,7,5,7,6],[4,0,3,4,3,7],[3,2,6,3,6,7]])for(const q of f)bi.push(o+q)}
  const bg_=new T.BufferGeometry();bg_.setAttribute("position",new T.Float32BufferAttribute(bp,3));bg_.setAttribute("bz",new T.Float32BufferAttribute(bz,1));bg_.setIndex(bi);
  const bm=new T.MeshBasicMaterial({color:0x090c12});bm.onBeforeCompile=sh=>{fogify(sh,U.fade0,1);sh.uniforms.uZ=U.uZ;
   sh.vertexShader="attribute float bz;\nvarying float vBz;\n"+sh.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\nvBz=bz;");
   sh.fragmentShader="varying float vBz;\nuniform float uZ;\n"+sh.fragmentShader.replace("void main() {","void main() {\nif(vBz<uZ)discard;")};bm.customProgramCacheKey=()=>"sf2-bld";
  const bmesh=new T.Mesh(bg_,bm);bmesh.frustumCulled=false;scene.add(bmesh);
  /* lights: a dim ambient, and a cold key that sits at the bolt BEHIND the kaiju (so its front stays dark) */
  const amb=new T.AmbientLight(col(T,[40,52,70]),.5);scene.add(amb);const key=new T.DirectionalLight(col(T,[200,218,255]),0);scene.add(key);scene.add(key.target);
  const NP=640,pa={p:new Float32Array(NP*3),v:new Float32Array(NP*3),life:new Float32Array(NP),max:new Float32Array(NP),s0:new Float32Array(NP),s1:new Float32Array(NP),a0:new Float32Array(NP),g:new Float32Array(NP),n:0};
  const pg=new T.BufferGeometry(),pPos=new Float32Array(NP*3),pSize=new Float32Array(NP),pA=new Float32Array(NP);
  pg.setAttribute("position",new T.BufferAttribute(pPos,3).setUsage(T.DynamicDrawUsage));pg.setAttribute("aSize",new T.BufferAttribute(pSize,1).setUsage(T.DynamicDrawUsage));pg.setAttribute("aAlpha",new T.BufferAttribute(pA,1).setUsage(T.DynamicDrawUsage));
  const PV="attribute float aSize;attribute float aAlpha;uniform float uScale,uDens;varying float vA,vFog;void main(){vec4 mv=modelViewMatrix*vec4(position,1.0);gl_Position=projectionMatrix*mv;gl_PointSize=min(aSize*uScale/max(1.0,-mv.z),512.0);vA=aAlpha;vFog=1.0-exp(-uDens*(-mv.z));}";
  const pU={uScale:{value:1},uDens:{value:FOG_DENS},uCol:{value:new T.Color(.7,.78,.88)},uFogC:{value:new T.Color()},uLit:{value:.3}};
  const pm=new T.ShaderMaterial({uniforms:pU,vertexShader:PV,fragmentShader:"uniform vec3 uCol,uFogC;uniform float uLit;varying float vA,vFog;void main(){vec2 c=gl_PointCoord-0.5;float r=dot(c,c)*4.0;if(r>1.0)discard;float a=(1.0-r);a*=a*vA;vec3 cc=mix(uCol*uLit,uFogC,vFog*0.75);gl_FragColor=vec4(cc,a*(1.0-vFog*0.45));}",transparent:true,depthWrite:false});
  const pts=new T.Points(pg,pm);pts.frustumCulled=false;pts.renderOrder=5;scene.add(pts);
  /* glow halos: one additive point per anchor, each with its own colour (teal gills/mouth, amber visor, white lamps, orange blades) */
  const anchors=g.anchors.concat(gm.anchors),NH=anchors.length,hg=new T.BufferGeometry(),hPos=new Float32Array(NH*3),hSize=new Float32Array(NH),hA=new Float32Array(NH),hC=new Float32Array(NH*3);
  anchors.forEach((a,i)=>{hC[i*3]=a.col[0];hC[i*3+1]=a.col[1];hC[i*3+2]=a.col[2]});
  hg.setAttribute("position",new T.BufferAttribute(hPos,3).setUsage(T.DynamicDrawUsage));hg.setAttribute("aSize",new T.BufferAttribute(hSize,1).setUsage(T.DynamicDrawUsage));hg.setAttribute("aAlpha",new T.BufferAttribute(hA,1).setUsage(T.DynamicDrawUsage));hg.setAttribute("aCol",new T.BufferAttribute(hC,3));
  const hU={uScale:pU.uScale,uDens:pU.uDens};
  const hm=new T.ShaderMaterial({uniforms:hU,vertexShader:PV.replace("varying float vA,vFog;","attribute vec3 aCol;varying vec3 vC;varying float vA,vFog;").replace("vA=aAlpha;","vA=aAlpha;vC=aCol;"),fragmentShader:"varying vec3 vC;varying float vA,vFog;void main(){vec2 c=gl_PointCoord-0.5;float r=dot(c,c)*4.0;if(r>1.0)discard;float a=exp(-r*4.0)*vA*(1.0-vFog*0.6);gl_FragColor=vec4(vC*a,a);}",transparent:true,depthWrite:false,blending:T.AdditiveBlending});
  const halo=new T.Points(hg,hm);halo.frustumCulled=false;halo.renderOrder=6;scene.add(halo);
  const ringG=new T.RingGeometry(.93,1,72,1);ringG.rotateX(-Math.PI/2);const rings=[];
  for(let i=0;i<16;i++){const m=new T.MeshBasicMaterial({color:0xaab8c8,transparent:true,opacity:0,depthWrite:false});m.onBeforeCompile=sh=>fogify(sh,U.fade0,.9);m.customProgramCacheKey=()=>"sf2-ring";const r=new T.Mesh(ringG,m);r.visible=false;r.renderOrder=4;scene.add(r);rings.push({m:r,t:-1,d:0,x:0,z:0,r0:0,r1:0})}
  const foamG=new T.RingGeometry(.55,1,48,1);foamG.rotateX(-Math.PI/2);const foams=[];
  for(let i=0;i<5;i++){const m=new T.MeshBasicMaterial({color:0x9fb0c2,transparent:true,opacity:.0,depthWrite:false});m.onBeforeCompile=sh=>fogify(sh,i<3?U.fade:U.fadeM,.9);m.customProgramCacheKey=()=>"sf2-foam"+(i<3?"k":"m");const f=new T.Mesh(foamG,m);f.position.y=.6;f.renderOrder=3;scene.add(f);foams.push(f)}
  const cam3=new T.PerspectiveCamera(15,1,5,12000);cam3.rotation.order="YXZ";
  g.tris+=0;const tris={kaiju:g.tris,mech:gm.tris};
  G3.model={g,gm,scene,grp,mgrp,meshes,U,key,amb,bm,pa,pg,pPos,pSize,pA,pU,pts,halo,hg,hPos,hSize,hA,anchors,rings,foams,cam3,tris,tmp:new T.Vector3(),tmp2:new T.Vector3(),buildMs:Math.round(performance.now()-t0)};g.trisAll=g.tris+gm.tris}
 function spawn(x,y,z,vx,vy,vz,life,s0,s1,a0,grav){const P=G3.model.pa;let i=P.n<640?P.n++:(Math.random()*640)|0;P.p[i*3]=x;P.p[i*3+1]=y;P.p[i*3+2]=z;P.v[i*3]=vx;P.v[i*3+1]=vy;P.v[i*3+2]=vz;P.life[i]=0;P.max[i]=life;P.s0[i]=s0;P.s1[i]=s1;P.a0[i]=a0;P.g[i]=grav}
 function splash(x,z,k=1){for(let i=0;i<58*k;i++){const a=rnd()*TAU,sp=3+rnd()*11,up=12+rnd()*20;spawn(x+Math.cos(a)*8,1,z+Math.sin(a)*8,Math.cos(a)*sp,up*k,Math.sin(a)*sp,2+rnd()*2.2,2.6+rnd()*3.5,1.4,.75,9.8)}
  for(let i=0;i<34*k;i++){const a=i/(34*k)*TAU+rnd()*.2,sp=14+rnd()*8;spawn(x+Math.cos(a)*14,2+rnd()*4,z+Math.sin(a)*14,Math.cos(a)*sp,1+rnd()*1.5,Math.sin(a)*sp,2.6+rnd(),18+rnd()*8,46+rnd()*20,.2,0)}}
 function ripple(x,z,delay,r1,r0=12){const M_=G3.model;const r=M_.rings.find(q=>q.t<0)||M_.rings[0];r.t=-delay-1e-3;r.d=4.2;r.x=x;r.z=z;r.r0=r0;r.r1=r1;r.m.visible=false}
 /* ---------- strike event 0: Harbour Standoff. The Warden holds the harbour mouth; Hollowcrest wades in through the fog ---------- */
 function startKaiju(){if(!ensureGL())return;const P=portrait?PATHS.tall:PATHS.wide,D=nrm2(P.dir),ST=portrait?STAGE.tall:STAGE.wide;
  const dur=12.4+rnd()*1.0,roarA=4.4+rnd()*.8;K={t:0,dur,roarA,roarD:3.4,ph:.35,s:0,P,D,head:Math.atan2(D[0],D[1]),pos:[P.p0[0],P.p0[1]],mpos:[ST.mech[0],ST.mech[1]],mhead:0,brace:0,blade:0,bstep:false,nextRip:.6,steps:0,roar:0,w:1,trk:null,sched:[],mbox:null};
  K.mhead=Math.atan2(K.pos[0]+K.D[0]*120-K.mpos[0],K.pos[1]+K.D[1]*120-K.mpos[1])+ST.turn;/* fighter stance: hips side-on (three-quarter rear view), torso and head twist to the kaiju */
  const back=()=>{/* backlight: the bolt lands far BEHIND the kaiju, on the bg layer (drawn behind the skyline and the 3D layer) */
   const m=G3.model,hp=m.tmp.set(0,0,0).applyMatrix4(m.g.bone.head.matrixWorld),hx=proj(cam,hp.x,hp.y,hp.z)[0];
   const X=cl(hx+(rnd()<.5?-1:1)*W*(.015+rnd()*.09),W*.05,W*.95),dist=-(K.pos[1]-cam.z)+1500+rnd()*1100,a=Math.atan((X-W/2)/cam.f),hd=cam.yaw-a,x=cam.x-Math.sin(hd)*dist,z=cam.z-Math.cos(hd)*dist;
   return bolt(x+(rnd()-.5)*200,1700,z,x,0,z,{br:5,layer:"bg",amp:.12,w:1.3})};
  const S=(at,pulses,o)=>K.sched.push({at,fn:()=>{const b=back(),e=b.pts[b.pts.length-1];mkStrike(t,pulses,{pos:[e[0],700,e[2]],bolts:o&&o.nob?[]:[b]})}});
  S(0,[[0,1.25,.08,1],[.11,1,.07,1],[.24,.7,.06,1],[.02,.35,1.2]]);S(2.4,[[0,.5,.07,1],[.02,.16,.6]],{nob:1});S(roarA+.7,[[0,1.3,.09,1],[.12,1.15,.07,1],[.27,.8,.06,1],[.42,.5,.05,1],[.02,.4,1.4]]);
  S(dur-3.6,[[0,.9,.07,1],[.1,.6,.05,1],[.02,.25,.9]]);S(dur-1.2,[[0,.3,.08,1],[.02,.12,.6]],{nob:1});
  lastKaiju=t;ev(0,"start")}
 function kaijuFrame(dt){const M_=G3.model,g=M_.g,b=g.bone,mb=M_.gm.bone,U=M_.U,T=G3.T;K.t+=dt;const k=K;
  const ra=k.roarA,rd=k.roarD;k.w=1-sm((k.t-ra)/.6)+sm((k.t-(ra+rd-.4))/.7);k.w=cl(k.w,0,1);
  const rr=k.t-ra-.25;k.roar=rr<0||rr>rd?0:sm(rr/.8)*(1-sm((rr-(rd-.9))/.9));
  const rate=TAU/5;const oph=k.ph;k.ph+=dt*rate*k.w;const v=k.P.v*k.w;k.s+=v*dt;k.pos[0]=k.P.p0[0]+k.D[0]*k.s;k.pos[1]=k.P.p0[1]+k.D[1]*k.s;
  const ph=k.ph,s1=Math.sin(ph),c1=Math.cos(ph),w=k.w,tt=t,R=k.roar,hv=R*Math.sin(tt*9)*.5+R;
  M_.grp.position.set(k.pos[0],-64+1.6*(Math.abs(s1)-.6)*w+R*1.8,k.pos[1]);M_.grp.rotation.y=k.head;
  b.hips.position.x=2.2*s1*w;b.hips.rotation.set(-.04*R,.07*c1*w,.06*s1*w);
  b.spine1.rotation.set(.02*Math.sin(tt*1.25)-.08*R,-.04*c1*w,0);b.spine2.rotation.set(.015*Math.sin(tt*1.25)-.1*R,-.03*c1*w,0);
  b.chest.rotation.set(-.12*R,-.08*c1*w,-.04*s1*w);b.lungs.scale.setScalar(1+.014*Math.sin(tt*1.25)+.05*hv);
  /* the kaiju fixes on the mech, and roars at it */
  const toM=Math.atan2(k.mpos[0]-k.pos[0],k.mpos[1]-k.pos[1]);let dh=toM-k.head;dh=Math.atan2(Math.sin(dh),Math.cos(dh));const dk=cl(dh,-.7,.7);
  b.neck.rotation.set(-.42*R-.03*Math.sin(ph*2)*w,dk*(.25+.35*R)+.04*Math.sin(tt*.37),0);
  b.head.rotation.set(-.3*R+.02*Math.sin(tt*.9),dk*(.2+.2*R)+.05*Math.sin(tt*1.7)*(1-R),.05*Math.sin(tt*.23));
  b.jaw.rotation.x=.04+.03*Math.sin(tt*.7)+.62*R+.05*R*Math.sin(tt*23);
  for(const s of[1,-1]){const S=s>0?"L":"R",q=s>0?s1:-s1,cq=s>0?c1:-c1;
   b["thigh"+S].rotation.x=-.38*q*w;b["shin"+S].rotation.x=.28*Math.max(0,cq)*w;b["meta"+S].rotation.x=-.2*Math.max(0,cq)*w;
   b["clav"+S].rotation.set(0,0,s*(.04*q*w-.05*R));
   b["upArm"+S].rotation.set(.3*q*w-.35*R+.02*Math.sin(tt*.8+s),0,s*(.55*R+.03*Math.sin(tt*.6)));
   b["foreArm"+S].rotation.set(-.12-.1*Math.max(0,q)*w-.2*R,0,s*-.15*R);
   b["hand"+S].rotation.set(.1*Math.sin(tt*.9+s)-.2*R,0,0);
   b["finger"+S].rotation.x=.25*Math.pow(Math.max(0,Math.sin(tt*2.7+s*1.3)),10)+.3*R+.05*Math.sin(tt*5.1+s)}
  for(let i=1;i<=6;i++){const tb=b["tail"+i];tb.rotation.set(.035*Math.sin(tt*.8-i*.45)+.015*i*R,.085*Math.sin(ph-.7*i)*w+.06*Math.sin(tt*.6-i*.5),0)}
  /* ---- the mech: braced idle, torso/head tracking, guard; heavy brace step and hot blades when the kaiju roars ---- */
  const bt=(k.t>ra-.35&&k.t<ra+rd+.6)?1:0;k.brace+=(bt-k.brace)*Math.min(1,dt*(bt?3.2:1.4));const Bv=sm(k.brace);
  const bladeT=Math.max(sm((k.t-1.4)/1.2)*.35,Bv);k.blade+=(bladeT-k.blade)*Math.min(1,dt*4);const ex=k.blade;
  const kh=M_.tmp.set(0,0,0).applyMatrix4(b.head.matrixWorld);let ak=Math.atan2(kh.x-k.mpos[0],kh.z-k.mpos[1])-k.mhead;ak=cl(Math.atan2(Math.sin(ak),Math.cos(ak)),-.8,.8);
  const breath=Math.sin(tt*.9);
  M_.mgrp.position.set(k.mpos[0]+Math.sin(k.mhead)*-3.5*Bv,-15-2.4*Bv+.3*breath,k.mpos[1]+Math.cos(k.mhead)*-3.5*Bv);M_.mgrp.rotation.y=k.mhead;
  mb.pelvis.rotation.set(.04*Bv,.15*ak,0);mb.torso.rotation.set(.05+.12*Bv+.015*breath,.35*ak+.04*Math.sin(tt*.37),.02*Math.sin(tt*.41));mb.chest.rotation.set(.02*breath,.3*ak,0);
  mb.head.rotation.set(-.05+.03*Math.sin(tt*.6)+.06*Bv,.2*ak+.03*Math.sin(tt*.83),0);
  for(const s of[1,-1]){const S=s>0?"L":"R";
   mb["shoulder"+S].rotation.set(0,0,s*-.03*Bv);
   mb["upArm"+S].rotation.set(-.5-.3*Bv+.03*Math.sin(tt*.7+s),s*-.08,s*(.14+.1*Bv));
   mb["foreArm"+S].rotation.set(-1.0-.3*Bv+.02*Math.sin(tt*1.1+s),0,0);mb["hand"+S].rotation.set(.2+.1*Bv,0,0);
   mb["blade"+S].position.y=-5-12*(ex-.3);
   const back_=s<0;mb["thigh"+S].rotation.set(back_?.36*Bv:-.2*Bv,0,s*.04);mb["shin"+S].rotation.x=(back_?.22:.34)*Bv+.02;mb["foot"+S].rotation.x=-(back_?.5:.14)*Bv}
  M_.scene.updateMatrixWorld(true);
  while(k.sched.length&&k.sched[0].at<=k.t)k.sched.shift().fn();
  if(Math.floor(k.ph/Math.PI)>Math.floor(oph/Math.PI)&&w>.4){k.steps++;const S=(Math.floor(k.ph/Math.PI)%2)?"R":"L";const p=M_.tmp.set(0,0,0).applyMatrix4(b["thigh"+S].matrixWorld);
   splash(p.x,p.z,1);ripple(p.x,p.z,0,150);ripple(p.x,p.z,.45,120);ripple(p.x,p.z,.9,95);if(!RM)shake=Math.min(1.4,shake+1)}
  /* mech brace step: heavy splash, ripples, a jolt */
  if(!k.bstep&&k.brace>.55){k.bstep=true;const p=M_.tmp.set(0,0,0).applyMatrix4(mb.footR.matrixWorld);splash(p.x,p.z,.6);ripple(p.x,p.z,0,70,6);ripple(p.x,p.z,.35,55,6);if(!RM)shake=Math.min(1.4,shake+.75)}
  if(k.t>k.nextRip){k.nextRip=k.t+1.6+rnd()*.8;for(const S of["L","R"]){const p=M_.tmp.set(0,0,0).applyMatrix4(mb["shin"+S].matrixWorld);ripple(p.x,p.z,rnd()*.3,34,5)}}
  const fp=[b.thighL,b.thighR,b.hips,mb.shinL,mb.shinR];for(let i=0;i<5;i++){const p=M_.tmp.set(0,0,0).applyMatrix4(fp[i].matrixWorld),f=M_.foams[i],sc=(i<2?15:i<3?24:6.5)*(1+.08*Math.sin(tt*2.3+i*2));f.position.set(p.x,.6,p.z);f.scale.set(sc,1,sc*(i===2?1.3:1));f.rotation.y=i<3?k.head:k.mhead}
  for(const S of["L","R"]){const p=M_.tmp.set(0,0,0).applyMatrix4(b["finger"+S].matrixWorld);if(p.y<5&&rnd()<.5)spawn(p.x+(rnd()-.5)*8,1,p.z+(rnd()-.5)*8,(rnd()-.5)*4,5+rnd()*9,(rnd()-.5)*4,1.6,2+rnd()*2,1,.55,9.8)}
  if(w>.3&&rnd()<.45){const p=M_.tmp.set(0,0,0).applyMatrix4(b.hips.matrixWorld);spawn(p.x+(rnd()-.5)*30,1,p.z+(rnd()-.5)*30,(rnd()-.5)*3,1+rnd(),(rnd()-.5)*3,2.4,10,26,.16,0)}
  /* reactor steam from the back vents */
  if(!RM&&rnd()<.4+.4*Bv){const p=M_.tmp.set((rnd()-.5)*9,4.5,-11.5).applyMatrix4(mb.chest.matrixWorld);spawn(p.x,p.y,p.z,(rnd()-.5)*2,4+rnd()*3,(rnd()-.5)*2,2.6+rnd(),2.5,13,.2,0)}
  const P=M_.pa;let n=0;for(let i=0;i<P.n;i++){P.life[i]+=dt;const L=P.life[i]/P.max[i];if(L>=1)continue;P.v[i*3+1]-=P.g[i]*dt;P.p[i*3]+=P.v[i*3]*dt;P.p[i*3+1]+=P.v[i*3+1]*dt;P.p[i*3+2]+=P.v[i*3+2]*dt;
   if(P.g[i]===0){P.v[i*3]*=1-dt*.9;P.v[i*3+2]*=1-dt*.9}if(P.p[i*3+1]<0&&P.g[i]>0)continue;
   M_.pPos[n*3]=P.p[i*3];M_.pPos[n*3+1]=P.p[i*3+1];M_.pPos[n*3+2]=P.p[i*3+2];M_.pSize[n]=lerp(P.s0[i],P.s1[i],L);M_.pA[n]=P.a0[i]*(1-L)*Math.min(1,P.life[i]*8);n++}
  let j=0;for(let i=0;i<P.n;i++){if(P.life[i]<P.max[i]&&!(P.p[i*3+1]<0&&P.g[i]>0)){if(i!==j){for(const a of["p","v"])for(let q=0;q<3;q++)P[a][j*3+q]=P[a][i*3+q];for(const a of["life","max","s0","s1","a0","g"])P[a][j]=P[a][i]}j++}}P.n=j;
  M_.pg.setDrawRange(0,n);for(const a of["position","aSize","aAlpha"])M_.pg.attributes[a].needsUpdate=true;
  for(const r of M_.rings){if(r.t===-1&&!r.m.visible)continue;r.t+=dt;if(r.t<0){r.m.visible=false;continue}const L=r.t/r.d;if(L>=1){r.t=-1;r.m.visible=false;continue}r.m.visible=true;const rad=lerp(r.r0,r.r1,1-Math.pow(1-L,2));r.m.scale.set(rad,1,rad);r.m.position.set(r.x,.4,r.z);
   const lum=.22+Math.min(1,F)*.95;r.m.material.color.setRGB(.62*lum,.7*lum,.8*lum,T.LinearSRGBColorSpace);r.m.material.opacity=.55*(1-L)}
  const Fl=Math.min(1.25,F),heat=.25+ex*1.1+Bv*1.4+.15*Math.sin(tt*13)*Bv;
  const hp=M_.hPos;M_.anchors.forEach((a,i)=>{const p=M_.tmp.copy(a.o).applyMatrix4(a.b.matrixWorld);hp[i*3]=p.x;hp[i*3+1]=p.y;hp[i*3+2]=p.z;const pulse=.6+.4*Math.sin(tt*1.7+i);
   M_.hSize[i]=a.kind===2?a.size*(.35+R):a.kind===6?a.size*(1+.04*Math.sin(tt*7)):a.size;
   M_.hA[i]=a.kind===3?(.2+.12*pulse+R*.7+Fl*.12):a.kind===2?(.12+R*.95):a.kind===4?.9:a.kind===5?(.45+.15*pulse):a.kind===6?.95:Math.min(1,heat*.45)});
  for(const a of["position","aSize","aAlpha"])M_.hg.attributes[a].needsUpdate=true;
  /* lightning-driven light: key + rim from the bolt BEHIND the kaiju; between flashes only the teal mouth/throat/gill glow survives */
  U.t.value=tt;U.roar.value=R;U.eye.value=.75+.25*Math.sin(tt*1.7)+R*1.2+Fl*.4;U.rimK.value=.02+Fl*1.7;U.rimM.value=.05+Fl*1.3;U.self.value=.1+Fl*.22;
  U.mR.value=1.1+.15*Math.sin(tt*2.3);U.mV.value=1.5+.1*Math.sin(tt*5.3);U.mB.value=heat;U.mL.value=1.7;
  M_.key.intensity=Fl*.9;M_.key.position.set(lightPos[0],150,lightPos[2]);/* low and behind: lights the far side and edges, not the front */M_.key.target.position.set(k.pos[0],40,k.pos[1]);M_.key.target.updateMatrixWorld();
  const op=sm(k.t/.45)*(1-sm((k.t-(k.dur-2.6))/2.6));U.fade.value=(1-op)*.92;U.fadeM.value=(1-op)*.92;U.beam.value=.11*op;glc.style.opacity=op.toFixed(3);
  U.uZ.value=k.pos[1]+12;
  /* screen box of the mech, so the 2D knee-tower window lights never draw over it */
  {const top=proj(cam,k.mpos[0],56,k.mpos[1]),ty=top[1],bot=proj(cam,k.mpos[0],0,k.mpos[1]),by=bot[1],cx=bot[0],hw=26/bot[2]*cam.f;k.mbox=[cx-hw,ty,cx+hw,by]}
  if(k.t>=k.dur){K=null;glc.style.opacity=0;if(G3.r)G3.r.clear();ev(0,"end")}}
 function renderGL(){const M_=G3.model,r=G3.r,c3=M_.cam3,T=G3.T;if(!r)return;
  if(Math.abs(c3.fov-cam.fov)>1e-4||Math.abs(c3.aspect-W/H)>1e-4){c3.fov=cam.fov;c3.aspect=W/H;c3.updateProjectionMatrix()}
  c3.position.set(cam.x,cam.y,cam.z);c3.rotation.set(cam.pitch,cam.yaw,0);c3.updateMatrixWorld();
  const fc=fogC(Math.min(1,F));M_.scene.fog.color.setRGB(fc[0]/255,fc[1]/255,fc[2]/255,T.LinearSRGBColorSpace);M_.pU.uFogC.value.copy(M_.scene.fog.color);
  const bc=bldC(Math.min(1,F));M_.bm.color.setRGB(bc[0]/255,bc[1]/255,bc[2]/255,T.LinearSRGBColorSpace);M_.pU.uLit.value=.28+Math.min(1,F)*1.05;
  M_.pU.uScale.value=r.getPixelRatio()*cam.f;
  const d=M_.tmp2.set(lightPos[0]-K.pos[0],lightPos[1]-40,lightPos[2]-K.pos[1]).normalize().transformDirection(c3.matrixWorldInverse);M_.U.rimDir.value.copy(d);
  r.render(M_.scene,c3);M_.info={calls:r.info.render.calls,tris:r.info.render.triangles,programs:r.info.programs?r.info.programs.length:0}}
 /* ---------- 2D caches ---------- */
 const mkC=(w,h,d)=>{const c=document.createElement("canvas");c.width=Math.max(1,Math.ceil(w*d));c.height=Math.max(1,Math.ceil(h*d));const x=c.getContext("2d");x.setTransform(d,0,0,d,0,0);return[c,x]};
 function farLayer(lit){const Fv=lit?1:0,[c,x]=mkC(W+2*M,H,dB),fc=fogC(Fv),bc=bldC(Fv),B_=CITY.bridge,WC=CITY.WIN.map(v=>v);const items=CITY.far.map(b=>({z:b.z,b}));items.push({z:B_.z,bridge:1});items.sort((a,b)=>a.z-b.z);
  const wins=WC.map(()=>[]);
  for(const it of items){if(it.bridge){drawBridge(x,cc,fc,bc);continue}const b=it.b,d=-b.z,fa=fogAmt(d,b.h*.5);x.beginPath();boxPath(x,cc,b);x.fillStyle=css(mixc(bc,fc,fa));x.fill();
   if(b.spire){const p=proj(cc,b.x,b.h,b.z);const q=proj(cc,b.x,b.h+b.spire,b.z);x.strokeStyle=css(mixc(bc,fc,fa*.95));x.lineWidth=1;x.beginPath();x.moveTo(p[0],p[1]);x.lineTo(q[0],q[1]);x.stroke()}
   const al=cl(1-fa*.62,.3,1),s=Math.max(1,1.8*cc.f/d);for(const w_ of b.win){const p=proj(cc,b.x-b.w/2+w_[0]*b.w,w_[1]*b.h,b.z+b.d/2);wins[w_[2]].push([p[0],p[1],s,al])}}
  wins.forEach((L,ci)=>{for(const w_ of L){x.fillStyle=css(WC[ci],Math.min(1,w_[3]*1.05));x.fillRect(w_[0]-w_[2]/2,w_[1]-w_[2]*.6,w_[2],w_[2]*1.2)}});
  return c}
 function drawBridge(x,c,fc,bc){const B_=CITY.bridge,d=-B_.z,fa=fogAmt(d,60),colr=css(mixc(bc,fc,fa*.97)),z=B_.z;x.strokeStyle=colr;x.fillStyle=colr;
  const P=(X,Y)=>proj(c,X,Y,z).slice(0,2);let a=P(B_.x0,B_.deck),b=P(B_.x1,B_.deck),a2=P(B_.x0,B_.deck-7),b2=P(B_.x1,B_.deck-7);x.beginPath();x.moveTo(a[0],a[1]);x.lineTo(b[0],b[1]);x.lineTo(b2[0],b2[1]);x.lineTo(a2[0],a2[1]);x.fill();
  x.lineWidth=Math.max(1,3*c.f/d);for(const tx of B_.towers)for(const o of[-6,6]){const p=P(tx+o,0),q=P(tx+o*.6,B_.th);x.beginPath();x.moveTo(p[0],p[1]);x.lineTo(q[0],q[1]);x.stroke()}
  for(const tx of B_.towers)for(const hy of[B_.th-8,B_.deck+40]){const p=P(tx-7,hy),q=P(tx+7,hy);x.beginPath();x.moveTo(p[0],p[1]);x.lineTo(q[0],q[1]);x.stroke()}
  const T0=B_.towers[0],T1=B_.towers[1],cab=X=>{if(X<T0){const u=(X-B_.x0+200)/(T0-B_.x0+200);return B_.deck+8+(B_.th-B_.deck-8)*u*u}if(X>T1){const u=(B_.x1+200-X)/(B_.x1+200-T1);return B_.deck+8+(B_.th-B_.deck-8)*u*u}const u=(X-(T0+T1)/2)/((T1-T0)/2);return B_.deck+10+(B_.th-B_.deck-12)*u*u};
  x.lineWidth=1;x.beginPath();for(let X=B_.x0;X<=B_.x1;X+=20){const p=P(X,cab(X));X===B_.x0?x.moveTo(p[0],p[1]):x.lineTo(p[0],p[1])}x.stroke();
  x.globalAlpha=.5;x.beginPath();for(let X=B_.x0+20;X<B_.x1;X+=40){const p=P(X,cab(X)),q=P(X,B_.deck);x.moveTo(p[0],p[1]);x.lineTo(q[0],q[1])}x.stroke();x.globalAlpha=1;
  x.fillStyle="rgba(255,190,110,.55)";for(let X=B_.x0;X<=B_.x1;X+=34){const p=P(X,B_.deck+1);x.fillRect(p[0]-.6,p[1]-.6,1.2,1.2)}}
 function cloudLayer(lit){const w=W+2*M,h=Math.max(60,hor()+40),[c,x]=mkC(w,h,dB*.75),r=rng(lit?77:76),sc=Math.max(.6,W/1280);
  for(let i=0;i<110;i++){const cx=r()*w,cy=Math.pow(r(),1.5)*h*.92,rx=(70+r()*240)*sc,ry=rx*(.28+r()*.22);
   for(const ox of[-w,0,w]){const g=x.createRadialGradient(cx+ox,cy,0,cx+ox,cy,rx);if(lit){const a=.1+r()*.16;g.addColorStop(0,"rgba(175,190,235,"+a+")");g.addColorStop(.6,"rgba(120,140,195,"+a*.5+")");g.addColorStop(1,"rgba(90,110,170,0)")}
    else{const k=r(),a=.35+k*.35;g.addColorStop(0,"rgba("+(22+k*16|0)+","+(27+k*18|0)+","+(38+k*22|0)+","+a+")");g.addColorStop(1,"rgba(20,25,36,0)")}
    x.save();x.translate(cx+ox,cy);x.scale(1,ry/rx);x.translate(-cx-ox,-cy);x.fillStyle=g;x.fillRect(cx+ox-rx,cy-rx,rx*2,rx*2);x.restore()}}
  return c}
 function mistLayer(){const w=W+2*M,h=Math.max(40,H*.2),[c,x]=mkC(w,h,dB*.5),r=rng(31);for(let i=0;i<46;i++){const cx=r()*w,cy=h*(.3+r()*.5),rx=60+r()*200,ry=rx*.18;for(const ox of[-w,0,w]){const g=x.createRadialGradient(cx+ox,cy,0,cx+ox,cy,rx);g.addColorStop(0,"rgba(150,165,190,"+(.05+r()*.07)+")");g.addColorStop(1,"rgba(150,165,190,0)");x.save();x.translate(cx+ox,cy);x.scale(1,ry/rx);x.translate(-cx-ox,-cy);x.fillStyle=g;x.fillRect(cx+ox-rx,cy-rx,rx*2,rx*2);x.restore()}}return c}
 function sprite(rgb,sz){const[c,x]=mkC(sz,sz,1),g=x.createRadialGradient(sz/2,sz/2,0,sz/2,sz/2,sz/2);g.addColorStop(0,"rgba(255,255,255,1)");g.addColorStop(.12,"rgba("+rgb+",1)");g.addColorStop(.4,"rgba("+rgb+",.28)");g.addColorStop(1,"rgba("+rgb+",0)");x.fillStyle=g;x.fillRect(0,0,sz,sz);return c}
 const hor=()=>H/2+base.f*Math.tan(base.pitch);
 function buildCaches(){cc.f=base.f;cc.fov=base.fov;cc.pitch=base.pitch;cc.yaw=0;cc.x=0;cc.y=CAM_Y;cc.z=0;cc.cx=W/2+M;cc.cy=H/2;camPrep(cc);
  cache=farLayer(false);cacheLit=farLayer(true);clouds=cloudLayer(false);cloudsLit=cloudLayer(true);mist=mistLayer();beaconSpr=beaconSpr||sprite("255,40,30",32);cyanSpr=cyanSpr||sprite("90,255,240",64);
  refl=[];const r=rng(5);for(const b of CITY.far){const by=proj(cc,b.x,0,b.z)[1];for(const w_ of b.win){if(r()>.4)continue;const p=proj(cc,b.x-b.w/2+w_[0]*b.w,w_[1]*b.h,b.z+b.d/2);const ry=by+(by-p[1])*.9;if(ry>H)continue;refl.push([p[0],ry,1.5+r()*4,w_[2],r()*TAU,cl(1-fogAmt(-b.z,b.h*.5)*.8,.1,1)])}}}
 /* ---------- rain ---------- */
 let drops=[];function mkRain(){const n=Math.min(RM?260:720,Math.round(W*H/(RM?2600:1300)));drops=[];for(let i=0;i<n;i++){const z=Math.random();drops.push({x:Math.random()*W*1.2-W*.1,y:Math.random()*H,z,l:(8+z*26),v:(700+z*900)*(RM?.6:1)})}}
 /* ---------- resize ---------- */
 function resize(){const w=Math.max(1,host.clientWidth),h=Math.max(1,host.clientHeight);if(w===W&&h===H&&cache)return;W=w;H=h;const dpr=devicePixelRatio||1;/* integer-ratio backing stores (a 1.25x canvas shows a resampling grid) */dB=dpr/Math.max(1,Math.round(dpr/1.5));dF=dpr/Math.max(1,Math.round(dpr/2));
  canvas.width=Math.ceil(W*dB);canvas.height=Math.ceil(H*dB);fgc.width=Math.ceil(W*dF);fgc.height=Math.ceil(H*dF);
  const a=W/H;portrait=a<.9;base.fov=a>=1.25?15:a<=.62?22:lerp(22,15,(a-.62)/.63);base.f=(H/2)/Math.tan(base.fov*D2R/2);base.pitch=Math.atan(((a<1?.5:.47)*H-H/2)/base.f);M=Math.ceil(.11*base.f)+24;
  buildCaches();mkRain();if(G3&&G3.r)G3.r.setSize(W,H,false)}
 /* ---------- per-frame camera: tracking, handheld sway, footfall shake, roar push-in, slow dolly ---------- */
 let trk=0,dolly=0,push=0;const ZOOM=cl(+Q.get("sfzoom")||1,1,8);
 function camFrame(dt){let ty=0;if(K){const want=.55*Math.atan2(-K.pos[0],-K.pos[1])+.45*Math.atan2(-K.mpos[0],-K.mpos[1]);ty=ZOOM>1?want:cl(want*(portrait?.92:.4),-.09,.09)}trk+=(ty-trk)*Math.min(1,dt*(K?.7:.25));
  dolly+=((K?-28:0)-dolly)*Math.min(1,dt*.12);push+=((K?K.roar:0)-push)*Math.min(1,dt*.9);
  const sw=RM?0:1;let yaw=trk+sw*(.0007*SN(t*.31,1,0)+.0003*SN(t*1.1,3,0)),pitch=base.pitch+sw*(.0005*SN(t*.37,7,0)+.0002*SN(t*1.3,9,0));
  if(shake>0){yaw+=.0017*shake*Math.sin(t*31);pitch+=.0028*shake*Math.sin(t*27+1);shake*=Math.exp(-dt*3.2);if(shake<.01)shake=0}
  cam.fov=base.fov*(1-.15*push)/ZOOM;cam.f=(H/2)/Math.tan(cam.fov*D2R/2);cam.yaw=yaw;cam.pitch=pitch;cam.x=0;cam.y=CAM_Y;cam.z=dolly;cam.cx=W/2;cam.cy=H/2;camPrep(cam)}
 function cacheXf(ctx,d){const s=cam.f/base.f;ctx.setTransform(d*s,0,0,d*s,d*(W/2+cam.f*Math.tan(cam.yaw)-s*(M+W/2)),d*(H/2+cam.f*(Math.tan(cam.pitch)-Math.tan(base.pitch))-s*H/2))}
 /* ---------- draw: background 2D layer ---------- */
 function drawBolt(x,b,a,grow){if(a<.03)return;const pr=b.pts.map(p=>proj(cam,p[0],p[1],p[2]).slice(0,2));let n=pr.length;if(grow)n=Math.max(2,Math.round(n*cl(grow,0,1)));
  const line=(P,n_,w,c)=>{x.lineWidth=w;x.strokeStyle=c;x.beginPath();x.moveTo(P[0][0],P[0][1]);for(let i=1;i<n_;i++)x.lineTo(P[i][0],P[i][1]);x.stroke()};
  const A=Math.min(1,a);x.lineJoin="round";line(pr,n,7*b.w,"rgba(120,150,255,"+(.16*A)+")");line(pr,n,2.6*b.w,"rgba(190,210,255,"+(.5*A)+")");line(pr,n,1.1*b.w,"rgba(245,248,255,"+A+")");
  if(!grow||grow>.6)for(const br of b.br){const q=br.map(p=>proj(cam,p[0],p[1],p[2]).slice(0,2));line(q,q.length,3,"rgba(150,175,255,"+(.2*A)+")");line(q,q.length,.8,"rgba(230,238,255,"+(.75*A)+")")}}
 function drawBG(){const x=bx;x.setTransform(dB,0,0,dB,0,0);x.globalCompositeOperation="source-over";x.globalAlpha=1;const Fc=Math.min(1,F),fc=fogC(Fc);
  const wy=proj(cam,0,0,-7000)[1];
  let g=x.createLinearGradient(0,0,0,wy);g.addColorStop(0,css([5+14*Fc,7+18*Fc,12+30*Fc]));g.addColorStop(.6,css(mixc([10,13,20],fc,.55)));g.addColorStop(1,css(fc));x.fillStyle=g;x.fillRect(0,0,W,wy+1);
  /* clouds (infinitely far: full rotation parallax) */
  cacheXf(x,dB);const dr=(t*6)%(W+2*M);const cw=W+2*M,ch=clouds.height/(dB*.75);x.globalAlpha=.95;x.drawImage(clouds,-dr,0,cw,ch);x.drawImage(clouds,cw-dr,0,cw,ch);
  if(Fc>.01){x.globalAlpha=Fc*.85;x.globalCompositeOperation="lighter";x.drawImage(cloudsLit,-dr,0,cw,ch);x.drawImage(cloudsLit,cw-dr,0,cw,ch)}
  x.globalAlpha=1;x.globalCompositeOperation="source-over";x.setTransform(dB,0,0,dB,0,0);
  /* glow inside the clouds where the strongest bolt is */
  if(glow&&Fc>.02){const p=proj(cam,glow.pos[0],glow.pos[1],glow.pos[2]);const rg=x.createRadialGradient(p[0],p[1],0,p[0],p[1],W*.55);const tn=glow.tint||[175,195,255];rg.addColorStop(0,css(tn,.42*Fc));rg.addColorStop(1,css(tn,0));x.globalCompositeOperation="lighter";x.fillStyle=rg;x.fillRect(0,0,W,wy);x.globalCompositeOperation="source-over"}
  /* distant bolts sit behind the skyline */
  x.globalCompositeOperation="lighter";for(const s of strikes){const v=sval(s,t);for(const b of s.bolts)if(b.layer==="bg")drawBolt(x,b,v*1.4,b.grow?(t-s.t0)/b.grow:0)}x.globalCompositeOperation="source-over";
  /* harbor water */
  g=x.createLinearGradient(0,wy,0,H);g.addColorStop(0,css(mixc(fc,[8,11,17],.25)));g.addColorStop(.25,css([10+20*Fc,14+24*Fc,21+34*Fc]));g.addColorStop(1,css([4,6,10]));x.fillStyle=g;x.fillRect(0,wy,W,H-wy);
  if(Fc>.02){g=x.createLinearGradient(0,wy,0,wy+(H-wy)*.6);g.addColorStop(0,"rgba(120,140,190,"+(.32*Fc)+")");g.addColorStop(1,"rgba(120,140,190,0)");x.globalCompositeOperation="lighter";x.fillStyle=g;x.fillRect(0,wy,W,H-wy);x.globalCompositeOperation="source-over"}
  /* far city: dark cache + flash-lit cache blended by F */
  cacheXf(x,dB);x.drawImage(cache,0,0,W+2*M,H);if(Fc>.005){x.globalAlpha=Fc;x.drawImage(cacheLit,0,0,W+2*M,H);x.globalAlpha=1}
  /* light reflections shimmering on the flood water */
  for(let ci=0;ci<CITY.WIN.length;ci++){x.fillStyle=css(CITY.WIN[ci],.26);for(const r of refl){if(r[3]!==ci)continue;const o=Math.sin(t*2.3+r[4])*1.6;x.globalAlpha=r[5]*(.55+.45*Math.sin(t*3.7+r[4]*2));x.fillRect(r[0]+o-r[2]/2,r[1],r[2],1)}}x.globalAlpha=1;
  x.setTransform(dB,0,0,dB,0,0);
  /* blackout district (event 5) */
  if(E&&E.n===5&&E.t>1.5){const out=E.t<6.8?1:E.t<7.8?(Math.sin(E.t*40)>0?1:0):0;if(out){const bc=bldC(Fc);for(const b of E.d.dist){const d=-b.z,fa=fogAmt(d,b.h*.5),sz=Math.max(1.2,1.7*cam.f/d)+1;x.fillStyle=css(mixc(bc,fc,fa));for(const w_ of b.win){const p=proj(cam,b.x-b.w/2+w_[0]*b.w,w_[1]*b.h,b.z+b.d/2);x.fillRect(p[0]-sz/2,p[1]-sz*.65,sz,sz*1.3)}}}}
  if(E&&E.n===5){x.globalCompositeOperation="lighter";const p=proj(cam,...E.d.a);for(const a of E.d.arcs){const d=E.t-a.at;if(d<0||d>.16)continue;const k=1-d/.16;x.globalAlpha=k;x.drawImage(cyanSpr,p[0]-60,p[1]-60,120,120);x.globalAlpha=1;const s0=x.strokeStyle;drawBoltCyan(x,a.b,k)}
   if(E.t<1.6){const k=Math.max(0,1-E.t/1.6)*.5;const R=W*.12,rg=x.createRadialGradient(p[0],p[1],0,p[0],p[1],R);rg.addColorStop(0,"rgba(80,255,230,"+k*.45+")");rg.addColorStop(1,"rgba(80,255,230,0)");x.fillStyle=rg;x.fillRect(p[0]-R,p[1]-R,R*2,R*2)}x.globalCompositeOperation="source-over"}
  /* bridge traffic */
  const B_=CITY.bridge;x.globalCompositeOperation="lighter";for(let i=0;i<10;i++){const dir=i%2?1:-1,X=((i*397+t*(22+i*3)*dir)%(B_.x1-B_.x0)+(B_.x1-B_.x0))%(B_.x1-B_.x0)+B_.x0;const p=proj(cam,X,B_.deck+2,B_.z);x.fillStyle=dir>0?"rgba(255,240,210,.7)":"rgba(255,60,50,.6)";x.fillRect(p[0]-1,p[1]-.8,2,1.6)}x.globalCompositeOperation="source-over";
  /* mid-ground fog band and drifting mist */
  const hy=proj(cam,0,CAM_Y,-9000)[1];g=x.createLinearGradient(0,hy-H*.1,0,hy+H*.09);g.addColorStop(0,css(fc,0));g.addColorStop(.5,css(fc,.32));g.addColorStop(.8,css(fc,.16));g.addColorStop(1,css(fc,0));x.fillStyle=g;x.fillRect(0,hy-H*.1,W,H*.19);
  cacheXf(x,dB);const md=(t*14)%(W+2*M),mh=mist.height/(dB*.5);x.globalAlpha=Math.min(1,.55+Fc*.35+(K?.4*sm(K.t/1.5)*(1-sm((K.t-(K.dur-2.5))/2.5)):0));x.drawImage(mist,-md,hy-mh*.6,cw,mh);x.drawImage(mist,cw-md,hy-mh*.6,cw,mh);x.globalAlpha=1;x.setTransform(dB,0,0,dB,0,0);
  /* knee-height towers around the creature's path */
  const bc=bldC(Fc),kz=K?K.pos[1]+12:1e9;
  for(const b of CITY.knee){const d=-(b.z-cam.z),cs=css(mixc(bc,fc,fogAmt(d,b.h*.5)));x.beginPath();boxPath(x,cam,b);x.fillStyle=cs;x.fill();
   if(b.tank){const tx=b.x-b.w/2+b.tank[0]*b.w,p=proj(cam,tx-2.5,b.h,b.z),q=proj(cam,tx+2.5,b.h+b.tank[1],b.z);x.fillRect(p[0],q[1],q[0]-p[0],p[1]-q[1])}
   if(b.mast){const p=proj(cam,b.x,b.h,b.z),q=proj(cam,b.x,b.h+b.mast,b.z);x.strokeStyle=cs;x.lineWidth=1;x.beginPath();x.moveTo(p[0],p[1]);x.lineTo(q[0],q[1]);x.stroke()}}
  for(const b of CITY.knee)if(!(K&&b.z>kz)&&!inMech(b))kneeLights(x,b);
  for(const b of CITY.far)if(b.beacon)beacon(x,b.x,b.h+b.spire+2,b.z,b.ph,-b.z);
  for(const tx of B_.towers)beacon(x,tx,B_.th+3,B_.z,tx*.01,2300);
  if(E&&E.n===3)heli(x);
  if(E&&E.n===1&&E.t<1){const p=proj(cam,...E.d.hit);x.globalCompositeOperation="lighter";for(const s of E.d.sp){const r=s[1]*E.t*(.6+s[2]);x.fillStyle="rgba(255,230,180,"+(1-E.t)+")";x.fillRect(p[0]+Math.cos(s[0])*r*.3,p[1]+Math.sin(s[0])*r*.3+E.t*E.t*30,1.5,1.5)}x.globalCompositeOperation="source-over"}
  /* rain dimpling the water */
  x.fillStyle="rgba(170,190,220,.16)";for(let i=0;i<70;i++){const yy=wy+(H-wy)*(.25+Math.random()*.75);x.fillRect(Math.random()*W,yy,1+Math.random()*2.5*(yy/H),1)}}
 function drawBoltCyan(x,b,k){const pr=b.pts.map(p=>proj(cam,p[0],p[1],p[2]).slice(0,2));x.lineWidth=2.4;x.strokeStyle="rgba(120,255,240,"+k*.5+")";x.beginPath();pr.forEach((p,i)=>i?x.lineTo(p[0],p[1]):x.moveTo(p[0],p[1]));x.stroke();x.lineWidth=1;x.strokeStyle="rgba(235,255,255,"+k+")";x.stroke()}
 function beacon(x,X,Y,Z,ph,d){const on=((t+ph)%1.5)/1.5;const k=on<.12?Math.sin(on/.12*Math.PI):0;const p=proj(cam,X,Y,Z);const s=cl(5200/d,5,18);x.globalCompositeOperation="lighter";x.globalAlpha=.25+k*.75;x.drawImage(beaconSpr,p[0]-s/2,p[1]-s/2,s,s);x.globalAlpha=1;x.globalCompositeOperation="source-over"}
 function inMech(b){const m=K&&K.mbox;if(!m)return false;const p=proj(cam,b.x,b.h*.5,b.z+b.d/2);return p[0]>m[0]-8&&p[0]<m[2]+8&&p[1]>m[1]-8}
 function kneeLights(x,b){const d=-(b.z-cam.z),fa=fogAmt(d,b.h*.5),s=Math.max(1,1.6*cam.f/d),Fc=Math.min(1,F);
  /* floor bands (wet glass catches the flash) */x.strokeStyle="rgba("+(70+90*Fc|0)+","+(84+100*Fc|0)+","+(108+120*Fc|0)+","+(.12+.22*Fc)*(1-fa*.7)+")";x.lineWidth=1;x.beginPath();for(let i=1;i<b.fl;i++){const y=i/b.fl*b.h,p=proj(cam,b.x-b.w/2,y,b.z+b.d/2),q=proj(cam,b.x+b.w/2,y,b.z+b.d/2);x.moveTo(p[0],p[1]);x.lineTo(q[0],q[1])}x.stroke();
  if(b.mast)beacon(x,b.x,b.h+b.mast,b.z,b.ph+.4,d);for(const w_ of b.win){const p=proj(cam,b.x-b.w/2+w_[0]*b.w,w_[1]*b.h,b.z+b.d/2);x.fillStyle=css(CITY.WIN[w_[2]],cl(1-fa,.15,1)*.85);x.fillRect(p[0]-s/2,p[1]-s*.6,s,s*1.2)}if(b.beacon)beacon(x,b.x,b.h+1.5,b.z,b.ph,d)}
 function heli(x){const d=E.d,u=E.t/E.dur,X=lerp(d.x0,d.x1,u),Y=96+Math.sin(E.t*.8)*4,Z=d.z,p=proj(cam,X,Y,Z).slice(0,2),sx=X+55*Math.sin(E.t*.55)-25,sz=Z-160+110*Math.sin(E.t*.37),s=proj(cam,sx,0,sz).slice(0,2),dd=-(sz-cam.z),rx=24*cam.f/dd,ry=rx*CAM_Y/dd*1.6+rx*.08;
  const fade=Math.min(1,E.t/1.2,(E.dur-E.t)/1.2);x.globalCompositeOperation="lighter";const g=x.createLinearGradient(p[0],p[1],s[0],s[1]);g.addColorStop(0,"rgba(220,230,255,"+.32*fade+")");g.addColorStop(1,"rgba(200,215,255,"+.1*fade+")");x.fillStyle=g;
  x.beginPath();x.moveTo(p[0]-1,p[1]);x.lineTo(s[0]-rx,s[1]);x.lineTo(s[0]+rx,s[1]);x.lineTo(p[0]+1,p[1]);x.fill();
  const rg=x.createRadialGradient(s[0],s[1],0,s[0],s[1],rx);rg.addColorStop(0,"rgba(230,238,255,"+.5*fade+")");rg.addColorStop(1,"rgba(200,215,255,0)");x.save();x.translate(s[0],s[1]);x.scale(1,ry/rx);x.translate(-s[0],-s[1]);x.fillStyle=rg;x.fillRect(s[0]-rx,s[1]-rx,rx*2,rx*2);x.restore();
  x.strokeStyle="rgba(230,240,255,"+.5*fade+")";x.lineWidth=1;x.beginPath();for(let i=0;i<26;i++){const k=Math.random(),q=Math.random()-.5,ax=lerp(p[0],s[0]+q*2*rx,k),ay=lerp(p[1],s[1],k);x.moveTo(ax,ay);x.lineTo(ax-1.5,ay-7)}x.stroke();x.globalCompositeOperation="source-over";
  const sc=cam.f/(-(Z-cam.z));x.fillStyle="rgba(6,8,12,"+fade+")";x.beginPath();x.ellipse(p[0],p[1],6*sc,2.4*sc,0,0,TAU);x.fill();x.fillRect(p[0],p[1]-.6*sc,9*sc,1.1*sc);x.fillRect(p[0]-7*sc,p[1]-3.2*sc,14*sc,.5*sc);
  x.globalCompositeOperation="lighter";const bl=(t*1.2)%1<.08;x.fillStyle="rgba(255,50,40,.9)";x.fillRect(p[0]-5*sc,p[1],1.6,1.6);x.fillStyle="rgba(60,255,120,.9)";x.fillRect(p[0]+4*sc,p[1],1.6,1.6);if(bl){x.globalAlpha=fade;x.drawImage(beaconSpr,p[0]+7*sc-6,p[1]-6,12,12);x.globalAlpha=1}x.globalCompositeOperation="source-over"}
 /* ---------- draw: foreground 2D layer (tower, rain, near lightning, flash) ---------- */
 let headScr=null;
 function drawFG(dt){const x=fx;x.setTransform(dF,0,0,dF,0,0);x.clearRect(0,0,W,H);const Fc=Math.min(1,F);
  if(K){const kz=K.pos[1]+12;for(const b of CITY.knee)if(b.z>kz&&!inMech(b))kneeLights(x,b)}
  x.globalCompositeOperation="lighter";for(const s of strikes){const v=sval(s,t);for(const b of s.bolts)if(b.layer==="fg")drawBolt(x,b,v*1.4,0)}x.globalCompositeOperation="source-over";
  /* foreground tower on the left and a rooftop parapet */
  const s=cam.f/base.f,ox=cam.f*Math.tan(cam.yaw),oy=cam.f*(Math.tan(cam.pitch)-Math.tan(base.pitch));x.setTransform(dF*s,0,0,dF*s,dF*(W/2+ox-s*W/2),dF*(H/2+oy-s*H/2));
  const xT=W*(portrait?.11:.145),sb=H*.3;x.fillStyle="#040508";x.beginPath();x.moveTo(-M-40,-60);x.lineTo(xT+14,-60);x.lineTo(xT+14,sb);x.lineTo(xT,sb+6);x.lineTo(xT,H+60);x.lineTo(-M-40,H+60);x.fill();
  for(let Y=sb+8;Y<H;Y+=H*.075){x.fillStyle="rgba(14,17,24,.9)";x.fillRect(-M,Y,xT+M,H*.012)}x.strokeStyle="rgba(46,56,74,.28)";x.lineWidth=1;x.beginPath();for(let X=xT-18;X>-M;X-=24){x.moveTo(X,sb+8);x.lineTo(X,H)}x.stroke();{const gg=x.createLinearGradient(-M,0,xT,0);gg.addColorStop(0,"rgba(60,72,96,0)");gg.addColorStop(.8,"rgba(60,72,96,.06)");gg.addColorStop(1,"rgba(90,104,130,.12)");x.fillStyle=gg;x.fillRect(-M,sb+6,xT+M,H)}
  x.fillStyle="rgba(255,176,104,.07)";for(let i=0;i<9;i++){const X=xT-18-24*((i*7)%6+1),Y=sb+8+H*.075*((i*5)%8);x.fillRect(X-22,Y+2,22,H*.075-4)}
  if(Fc>.01){x.fillStyle="rgba(150,170,220,"+(.07*Fc)+")";x.fillRect(-M,sb+6,xT+M,H);x.strokeStyle="rgba(200,215,255,"+(.85*Fc)+")";x.lineWidth=2;x.beginPath();x.moveTo(xT+14,-60);x.lineTo(xT+14,sb);x.moveTo(xT,sb+6);x.lineTo(xT,H);x.stroke()}
  {const on=(t%2)/2,k=on<.1?Math.sin(on/.1*Math.PI):0;x.globalCompositeOperation="lighter";x.globalAlpha=.3+.7*k;x.drawImage(beaconSpr,xT+7-9,sb-9,18,18);x.globalAlpha=1;x.globalCompositeOperation="source-over"}
  const py=H*.94;x.fillStyle="#030406";x.fillRect(-M,py,W+2*M,H-py+60);x.strokeStyle="rgba(60,72,92,.7)";x.lineWidth=1.4;x.beginPath();x.moveTo(-M,py-14);x.lineTo(W+M,py-14);for(let X=-M;X<W+M;X+=46){x.moveTo(X,py-14);x.lineTo(X,py)}x.stroke();
  if(Fc>.01){x.strokeStyle="rgba(210,222,255,"+(.7*Fc)+")";x.beginPath();x.moveTo(-M,py-14.5);x.lineTo(W+M,py-14.5);x.stroke()}
  x.setTransform(dF,0,0,dF,0,0);
  /* rain: two depth layers, brightened by the flash, pushed away from the kaiju's head when it roars */
  const slant=.17,push_=K&&K.roar>.05&&headScr?K.roar:0,R_=Math.min(W,H)*.22;
  for(let layer=0;layer<2;layer++){x.strokeStyle=layer?"rgba(190,205,230,"+(.3+Fc*.45)+")":"rgba(160,176,205,"+(.17+Fc*.3)+")";x.lineWidth=layer?1.2:.8;x.beginPath();
   for(const d of drops){if((d.z>.55)!==!!layer)continue;d.y+=d.v*dt;d.x+=d.v*dt*slant;if(d.y>H+30){d.y=-d.l-Math.random()*40;d.x=Math.random()*W*1.2-W*.1}if(d.x>W+20)d.x-=W*1.2;
    let X=d.x,Y=d.y;if(push_){const dx=X-headScr[0],dy=Y-headScr[1],dd=Math.hypot(dx,dy);if(dd<R_){const k=(1-dd/R_)**2*push_*R_*.55/(dd||1);X+=dx*k;Y+=dy*k}}
    x.moveTo(X,Y);x.lineTo(X-d.l*slant,Y-d.l)}x.stroke()}
  x.fillStyle="rgba(190,205,230,.22)";for(let i=0;i<34;i++)x.fillRect(Math.random()*W,H*.94-14-Math.random()*3,2+Math.random()*3,1);
  if(Fc>.01){x.globalCompositeOperation="lighter";x.fillStyle="rgba(150,170,220,"+(.1*Fc)+")";x.fillRect(0,0,W,H);x.globalCompositeOperation="source-over"}}
 /* ---------- frame ---------- */
 function frame(now){raf=0;if(!running)return;const dt=Math.min(.05,last?(now-last)/1000:.016);last=now;t+=dt;fpsAcc+=dt;fpsN++;if(fpsAcc>.5){fps=Math.round(fpsN/fpsAcc);fpsAcc=0;fpsN=0}
  try{
  /* ambient storm cycle */
  if(t>nextAmb){nextAmb=t+2.5+rnd()*5;if(!K)mkStrike(t,[[0,.14+rnd()*.2,.12,1],[.15,.1+rnd()*.15,.1,1]],{pos:[(rnd()-.5)*3000,900+rnd()*400,-4000-rnd()*2500]})}
  if(auto&&!E&&!K&&!pendingKaiju&&t>nextMajor){nextMajor=t+9+rnd()*7;strike(rnd()<.2&&t-lastKaiju>30?0:1+((rnd()*5)|0))}
  if(E){E.t+=dt;if(E.t>E.dur){ev(E.n,"end");E=null}}
  F=0;let best=0;glow=null;for(let i=strikes.length-1;i>=0;i--){const s=strikes[i];if(t>s.end){strikes.splice(i,1);continue}const v=sval(s,t);F+=v;if(v>best){best=v;glow=s}}
  Fraw=F;F=Math.min(1.4,F);if(glow&&best>.15)lightPos=glow.pos;
  camFrame(dt);
  if(K&&G3&&G3.model){kaijuFrame(dt);if(K){renderGL();const hp=G3.model.tmp.set(0,0,0).applyMatrix4(G3.model.g.bone.head.matrixWorld);headScr=proj(cam,hp.x,hp.y+6,hp.z).slice(0,2)}}else headScr=null;
  drawBG();drawFG(dt)}catch(e){console.error("stormfront frame:",e);}
  if(running&&!raf)raf=requestAnimationFrame(frame)}
 function start(){if(running||dead)return;running=true;resize();last=0;if(!ro&&typeof ResizeObserver!=="undefined"){ro=new ResizeObserver(()=>{if(running)resize()});ro.observe(host)}raf=requestAnimationFrame(frame)}
 function stop(){running=false;if(raf){cancelAnimationFrame(raf);raf=0}if(K){K=null;ev(0,"end")}E=null;strikes.length=0;F=0;shake=0;releaseGL()}
 function destroy(){stop();dead=true;if(ro){ro.disconnect();ro=null}glc.remove();fgc.remove();if(G3&&G3.model){const m=G3.model;for(const s of m.meshes){s.geometry.dispose();s.material.dispose()}m.pg.dispose();m.hg.dispose();m.pts.material.dispose();m.halo.material.dispose();m.bm.dispose();G3.model=null}}
 function stats(){const m=G3&&G3.model;return{fps,F:+F.toFixed(3),t:+t.toFixed(2),running,event:E?{n:E.n,name:EVENTS[E.n],t:+E.t.toFixed(2)}:null,
  kaiju:K?{t:+K.t.toFixed(2),dur:+K.dur.toFixed(2),roar:+K.roar.toFixed(2),walk:+K.w.toFixed(2),steps:K.steps,pos:K.pos.map(v=>Math.round(v)),brace:+K.brace.toFixed(2),blade:+K.blade.toFixed(2),mech:K.mpos.map(v=>Math.round(v)),mbox:K.mbox&&K.mbox.map(v=>Math.round(v)),opacity:+glc.style.opacity}:null,pending:pendingKaiju,
  creatureTris:m?m.g.trisAll:null,tris:m?m.tris:null,buildMs:m?m.buildMs:null,gl:m&&m.info?m.info:null,renderer:!!(G3&&G3.r),view:{W,H,fov:+base.fov.toFixed(2),portrait},layers:[...host.querySelectorAll("canvas")].map(c=>c.className)}}
 return{start,stop,strike,destroy,resize,stats,get running(){return running}}}

/* ===================================================================================================== */
/* Dashboard tab: mount(root,{RM}) -> {enter, leave, dbg} */
const CSS=".sf-wrap{position:absolute;inset:0;overflow:hidden;background:#05070b;color:#d8eef0;-webkit-tap-highlight-color:transparent}"+
".sf-l{position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none}.sf-gl{opacity:0}"+
".sf-ui{position:absolute;inset:0;pointer-events:none;transition:opacity .6s ease}.sf-wrap.cine .sf-ui{opacity:0}.sf-wrap.cine .sf-ui *{pointer-events:none!important}"+
".sf-top{position:absolute;left:max(14px,env(safe-area-inset-left,0px));top:10px;text-shadow:0 1px 10px rgba(0,0,0,.9)}"+
".sf-top small{display:block;font:600 10px/1.3 Inter,system-ui,sans-serif;letter-spacing:.2em;text-transform:uppercase;color:#7fe0d6;opacity:.9}"+
".sf-top b{display:block;font:700 italic 24px/1 'Barlow Condensed',Inter,sans-serif;letter-spacing:.16em;color:#e6f6f8;margin-top:2px}"+
".sf-top span{display:block;font:500 11px/1.35 Inter,system-ui,sans-serif;color:#93a9b8;margin-top:3px}"+
".sf-cap{position:absolute;left:50%;bottom:calc(66px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);white-space:nowrap;font:600 10.5px/1 Inter,system-ui,sans-serif;letter-spacing:.22em;text-transform:uppercase;color:#bff6ee;opacity:0;transition:opacity .9s ease;text-shadow:0 0 12px rgba(60,230,210,.5),0 1px 6px #000}.sf-cap.on{opacity:.95}"+
".sf-bar{position:absolute;left:50%;bottom:max(12px,env(safe-area-inset-bottom,0px));transform:translateX(-50%);display:flex;gap:8px;pointer-events:auto}"+
".sf-b{appearance:none;-webkit-appearance:none;border:1px solid rgba(127,232,222,.26);background:rgba(6,12,18,.6);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);color:#d6f5f1;font:600 12px/1 Inter,system-ui,sans-serif;padding:0 14px;height:38px;border-radius:999px;cursor:pointer;display:inline-flex;align-items:center;gap:6px;white-space:nowrap}"+
".sf-b:hover{border-color:rgba(127,232,222,.5)}.sf-b:focus-visible{outline:2px solid #7fe0d6;outline-offset:2px}.sf-b:disabled{opacity:.5;cursor:default}.sf-b svg{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}"+
".sf-pri{border-color:rgba(160,130,255,.5);background:linear-gradient(135deg,rgba(40,200,190,.24),rgba(130,90,255,.28));color:#fff}"+
".sf-hint{position:absolute;left:50%;bottom:calc(16px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);font:500 11px Inter,system-ui,sans-serif;color:rgba(200,225,230,.7);opacity:0;transition:opacity .8s;pointer-events:none}.sf-wrap.cine .sf-hint.on{opacity:1}"+
"@media (max-width:420px){.sf-b{padding:0 11px;font-size:11.5px}.sf-top b{font-size:21px}}";
export function mount(root,opt={}){const RM=!!opt.RM,Q=new URLSearchParams(location.search);
 if(!document.getElementById("sf-css")){const st=document.createElement("style");st.id="sf-css";st.textContent=CSS;document.head.appendChild(st)}
 root.innerHTML='<div class="sf-wrap" id="sfWrap"><canvas aria-hidden="true"></canvas><div class="sf-ui" id="sfUI">'+
  '<div class="sf-top"><small>Outer Harbor \u00b7 storm cell</small><b>STORMFRONT</b><span id="sfSt">Heavy rain \u00b7 harbor flooding \u00b7 auto storm cycle</span></div>'+
  '<div class="sf-cap" id="sfCap" role="status" aria-live="polite"></div>'+
  '<div class="sf-bar"><button class="sf-b" id="sfStrike" aria-label="Trigger a lightning event"><svg viewBox="0 0 24 24"><path d="M13 2 5 13.5h6L10 22l9-12.5h-6z"/></svg>Strike</button>'+
  '<button class="sf-b sf-pri" id="sfSum" aria-label="Harbour Standoff: strike event 0">Harbour Standoff</button>'+
  '<button class="sf-b" id="sfCine" aria-pressed="false" aria-label="Cinematic mode: hide all controls"><svg viewBox="0 0 24 24"><path d="M4 8V5h3M20 8V5h-3M4 16v3h3M20 16v3h-3"/></svg>Cinematic</button></div>'+
  '</div><div class="sf-hint" id="sfHint">Tap anywhere to bring the controls back</div></div>';
 const wrap=root.querySelector("#sfWrap"),cv=wrap.querySelector("canvas"),cap=root.querySelector("#sfCap"),sum=root.querySelector("#sfSum"),hint=root.querySelector("#sfHint");let on=false,capT=0,cine=false,dbgDone=false,hintT=0;
 const say=(txt)=>{cap.textContent=txt;cap.classList.add("on");clearTimeout(capT);capT=setTimeout(()=>cap.classList.remove("on"),3800)};
 const onEvent=(n,name,ph)=>{if(n===0){if(ph==="start"){sum.disabled=true;sum.textContent="Standoff in progress\u2026";say("Event 0 \u00b7 "+name)}else{sum.disabled=false;sum.textContent="Harbour Standoff";if(ph==="fail")say("Harbour Standoff needs WebGL \u00b7 3D layer unavailable")}}else if(ph==="start")say("Event "+n+" \u00b7 "+name)};
 const ss=createStormScreensaver(cv,{RM,onEvent});
 const setCine=v=>{cine=v;wrap.classList.toggle("cine",v);document.body.classList.toggle("sf-cine",v);root.querySelector("#sfCine").setAttribute("aria-pressed",v?"true":"false");clearTimeout(hintT);if(v){hint.classList.add("on");hintT=setTimeout(()=>hint.classList.remove("on"),2600)}};
 root.querySelector("#sfStrike").onclick=e=>{e.stopPropagation();ss.strike()};
 sum.onclick=e=>{e.stopPropagation();ss.strike(0)};
 root.querySelector("#sfCine").onclick=e=>{e.stopPropagation();setCine(true)};
 wrap.addEventListener("click",()=>{if(cine)setCine(false)});
 addEventListener("keydown",e=>{if(on&&cine&&e.key==="Escape")setCine(false)});
 document.addEventListener("visibilitychange",()=>{if(!on)return;if(document.visibilityState==="hidden")ss.stop();else ss.start()});
 function enter(){on=true;if(document.visibilityState!=="hidden")ss.start();
  if(!dbgDone){dbgDone=true;const q=(Q.get("sf")||"").toLowerCase(),n=["standoff","knifehead","gravemaw","kaiju","harbour","harbor"].includes(q)?0:Q.has("sfstrike")?+Q.get("sfstrike"):null;if(n!=null&&!isNaN(n))setTimeout(()=>{if(on)ss.strike(n)},900)}}
 function leave(){on=false;ss.stop();setCine(false);sum.disabled=false;sum.textContent="Harbour Standoff"}
 return{enter,leave,dbg:()=>ss.stats(),ss}}
