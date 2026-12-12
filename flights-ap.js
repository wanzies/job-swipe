/* Flights 3D: procedural airport around the real runways (Flights tab, flights3d.js).
   Runway ends, widths and the airport reference point come from OurAirports (public domain, https://ourairports.com/data/),
   trimmed into assets/flights/airports.json. Everything else (taxiways, apron, terminal, gates, jet bridges, tower,
   vehicles, lights) is generic procedural geometry laid out from those runways. It is not the real terminal layout.
   Frame: metres, x east, z south, y up, origin at the airport reference point at airport elevation. No storage, no network. */
const D2R=Math.PI/180,RE=6371008.8,cl=(v,a,b)=>v<a?a:v>b?b:v,lerp=(a,b,t)=>a+(b-a)*t;
/* tiny deterministic RNG so the same airport always looks the same */
function rng(seed){let s=0;for(const c of String(seed))s=(s*31+c.charCodeAt(0))>>>0;s=s||1;return()=>{s^=s<<13;s>>>=0;s^=s>>17;s^=s<<5;s>>>=0;return s/4294967296}}
/* curvature: same drop as the satellite tiles (d²/2R from the camera) so the airport sits on them */
const CURVE_V=`{vec4 cw=modelMatrix*vec4(transformed,1.);vec2 dd=cw.xz-cameraPosition.xz;transformed.y-=dot(dd,dd)/12742017.6;}
#include <project_vertex>`;
export function buildAirport(T,ap,o){
 const LITE=!!o.LITE,R=rng(ap.icao||ap.iata||"apt"),lat0=ap.lat,lon0=ap.lon,kx=RE*D2R*Math.cos(lat0*D2R),kz=RE*D2R;
 const P=(la,lo)=>[(lo-lon0)*kx,-(la-lat0)*kz];
 const root=new T.Group();root.name="airport";
 const disp=[],upd=[],spin=[];let asrB=null;const keep=x=>(disp.push(x),x);
 const nightU={value:0},timeU={value:0},prU={value:1},wetU={value:0},visU={value:1};
 function curve(m,key,fade){m.onBeforeCompile=s=>{s.vertexShader=s.vertexShader.replace("#include <project_vertex>",CURVE_V);
   if(fade){s.uniforms.fadeR=fade;s.vertexShader="varying vec3 vApW;\n"+s.vertexShader.replace("#include <worldpos_vertex>","#include <worldpos_vertex>\nvApW=(modelMatrix*vec4(transformed,1.)).xyz;");
    s.fragmentShader="varying vec3 vApW;uniform vec2 fadeR;\n"+s.fragmentShader.replace("#include <dithering_fragment>","#include <dithering_fragment>\ngl_FragColor.a*=1.-smoothstep(fadeR.x,fadeR.y,length(vApW.xz-cameraPosition.xz));")}
   if(m.userData.wet){s.uniforms.wet=wetU;s.fragmentShader="uniform float wet;\n"+s.fragmentShader.replace("#include <roughnessmap_fragment>","#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.12,wet);")}};
  m.customProgramCacheKey=()=>"ap-"+key;keep(m);return m}
 /* ---------- runways from the data ---------- */
 const rws=[];for(const r of ap.rw||[]){let a,b,len=r[3],W=Math.max(23,r[2]||45);
  if(r[4]!=null){a=P(r[4],r[5]);b=P(r[6],r[7]);const d=Math.hypot(b[0]-a[0],b[1]-a[1]);if(d<600)continue;len=d}
  else{const h=(r[8]||0)*D2R,ux=Math.sin(h),uz=-Math.cos(h);a=[-ux*len/2,-uz*len/2];b=[ux*len/2,uz*len/2]}
  const ux=(b[0]-a[0])/len,uz=(b[1]-a[1])/len;rws.push({le:r[0],he:r[1],W,len,a,b,c:[(a[0]+b[0])/2,(a[1]+b[1])/2],u:[ux,uz],hdg:(Math.atan2(ux,-uz)/D2R+360)%360})}
 if(!rws.length){const len=3200;rws.push({le:"09",he:"27",W:45,len,a:[-len/2,0],b:[len/2,0],c:[0,0],u:[1,0],hdg:90})}
 rws.sort((x,y)=>y.len-x.len);const M=rws[0];
 /* terminal side: towards the reference point, or between a pair of widely spaced parallel runways */
 const nrm=[-M.u[1],M.u[0]],dotn=(p,c=M.c)=>(p[0]-c[0])*nrm[0]+(p[1]-c[1])*nrm[1],dotu=(p,c=M.c)=>(p[0]-c[0])*M.u[0]+(p[1]-c[1])*M.u[1];
 let side=Math.sign(dotn([0,0]))||1,F=430;
 const par=rws.slice(1).filter(r=>Math.abs(((r.hdg-M.hdg+540)%180+180)%180-90)>80&&Math.abs(dotn(r.c))>900).sort((x,y)=>Math.abs(dotn(x.c))-Math.abs(dotn(y.c)))[0];
 if(par){side=Math.sign(dotn(par.c));F=cl(Math.abs(dotn(par.c))/2-40,400,900)}
 const TW=185;/* parallel taxiway offset */
 const TL=Math.round(cl(M.len*.38,LITE?380:420,LITE?640:980)),GAP=92,nG=Math.max(3,Math.floor((TL-40)/GAP));
 const alongC=cl(dotu([0,0]),-M.len*.2,M.len*.2)*.3;/* nudge the terminal towards the reference point */
 /* terminal frame: along = M.u, out = towards the runway (apron side), origin on the face line */
 const out=[-nrm[0]*side,-nrm[1]*side],TC=[M.c[0]+nrm[0]*side*F+M.u[0]*alongC,M.c[1]+nrm[1]*side*F+M.u[1]*alongC];
 const TP=(al,ou)=>[TC[0]+M.u[0]*al+out[0]*ou,TC[1]+M.u[1]*al+out[1]*ou];
 const hdgOf=(dx,dz)=>(Math.atan2(dx,-dz)/D2R+360)%360,yawOf=h=>-h*D2R;
 const faceYaw=yawOf(hdgOf(-out[0],-out[1]));/* an object yawed by this has its -Z (nose) pointing into the terminal */
 const outT=F-TW;/* face -> taxiway centreline */
 /* ---------- textures ---------- */
 const cvs=(w,h)=>{const c=document.createElement("canvas");c.width=w;c.height=h;return c};
 function tex(c,rep){const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=LITE?2:8;if(rep){t.wrapS=t.wrapT=T.RepeatWrapping}keep(t);return t}
 function speckle(g,w,h,n,a){for(let i=0;i<n;i++){const v=R();g.fillStyle=v<.5?`rgba(0,0,0,${a*R()})`:`rgba(255,255,255,${a*.6*R()})`;g.fillRect(R()*w,R()*h,1+R()*2,1+R()*2)}}
 function runwayTex(r){const cw=LITE?64:128,ch=LITE?2048:4096,c=cvs(cw,ch),g=c.getContext("2d"),W=r.W,L=r.len;
  g.fillStyle="#34363a";g.fillRect(0,0,cw,ch);speckle(g,cw,ch,LITE?9000:26000,.22);
  /* rubber deposits in the touchdown zones */
  const m=(x,y,w,h,col)=>{g.fillStyle=col;g.fillRect((x+W/2)/W*cw,ch-(y+h)/L*ch,w/W*cw,h/L*ch)};
  for(const e of[0,1])for(let i=0;i<40;i++){const y0=150+R()*700,len=40+R()*160,x=(R()-.5)*W*.35;const yy=e?L-y0-len:y0;m(x-3,yy,6,len,`rgba(10,10,10,${.12+R()*.16})`)}
  const sym=(y,h,x,w,col="#f2f2ee")=>{m(x,y,w,h,col);m(-x-w,y,w,h,col)};
  const ends=[[0,1],[L,-1]];
  for(const[y0,dir]of ends){const Y=v=>dir>0?y0+v:y0-v,box=(x,v,w,h,col)=>{const a=Y(v),b=Y(v+h);m(x,Math.min(a,b),w,Math.abs(b-a),col)};
   /* threshold piano keys */const nk=W>=58?8:W>=44?6:4,kw=1.8,sp=(W/2-3)/nk;for(let i=0;i<nk;i++){box(-W/2+3+i*sp,6,kw,30);box(W/2-3-i*sp-kw,6,kw,30)}
   box(-W/2+1,1,W-2,1.8);
   /* aiming point and touchdown zone */box(-9-6,400,6,45);box(9,400,6,45);for(const v of[150,300,600,750,900]){const n=v<450?3:v<700?2:1;for(let k=0;k<n;k++){box(-6-k*3.2-1.8,v,1.8,22);box(6+k*3.2,v,1.8,22)}}}
  /* centreline dashes, side stripes */
  for(let y=70;y<L-70;y+=50)m(-.45,y,.9,30,"#f2f2ee");m(-W/2+.6,0,.9,L,"#f0f0ea");m(W/2-1.5,0,.9,L,"#f0f0ea");
  /* runway designators (readable on approach to each end) */
  g.save();g.fillStyle="#f2f2ee";const dz=(txt,y0,dir)=>{const s=String(txt||"").toUpperCase(),num=s.replace(/[^0-9]/g,"").padStart(2,"0").slice(0,2),let_=s.replace(/[0-9]/g,"").slice(0,1);
   g.setTransform(cw/W,0,0,-ch/L,cw/2,ch);g.translate(0,y0+dir*52);if(dir<0)g.rotate(Math.PI);g.scale(1,-1);g.font="700 18px 'Barlow Condensed',Arial,sans-serif";g.textAlign="center";g.textBaseline="bottom";
   g.save();g.scale(.62,1);g.fillText(num,0,0);g.restore();if(let_){g.save();g.translate(0,-22);g.scale(.62,1);g.fillText(let_,0,0);g.restore()}};
  dz(r.le,0,1);dz(r.he,L,-1);g.restore();return tex(c)}
 function taxiTex(){const c=cvs(64,256),g=c.getContext("2d");g.fillStyle="#3c3e41";g.fillRect(0,0,64,256);speckle(g,64,256,1400,.2);g.fillStyle="#e8b921";g.fillRect(31,0,2,256);g.fillStyle="#d9ad20";g.fillRect(2,0,1,256);g.fillRect(4,0,1,256);g.fillRect(59,0,1,256);g.fillRect(61,0,1,256);return tex(c,1)}
 function concTex(){const N=LITE?256:512,c=cvs(N,N),g=c.getContext("2d"),k=N/4;
  for(let i=0;i<4;i++)for(let j=0;j<4;j++){const v=126+R()*24|0;g.fillStyle=`rgb(${v+6},${v+5},${v})`;g.fillRect(i*k,j*k,k,k);const gr=g.createLinearGradient(i*k,j*k,i*k+k,j*k+k);gr.addColorStop(0,`rgba(255,255,255,${R()*.06})`);gr.addColorStop(1,`rgba(0,0,0,${R()*.07})`);g.fillStyle=gr;g.fillRect(i*k,j*k,k,k)}
  speckle(g,N,N,LITE?5000:16000,.16);
  for(let i=0;i<(LITE?8:18);i++){g.fillStyle=`rgba(25,22,18,${.04+R()*.08})`;g.beginPath();g.ellipse(R()*N,R()*N,4+R()*26,3+R()*14,R()*3,0,7);g.fill()}
  g.strokeStyle="rgba(30,30,30,.32)";g.lineWidth=1;for(let i=0;i<(LITE?3:7);i++){let x=R()*N,y=R()*N;g.beginPath();g.moveTo(x,y);for(let q=0;q<8;q++){x+=(R()-.5)*22;y+=(R()-.5)*22;g.lineTo(x,y)}g.stroke()}
  g.fillStyle="rgba(26,26,26,.55)";for(let i=0;i<=4;i++){g.fillRect(i*k-1,0,2,N);g.fillRect(0,i*k-1,N,2)}return tex(c,1)}
 function grassTex(){const c=cvs(256,256),g=c.getContext("2d");g.fillStyle="#5d7040";g.fillRect(0,0,256,256);for(let i=0;i<5000;i++){const v=R();g.fillStyle=`rgba(${v<.5?40:120},${v<.5?60:130},${v<.5?20:60},${.08+R()*.2})`;g.fillRect(R()*256,R()*256,2+R()*6,1+R()*3)}
  for(let i=0;i<14;i++){g.fillStyle=`rgba(${R()<.5?70:110},${R()<.5?80:100},40,.12)`;g.beginPath();g.ellipse(R()*256,R()*256,10+R()*40,6+R()*30,R()*3,0,7);g.fill()}return tex(c,1)}
 /* ---------- ground layers: drawn without depth writes in a fixed order over the satellite tiles ---------- */
 let ro=-9.6;const flat=(geo,mat)=>{const me=new T.Mesh(keep(geo),mat);me.renderOrder=ro;ro+=.05;me.receiveShadow=!LITE;me.frustumCulled=false;root.add(me);return me};
 const gmat=(key,{wet,...p},fade)=>{const m=new T.MeshStandardMaterial({roughness:.92,metalness:0,transparent:true,depthWrite:false,...p});m.userData.wet=!!wet;return curve(m,key,fade)};
 const quad=(cx,cz,w,l,yaw,y=0,uvR=null)=>{const gq=new T.PlaneGeometry(w,l).rotateX(-Math.PI/2);if(uvR){const uv=gq.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*uvR[0],uv.getY(i)*uvR[1])}gq.rotateY(yaw);gq.translate(cx,y,cz);return gq};
 /* infield grass (fades out with distance so the real satellite view shows from the air) */
 {let a0=1e9,a1=-1e9,n0=1e9,n1=-1e9;for(const r of rws)for(const p of[r.a,r.b]){a0=Math.min(a0,dotu(p));a1=Math.max(a1,dotu(p));n0=Math.min(n0,dotn(p));n1=Math.max(n1,dotn(p))}
  for(const p of[TP(-TL/2-300,-180),TP(TL/2+300,-180)]){a0=Math.min(a0,dotu(p));a1=Math.max(a1,dotu(p));n0=Math.min(n0,dotn(p));n1=Math.max(n1,dotn(p))}
  a0-=350;a1+=350;n0-=260;n1+=260;const cw=(a1-a0),cn=(n1-n0),cx=M.c[0]+M.u[0]*(a0+a1)/2+nrm[0]*(n0+n1)/2,cz=M.c[1]+M.u[1]*(a0+a1)/2+nrm[1]*(n0+n1)/2;
  const gt=grassTex(),gm=gmat("grass",{map:gt,color:0xd8dccb,roughness:1,opacity:.94},{value:new T.Vector2(2600,7000)});const yawM=yawOf(M.hdg);flat(quad(cx,cz,cn,cw,yawM,0,[cn/60,cw/60]),gm)}
 /* taxiways: one parallel to the main runway, connectors to the runway and the apron */
 const tt=taxiTex(),tm=gmat("taxi",{map:tt,roughness:.85,wet:1,opacity:1});const taxiSegs=[];
 const seg=(p,q,w=23)=>{const dx=q[0]-p[0],dz=q[1]-p[1],l=Math.hypot(dx,dz);if(l<1)return;const gq=quad((p[0]+q[0])/2,(p[1]+q[1])/2,w,l+w*.6,yawOf(hdgOf(dx,dz)),0,[1,(l+w*.6)/40]);flat(gq,tm);taxiSegs.push([p,q])};
 const MP=(al,n)=>[M.c[0]+M.u[0]*al+nrm[0]*side*n,M.c[1]+M.u[1]*al+nrm[1]*side*n];
 seg(MP(-M.len/2+30,TW),MP(M.len/2-30,TW));for(const f of[-.5,-.2,.12,.38,.5]){const al=f*M.len+(f===-.5?30:f===.5?-30:0);seg(MP(al,0),MP(al,TW))}
 const conA=[-TL/2-60,TL/2+60];for(const al of conA)seg(TP(al,0),TP(al,outT));
 for(const r of rws.slice(1)){const n=[-r.u[1],r.u[0]],s=Math.sign((TC[0]-r.c[0])*n[0]+(TC[1]-r.c[1])*n[1])||1,Q=(al,k)=>[r.c[0]+r.u[0]*al+n[0]*s*k,r.c[1]+r.u[1]*al+n[1]*s*k];if(!LITE){seg(Q(-r.len/2+30,TW),Q(r.len/2-30,TW));for(const f of[-.5,0,.5])seg(Q(f*r.len-Math.sign(f)*30,0),Q(f*r.len-Math.sign(f)*30,TW))}}
 /* hold-short markings where the connectors meet the main runway (signs and stop bars are added further down) */
 const holdT=(()=>{const c=cvs(64,64),g=c.getContext("2d");g.fillStyle="#e8b921";g.fillRect(6,0,5,64);g.fillRect(17,0,5,64);for(let y=0;y<64;y+=32){g.fillRect(40,y,5,18);g.fillRect(51,y,5,18)}return tex(c,1)})();
 const holdM=gmat("hold",{map:holdT,roughness:.7,wet:1,opacity:1}),holds=[];
 [-.5,-.2,.12,.38,.5].forEach((f,i)=>{const al=f*M.len+(f===-.5?30:f===.5?-30:0),hn=M.W/2+62,p=MP(al,hn);flat(quad(p[0],p[1],3.4,23,yawOf(M.hdg),0,[1,23/7]),holdM);holds.push({al,p,hn,i})});
 /* apron */
 const AL=TL+260,AD=outT-14;let apronTex;{const s=LITE?2:3,cw=Math.min(4096,Math.round(AL*s)),ch=Math.min(1024,Math.round(AD*s)),c=cvs(cw,ch),g=c.getContext("2d"),px=cw/AL,pz=ch/AD;
  
  for(let i=0;i<60;i++){g.fillStyle=`rgba(30,30,28,${.05+R()*.08})`;g.beginPath();g.ellipse(R()*cw,R()*ch,(4+R()*12)*px,(3+R()*9)*pz,R()*3,0,7);g.fill()}
  const X=al=>(al+AL/2)*px,Z=ou=>ch-ou*pz;/* canvas row 0 = far (runway) side */
  g.fillStyle="#e7c234";g.fillRect(0,Z(AD*.72)-pz*.25,cw,pz*.5);/* apron taxi lane */
  g.fillStyle="rgba(240,240,235,.85)";for(let x=0;x<AL;x+=8)g.fillRect(x*px,Z(3)-pz*.15,4*px,pz*.3);g.fillRect(0,Z(9)-pz*.15,cw,pz*.3);/* service road */
  for(let i=0;i<nG;i++){const gx=-TL/2+GAP/2+20+i*GAP;g.fillStyle="#e7c234";g.fillRect(X(gx)-px*.25,Z(AD*.72),px*.5,(AD*.72-10)*pz);
   for(let k=0;k<6;k++)g.fillRect(X(gx)-px*1.6,Z(12+k*4)-pz*.2,px*3.2,pz*.4);g.fillStyle="rgba(240,240,235,.85)";g.fillRect(X(gx-GAP/2+6),Z(5)-pz*.15,(GAP-12)*px,pz*.3);g.fillStyle="#e7c234";for(let k=0;k<5;k++)g.fillRect(X(gx+4+k*1.4),Z(18+k*4)-pz*.18,px*1,pz*.36);g.strokeStyle="rgba(200,40,40,.9)";g.lineWidth=Math.max(1,px*.3);g.strokeRect(X(gx-GAP/2+3),Z(AD*.72-6),(GAP-6)*px,(AD*.72-16)*pz);
   g.fillStyle="rgba(240,240,235,.9)";g.font=`700 ${Math.round(5*pz)}px 'Barlow Condensed',Arial`;g.textAlign="center";g.save();g.translate(X(gx),Z(AD*.62));g.fillText(String(i+1).padStart(2,"0"),0,0);g.restore()}
  apronTex=tex(c)}
 {const cx=TP(0,AD/2),bm=gmat("apronB",{map:concTex(),roughness:.84,wet:1,opacity:1});flat(quad(cx[0],cx[1],AL,AD,faceYaw+Math.PI,0,[AL/30,AD/30]),bm);const am=gmat("apron",{map:apronTex,roughness:.7,wet:1,opacity:1});flat(quad(cx[0],cx[1],AL,AD,faceYaw+Math.PI),am)}
 /* runways on top */
 for(const r of rws){const m=gmat("rwy",{map:runwayTex(r),roughness:.78,wet:1,opacity:1});flat(quad(r.c[0],r.c[1],r.W,r.len,yawOf(r.hdg)),m);r.mat=m}
 /* light pools under the apron flood lights (night) */
 const poolT=(()=>{const c=cvs(128,128),g=c.getContext("2d"),gr=g.createRadialGradient(64,64,0,64,64,64);gr.addColorStop(0,"rgba(255,226,170,.9)");gr.addColorStop(.5,"rgba(255,210,150,.35)");gr.addColorStop(1,"rgba(255,200,140,0)");g.fillStyle=gr;g.fillRect(0,0,128,128);return tex(c)})();
 const poolM=curve(new T.MeshBasicMaterial({map:poolT,transparent:true,depthWrite:false,blending:T.AdditiveBlending,opacity:0,toneMapped:false,fog:false}),"pool");
 const poolC=keep(poolM.clone());poolC.color.set(0xbcd4ff);
 /* ---------- 3D: shared materials ---------- */
 const std=(key,p)=>curve(new T.MeshStandardMaterial({roughness:.7,metalness:0,...p}),key);
 const mConc=std("conc",{color:0xc9c6bd,roughness:.85}),mRoof=std("roof",{color:0xb7bcc2,roughness:.45,metalness:.55}),mDark=std("dark",{color:0x2a2e33,roughness:.6}),mBridge=std("brg",{color:0xd7d8d6,roughness:.5,metalness:.35}),mGlassB=std("brgG",{color:0x22303c,roughness:.2,metalness:.6});
 const facadeT=(()=>{const c=cvs(512,128),g=c.getContext("2d");g.fillStyle="#1c2a36";g.fillRect(0,0,512,128);for(let x=0;x<512;x+=16){for(let y=6;y<124;y+=20){const lit=R();g.fillStyle=lit<.75?`rgba(255,${200+R()*40|0},${130+R()*60|0},${.55+R()*.4})`:"rgba(30,40,50,1)";g.fillRect(x+1,y,14,18)}}g.fillStyle="#8e979f";for(let x=0;x<512;x+=16)g.fillRect(x,0,1.5,128);for(let y=4;y<128;y+=20)g.fillRect(0,y,512,1.5);return tex(c,1)})();
 const mGlass=std("glass",{color:0x6f8ba0,roughness:.08,metalness:.9,emissive:0xffe2b0,emissiveIntensity:0,emissiveMap:facadeT,map:facadeT});
 const glassBase=new T.Color(0x6f8ba0);
 const lowT=(()=>{const c=cvs(512,64),g=c.getContext("2d"),e=cvs(512,64),h=e.getContext("2d");g.fillStyle="#6c7075";g.fillRect(0,0,512,64);speckle(g,512,64,1500,.15);h.fillStyle="#000";h.fillRect(0,0,512,64);
  for(let x=8;x<512;x+=64){const d=R()<.5;g.fillStyle=d?"#3d4247":"#22303c";g.fillRect(x,d?14:20,d?40:30,d?50:22);g.fillStyle="#9aa1a6";g.fillRect(x-2,d?12:18,d?44:34,2);if(!d||R()<.4){h.fillStyle=`rgba(255,${200+R()*40|0},140,.9)`;h.fillRect(x+2,d?16:22,d?36:26,d?6:18)}g.fillStyle="#f2c230";g.fillRect(x+48,40,4,24)}
  return[tex(c,1),tex(e,1)]})();
 const mLow=std("low",{map:lowT[0],emissiveMap:lowT[1],emissive:0xffffff,emissiveIntensity:0,roughness:.75});
 const roofT=(()=>{const c=cvs(64,64),g=c.getContext("2d");g.fillStyle="#b9bec4";g.fillRect(0,0,64,64);for(let x=0;x<64;x+=8){g.fillStyle="rgba(255,255,255,.35)";g.fillRect(x,0,2,64);g.fillStyle="rgba(0,0,0,.18)";g.fillRect(x+2,0,1,64)}speckle(g,64,64,200,.1);return tex(c,1)})();
 const mRoofC=std("roofc",{map:roofT,color:0xffffff,roughness:.38,metalness:.6,side:T.DoubleSide});
 /* jet bridge skin: ribbed panels; the glass strip glows at night */
 {const c=cvs(64,64),g=c.getContext("2d");g.fillStyle="#d9dad8";g.fillRect(0,0,64,64);g.fillStyle="rgba(0,0,0,.16)";for(let i=0;i<64;i+=4){g.fillRect(i,0,1,64);g.fillRect(0,i,64,1)}g.fillStyle="rgba(255,255,255,.4)";for(let i=2;i<64;i+=4){g.fillRect(i,0,1,64);g.fillRect(0,i,64,1)}mBridge.map=tex(c,1);mBridge.color.set(0xffffff);mGlassB.emissive.set(0xffd9a0);mGlassB.emissiveIntensity=0}
 /* ---------- terminal ---------- */
 const TH=21,TD=80,yawF=faceYaw;
 function box(w,h,d,mat,x,y,z,yaw=yawF,cast=true){const g=new T.BoxGeometry(w,h,d);const me=new T.Mesh(keep(g),mat);me.position.set(x,y,z);me.rotation.y=yaw;me.castShadow=cast&&!LITE;me.receiveShadow=!LITE;root.add(me);return me}
 {const c=TP(0,-TD/2);box(TL,TH,TD,mConc,c[0],TH/2,c[1]);
  const gl=TP(0,.3),GH=TH-8.5;const fg=new T.PlaneGeometry(TL-4,GH);const uv=fg.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*TL/60,uv.getY(i)*1.1);
  const fm=new T.Mesh(keep(fg),mGlass);fm.position.set(gl[0],7+GH/2,gl[1]);fm.rotation.y=yawF;root.add(fm);
  /* apron level: service doors and offices, lit at night */
  const lg0=new T.PlaneGeometry(TL-4,7);const uv2=lg0.attributes.uv;for(let i=0;i<uv2.count;i++)uv2.setX(i,uv2.getX(i)*TL/64);const lm=new T.Mesh(keep(lg0),mLow);lm.position.set(gl[0],3.5,gl[1]);lm.rotation.y=yawF;root.add(lm);
  /* floor slab line between the levels */box(TL-2,.9,1.6,mDark,...TP(0,.6).flatMap((v,i)=>i?[7.2,v]:[v]),yawF,false);
  /* curved (wave) roof over the concourse */{const c0=TD+22,rs=7.5,Rr=(c0*c0/4+rs*rs)/(2*rs),th=2*Math.asin(c0/2/Rr);const rg=new T.CylinderGeometry(Rr,Rr,TL+16,LITE?18:40,1,true,Math.PI/2-th/2,th).rotateZ(Math.PI/2);const ru=rg.attributes.uv;for(let i=0;i<ru.count;i++)ru.setXY(i,ru.getX(i)*8,ru.getY(i)*TL/14);
   const rm=new T.Mesh(keep(rg),mRoofC);const rf=TP(0,-TD/2+4);rm.position.set(rf[0],TH+1.2-Rr*Math.cos(th/2),rf[1]);rm.rotation.y=yawF;rm.castShadow=!LITE;rm.receiveShadow=!LITE;root.add(rm);
   const ea=TP(0,7);box(TL+16,1,1.4,mDark,ea[0],TH+.9,ea[1],yawF,false)}
  /* landside block + car park */const lb=TP(0,-TD-70);box(TL*.7,12,90,mConc,lb[0],6,lb[1]);
  /* sign */const nm=String(ap.name||ap.iata||ap.icao||"").replace(/ International| Airport|\(.*\)/g,"").trim().toUpperCase().slice(0,28);if(nm){const c2=cvs(1024,96),g=c2.getContext("2d");g.font="700 64px 'Barlow Condensed',Arial";g.textAlign="center";g.textBaseline="middle";g.fillStyle="#fff";g.fillText(nm,512,52);
   const st=tex(c2),sm=curve(new T.MeshBasicMaterial({map:st,transparent:true,depthWrite:false,toneMapped:false,color:0xdfe8f2}),"sign");const sw=Math.min(TL*.6,nm.length*9),sg=new T.Mesh(keep(new T.PlaneGeometry(sw,sw*96/1024)),sm);const sp=TP(0,2.2);sg.position.set(sp[0],TH+4.5,sp[1]);sg.rotation.y=yawF;root.add(sg);upd.push(k=>{sm.color.setScalar(.75+k*.6)})}}
 /* gates + jet bridges */
 const gateL="ABCDEFG"[R()*4|0];const gates=[];const brG=new T.BoxGeometry(1,1,1).translate(0,0,-.5);keep(brG);const rotG=keep(new T.CylinderGeometry(2.4,2.4,4.6,LITE?10:16));const legG=keep(new T.CylinderGeometry(.35,.35,1,8).translate(0,.5,0));const cabG=keep(new T.BoxGeometry(4,3.6,4));const wheelG=keep(new T.CylinderGeometry(.55,.55,.5,10).rotateZ(Math.PI/2));
 function bridge(gx){const g=new T.Group();root.add(g);const BY=5.4;
  const rp=TP(gx-16,10);const rot=new T.Mesh(rotG,mBridge);rot.position.set(rp[0],BY,rp[1]);g.add(rot);const rl=new T.Mesh(legG,mDark);rl.position.set(rp[0],0,rp[1]);rl.scale.set(2.2,BY-2.3,2.2);g.add(rl);
  const t1=new T.Mesh(brG,mBridge);const t1a=TP(gx-16,0);const dx=rp[0]-t1a[0],dz=rp[1]-t1a[1],l1=Math.hypot(dx,dz);t1.position.set(rp[0],BY,rp[1]);t1.scale.set(3.4,3.2,l1);t1.rotation.y=Math.atan2(-dx,-dz)+Math.PI;g.add(t1);
  const t2=new T.Mesh(brG,mBridge),t2g=new T.Mesh(brG,mGlassB),cab=new T.Mesh(cabG,mBridge),leg=new T.Mesh(legG,mDark),wl=new T.Mesh(wheelG,mDark),wr=new T.Mesh(wheelG,mDark),canopy=new T.Mesh(brG,mDark);g.add(t2,t2g,cab,leg,wl,wr,canopy);
  [rot,t1,t2,cab].forEach(m=>{m.castShadow=!LITE;m.receiveShadow=!LITE});
  /* tunnel from the rotunda to a point (the aircraft door, or parked) */
  function aim(px,py,pz,doorYaw){const dx=px-rp[0],dz=pz-rp[1],l=Math.max(6,Math.hypot(dx,dz)-2.2),ya=Math.atan2(dx,dz)+Math.PI;
   const ey=py;t2.position.set(rp[0],BY,rp[1]);t2.rotation.set(Math.atan2(BY-ey,l),ya,0,"YXZ");t2.scale.set(3,3,l);
   t2g.position.copy(t2.position);t2g.rotation.copy(t2.rotation);t2g.scale.set(3.06,1.1,l*.96);t2g.position.y+=.55;
   const ex=rp[0]+dx/Math.hypot(dx,dz)*l,ez=rp[1]+dz/Math.hypot(dx,dz)*l;cab.position.set(ex,ey,ez);cab.rotation.y=doorYaw!=null?doorYaw:ya;
   canopy.position.set(ex,ey+1.7,ez);canopy.rotation.y=cab.rotation.y;canopy.scale.set(4.4,.25,4.6);canopy.position.x+=0;
   const lx=rp[0]+dx/Math.hypot(dx,dz)*l*.72,lz=rp[1]+dz/Math.hypot(dx,dz)*l*.72,ly=BY+(ey-BY)*.72-1.6;leg.position.set(lx,0,lz);leg.scale.set(1.2,Math.max(.5,ly),1.2);wl.position.set(lx-1*Math.cos(ya),.55,lz+1*Math.sin(ya));wr.position.set(lx+1*Math.cos(ya),.55,lz-1*Math.sin(ya));wl.rotation.y=wr.rotation.y=ya}
  const park=()=>{const p=TP(gx-6,26);aim(p[0],BY-.6,p[1],null)};park();return{g,aim,park,rp}}
 for(let i=0;i<nG;i++){const gx=-TL/2+GAP/2+20+i*GAP;gates.push({i,gx,b:bridge(gx),nose:TP(gx,12),yaw:faceYaw,hdg:hdgOf(-out[0],-out[1])})}
 /* gate numbers on the facade, lit at night */
 const plates=[];for(const gt of gates){const c=cvs(128,64),g=c.getContext("2d");g.fillStyle="#0d1a2a";g.fillRect(0,0,128,64);g.fillStyle="#ffd23a";g.font="700 46px 'Barlow Condensed',Arial";g.textAlign="center";g.textBaseline="middle";g.fillText(gateL+(gt.i+1),64,36);const t=tex(c);
  const m=std("plate",{map:t,emissiveMap:t,emissive:0xffffff,emissiveIntensity:0,roughness:.5});plates.push(m);const me=new T.Mesh(keep(new T.PlaneGeometry(5,2.5)),m);const p=TP(gt.gx-16,.6);me.position.set(p[0],TH-2.6,p[1]);me.rotation.y=yawF;root.add(me);gt.label=gateL+(gt.i+1)}
 /* taxiway signs: red mandatory runway signs at each hold line, yellow/black location and direction signs at the junctions */
 const signs=[],legG2=keep(new T.CylinderGeometry(.07,.07,1,6).translate(0,.5,0));
 function sign(parts,x,z,yaw){const pw=p=>p.t.length*.5+.6,W=parts.reduce((a,p)=>a+pw(p),0),H=1.1,c=cvs(Math.round(W*64),70),g=c.getContext("2d");let u=0;g.fillStyle="#0c0c0c";g.fillRect(0,0,c.width,70);
  for(const p of parts){const w=pw(p)*64;g.fillStyle=p.bg;g.fillRect(u+3,3,w-6,64);g.fillStyle=p.fg;g.font="700 50px 'Barlow Condensed',Arial";g.textAlign="center";g.textBaseline="middle";g.fillText(p.t,u+w/2,38);if(p.bd){g.strokeStyle=p.fg;g.lineWidth=3;g.strokeRect(u+8,8,w-16,54)}u+=w}
  const t=tex(c),m=std("sign",{map:t,emissiveMap:t,emissive:0xffffff,emissiveIntensity:0,roughness:.6});signs.push(m);
  const grp=new T.Group(),fr=new T.Mesh(keep(new T.BoxGeometry(W+.16,H+.16,.3)),mDark),fa=new T.Mesh(keep(new T.PlaneGeometry(W,H)),m),fb=new T.Mesh(fa.geometry,m);fa.position.z=.16;fb.position.z=-.16;fb.rotation.y=Math.PI;grp.add(fr,fa,fb);
  for(const sx of[-1,1]){const l=new T.Mesh(legG2,mDark);l.position.set(sx*W*.36,-1.15,0);l.scale.y=.6;grp.add(l)}grp.position.set(x,1.2,z);grp.rotation.y=yaw;root.add(grp)}
 {const d=[nrm[0]*side,nrm[1]*side],yawS=Math.atan2(d[0],d[1]),rwy=M.le+"-"+M.he;for(const h of holds){if(LITE&&h.i%2)continue;const p=MP(h.al+17,h.hn-1);sign([{t:rwy,bg:"#c8102e",fg:"#fff"},{t:"A"+(h.i+1),bg:"#111",fg:"#f2c230",bd:1}],p[0],p[1],yawS);
   const q=MP(h.al-19,TW+17);sign([{t:"A",bg:"#111",fg:"#f2c230",bd:1},{t:"A"+(h.i+1)+" ↑",bg:"#f2c230",fg:"#111"}],q[0],q[1],yawS+Math.PI)}}
 /* blast fences at both ends of the apron */
 {const c=cvs(256,64),g=c.getContext("2d");g.fillStyle="#9aa1a6";g.fillRect(0,0,256,64);for(let x=0;x<256;x+=8){g.fillStyle="rgba(255,255,255,.35)";g.fillRect(x,0,3,64);g.fillStyle="rgba(0,0,0,.25)";g.fillRect(x+4,0,2,64)}for(let x=0;x<256;x+=32){g.fillStyle=(x/32)%2?"#d12b2b":"#f2f2f2";g.fillRect(x,0,32,9)}
  const fm=std("fence",{map:tex(c,1),roughness:.5,metalness:.5,side:T.DoubleSide});for(const sg of[-1,1]){const len=AD*.62,p=TP(sg*(AL/2+12),AD*.5),gq=new T.PlaneGeometry(len,5.5),uv=gq.attributes.uv;for(let i=0;i<uv.count;i++)uv.setX(i,uv.getX(i)*len/16);
   const me=new T.Mesh(keep(gq),fm);me.position.set(p[0],2.5,p[1]);me.rotation.set(0,Math.atan2(-out[1],out[0]),0);me.rotateX(sg*.38);me.castShadow=!LITE;root.add(me)}}
 /* ---------- control tower ---------- */
 const tw=TP(TL/2+140,-60),TWH=LITE?62:74;{const sh=new T.Mesh(keep(new T.CylinderGeometry(4.2,6.5,TWH,LITE?10:18)),mConc);sh.position.set(tw[0],TWH/2,tw[1]);sh.castShadow=!LITE;root.add(sh);
  const cabT=(()=>{const c=cvs(512,64),g=c.getContext("2d"),e=cvs(512,64),h=e.getContext("2d");const gr=g.createLinearGradient(0,0,0,64);gr.addColorStop(0,"#3c6178");gr.addColorStop(1,"#1a2c3a");g.fillStyle=gr;g.fillRect(0,0,512,64);h.fillStyle="#000";h.fillRect(0,0,512,64);
   for(let x=0;x<512;x+=32){g.fillStyle="#9aa6ae";g.fillRect(x,0,3,64);for(let k=0;k<3;k++){h.fillStyle=R()<.5?"rgba(90,255,170,.9)":"rgba(255,190,90,.9)";h.fillRect(x+6+k*8,46+R()*6,6,4)}}h.fillStyle="rgba(255,236,200,.55)";h.fillRect(0,2,512,5);g.fillStyle="#9aa6ae";g.fillRect(0,0,512,4);g.fillRect(0,60,512,4);return[tex(c,1),tex(e,1)]})();
  const cabM=std("twg",{map:cabT[0],emissiveMap:cabT[1],emissive:0xffffff,emissiveIntensity:.1,roughness:.08,metalness:.7});const cab=new T.Mesh(keep(new T.CylinderGeometry(11,8,7,LITE?10:20)),cabM);cab.position.set(tw[0],TWH+3.5,tw[1]);root.add(cab);
  const walk=new T.Mesh(keep(new T.TorusGeometry(9.6,.22,5,LITE?14:28).rotateX(Math.PI/2)),mDark);walk.position.set(tw[0],TWH+.4,tw[1]);root.add(walk);
  const sh2=new T.Mesh(keep(new T.CylinderGeometry(8.4,4.2,3.2,LITE?10:18)),mConc);sh2.position.set(tw[0],TWH-1.4,tw[1]);root.add(sh2);
  /* rotating radar on the cab roof */const rad=new T.Group();rad.position.set(tw[0],TWH+9.6,tw[1]);const ms=new T.Mesh(keep(new T.CylinderGeometry(.5,.7,2.2,8).translate(0,1.1,0)),mDark);const bar=new T.Mesh(keep(new T.BoxGeometry(7.5,1.1,.45)),mRoof);bar.position.set(0,2.6,.3);const fd=new T.Mesh(keep(new T.BoxGeometry(.4,.4,2)),mDark);fd.position.set(0,2.2,-.8);rad.add(bar,fd);root.add(ms);ms.position.copy(rad.position);root.add(rad);spin.push([rad,1.4]);
  const top=new T.Mesh(keep(new T.CylinderGeometry(12,12,1.4,LITE?8:12)),mRoof);top.position.set(tw[0],TWH+7.6,tw[1]);root.add(top);const ant=new T.Mesh(keep(new T.CylinderGeometry(.25,.25,12,6)),mDark);ant.position.set(tw[0],TWH+14,tw[1]);root.add(ant);
  const base=new T.Mesh(keep(new T.CylinderGeometry(14,16,9,LITE?8:14)),mConc);base.position.set(tw[0],4.5,tw[1]);root.add(base);upd.push(k=>{cabM.emissiveIntensity=.12+k*1.25})}
 /* surveillance radar on a lattice mast beside the cargo sheds */
 {const p=TP(TL/2+330,-250),mast=new T.Mesh(keep(new T.CylinderGeometry(1.1,3.2,26,4,6,true)),keep(new T.MeshBasicMaterial({color:0x5a6066,wireframe:true})));mast.position.set(p[0],13,p[1]);root.add(mast);
  const r=new T.Group();r.position.set(p[0],27,p[1]);const dish=new T.Mesh(keep(new T.CylinderGeometry(7,7,4.5,16,1,true,-.7,1.4).rotateZ(Math.PI/2)),std("asr",{color:0xd8dadc,roughness:.4,metalness:.5,side:T.DoubleSide}));dish.position.z=-1;r.add(dish);root.add(r);spin.push([r,1.1]);
  const b=new T.Sprite(new T.SpriteMaterial({map:o.glow,color:new T.Color(4,.3,.15),transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,fog:false}));keep(b.material);b.scale.setScalar(5);b.position.set(p[0],31,p[1]);root.add(b);asrB=b}
 const towerPos=new T.Vector3(tw[0],TWH+3.5,tw[1]);
 /* hangars + cargo sheds */
 {const hg=[TP(-TL/2-260,-40),TP(-TL/2-420,-45),TP(TL/2+330,-30)];hg.forEach((p,i)=>{const w=i===2?140:110,h=i===2?16:30,d=i===2?70:90;box(w,h,d,i===2?mRoof:mConc,p[0],h/2,p[1]);if(i<2){const arc=new T.Mesh(keep(new T.CylinderGeometry(d/2,d/2,w,LITE?10:18,1,false,0,Math.PI).rotateZ(Math.PI/2)),mRoof);arc.scale.set(1,.28,1);arc.position.set(p[0],h,p[1]);arc.rotation.y=yawF+Math.PI/2;arc.rotation.order="YXZ";root.add(arc)}})}
 /* ---------- ground vehicles: merged boxes with vertex colours ---------- */
 const vMat=std("veh",{vertexColors:true,roughness:.55,metalness:.15});
 function vgeo(parts){const pos=[],nor=[],col=[],c=new T.Color();for(const[w,h,l,x,y,z,hex]of parts){const b=new T.BoxGeometry(w,h,l).toNonIndexed();b.translate(x,y,z);c.set(hex);pos.push(...b.attributes.position.array);nor.push(...b.attributes.normal.array);for(let i=0;i<b.attributes.position.count;i++)col.push(c.r,c.g,c.b);b.dispose()}
  const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(pos,3));g.setAttribute("normal",new T.Float32BufferAttribute(nor,3));g.setAttribute("color",new T.Float32BufferAttribute(col,3));return keep(g)}
 const W_=0x111111;const wheels=(x,l,y=.45)=>[[.35,.9,.9,-x,y,-l,W_],[.35,.9,.9,x,y,-l,W_],[.35,.9,.9,-x,y,l,W_],[.35,.9,.9,x,y,l,W_]];
 const VG={
  tug:vgeo([[2.6,1.1,4.2,0,.95,0,0xf2c230],[1.6,.9,1.2,0,1.9,.9,0x1a1a1a],...wheels(1.1,1.4)]),
  push:vgeo([[3.2,1.3,6.5,0,1.1,0,0xf0f0f0],[3.3,.5,6.6,0,.5,0,0x333333],[1.8,1.2,1.4,0,2.3,1.9,0x1d2a36],...wheels(1.4,2.3,.6)]),
  cart:vgeo([[1.6,.25,2.8,0,.7,0,0x666b70],[1.6,1.3,2.6,0,1.5,0,0x3a5f8a],...wheels(.7,1)]),
  fuel:vgeo([[2.5,1.8,3,0,1.6,-3.6,0xf0f0ee],[2.5,2.3,6.5,0,1.9,1.4,0xe6e6e3],[2.6,.3,6.6,0,3.1,1.4,0xd23b2b],...wheels(1.15,3.2,.55),...wheels(1.15,2.6,.55)]),
  cater:vgeo([[2.4,2,2.6,0,1.5,-3,0xf4f4f2],[2.5,3,5.6,0,4.6,1,0xffffff],[2.5,.4,5.6,0,6.3,1,0x2a6fb5],[2.6,.5,6.8,0,.9,.4,0x333333],...wheels(1.1,2.8,.55)]),
  belt:vgeo([[2,1,4,0,1,0,0xf2c230],[1,.2,9,0,2.9,.6,0x222222],...wheels(.9,1.4)]),
  gpu:vgeo([[1.6,1.3,2.4,0,1.1,0,0x8a9aa4],...wheels(.7,.8)]),
  bus:vgeo([[2.8,3,13,0,1.9,0,0xeaeaea],[2.85,1.1,12.6,0,2.4,0,0x1c2630],...wheels(1.25,4.8,.55)]),
  van:vgeo([[2,2,5,0,1.4,0,0xf7f7f4],[2.05,.6,1.6,0,1.9,-1.6,0x1c2630],...wheels(.9,1.7)])};
 const vehs=[],heads=[];
 function veh(kind,x,z,yaw){const me=new T.Mesh(VG[kind],vMat);me.position.set(x,0,z);me.rotation.y=yaw;me.castShadow=!LITE;root.add(me);vehs.push(me);return me}
 /* idle gates: a few service vehicles each */
 for(const gt of gates){if(R()<.25)continue;const n=1+(R()*(LITE?2:4)|0);for(let k=0;k<n;k++){const kinds=["tug","cart","cart","gpu","van","belt","cater","fuel"],kd=kinds[R()*kinds.length|0],p=TP(gt.gx+(R()-.5)*60,18+R()*50);veh(kd,p[0],p[1],faceYaw+(R()<.5?Math.PI/2:0)+(R()-.5)*.4)}}
 /* traffic on the service road */
 const movers=[];for(let k=0;k<(LITE?3:7);k++){const kd=["van","tug","bus","van","fuel","cart","tug"][k];const me=veh(kd,0,0,0);movers.push({me,s:R()*TL*2,v:4+R()*5,lane:k%2?5.5:2.5});if(!LITE||k<2)heads.push(me)}
 /* ---------- lights: runway, taxiway, apron, obstruction ---------- */
 const LP=[],LC=[],LS=[],LPh=[],LPa=[];const col=new T.Color();
 const light=(x,z,hex,s=1,ph=-1,pa=0,y=.4)=>{LP.push(x,y,z);col.set(hex);LC.push(col.r,col.g,col.b);LS.push(s);LPh.push(ph);LPa.push(pa)};
 for(const r of rws){const W=r.W,L=r.len,[ux,uz]=r.u,nx=-uz,nz=ux,at=(al,ac)=>[r.a[0]+ux*al+nx*ac,r.a[1]+uz*al+nz*ac];
  for(let al=0;al<=L;al+=60){const yel=al>L-600;for(const s of[-1,1]){const p=at(al,s*(W/2+1.5));light(p[0],p[1],yel?0xffd27a:0xfff4e0,1)}}
  for(let al=30;al<L;al+=30){const p=at(al,0);const fromEnd=Math.min(al,L-al),c=fromEnd<300?0xff3020:fromEnd<900&&(al/30|0)%2?0xff3020:0xffffff;light(p[0],p[1],c,.7)}
  for(let ac=-W/2;ac<=W/2;ac+=3){const p=at(-1,ac);light(p[0],p[1],0x30ff70,.9);const q=at(L+1,ac);light(q[0],q[1],0xff2a1a,.9)}
  /* approach lights + sequenced flashers at each end */
  if(!LITE||r===M)for(const e of[0,1]){const sgn=e?1:-1,base=e?L:0;for(let d=30,i=0;d<=900;d+=30,i++){for(let k=-2;k<=2;k++){const p=at(base+sgn*d,k*1.2);light(p[0],p[1],0xfff6e8,.9,-1,0,.6+d*.004)}const p=at(base+sgn*d,0);light(p[0],p[1],0xffffff,1.8,1-i/30,0,1+d*.004)}
   for(let k=-7;k<=7;k++){const p=at(base+sgn*300,k*2);light(p[0],p[1],0xfff6e8,.9,-1,0,1.8)}
   /* REIL strobes either side of the threshold */for(const sd of[-1,1]){const p=at(e?L+2:-2,sd*(W/2+12));light(p[0],p[1],0xffffff,2.4,.985,0,1.2)}
   /* PAPI, left side 400 m in */for(let k=0;k<4;k++){const p=at(e?L-400:400,(e?1:-1)*-(W/2+15+k*9));light(p[0],p[1],0xffffff,1.6,-1,(2.5+k*.333)*D2R*(e?1:1),1)}}}
 for(const[p,q]of taxiSegs){const dx=q[0]-p[0],dz=q[1]-p[1],l=Math.hypot(dx,dz),ux=dx/l,uz=dz/l;for(let s=0;s<=l;s+=45)for(const sd of[-1,1])light(p[0]+ux*s-uz*sd*12.5,p[1]+uz*s+ux*sd*12.5,0x3a6bff,.7);if(!LITE)for(let s=15;s<l;s+=30)light(p[0]+ux*s,p[1]+uz*s,0x2cff6a,.55)}
 /* red stop bars at the hold lines */for(const h of holds)for(let s=-10.5;s<=10.5;s+=3){const p=MP(h.al+s,h.hn+2);light(p[0],p[1],0xff2412,.8,-1,0,.3)}
 const lg=new T.BufferGeometry();lg.setAttribute("position",new T.Float32BufferAttribute(LP,3));lg.setAttribute("color",new T.Float32BufferAttribute(LC,3));lg.setAttribute("sz",new T.Float32BufferAttribute(LS,1));lg.setAttribute("ph",new T.Float32BufferAttribute(LPh,1));lg.setAttribute("pa",new T.Float32BufferAttribute(LPa,1));keep(lg);
 const lightM=keep(new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,fog:false,toneMapped:false,uniforms:{on:nightU,t:timeU,pr:prU,vis:visU},
  vertexShader:`attribute vec3 color;attribute float sz,ph,pa;uniform float on,t,pr,vis;varying vec3 vC;varying float vA;
  void main(){vec4 w=modelMatrix*vec4(position,1.);vec2 dd=w.xz-cameraPosition.xz;w.y-=dot(dd,dd)/12742017.6;vec4 mv=viewMatrix*w;gl_Position=projectionMatrix*mv;float d=max(-mv.z,1.);
   float s=sz*1100./d;vec3 c=color;float a=on;
   if(ph>=0.){float f=fract(t*2.-ph);a=on*smoothstep(0.,.01,f)*(1.-smoothstep(.02,.07,f))*2.5;}
   if(pa>0.){float el=atan(cameraPosition.y-w.y,length(dd));c=el>pa?vec3(1.,.97,.9):vec3(1.,.12,.06);a=max(on,.55);}
   a*=mix(.55,1.,vis)*clamp(s/2.,.25,1.);gl_PointSize=clamp(s,2.,22.)*pr;vC=c;vA=a;}`,
  fragmentShader:`varying vec3 vC;varying float vA;void main(){vec2 p=gl_PointCoord-.5;float r=length(p)*2.;float a=exp(-r*r*5.)+exp(-r*r*40.)*1.5;if(vA*a<.004)discard;gl_FragColor=vec4(vC*vA*a*1.4,1.);}`}));
 const lpts=new T.Points(lg,lightM);lpts.frustumCulled=false;lpts.renderOrder=8;root.add(lpts);
 /* apron flood-light poles with light pools */
 const glow=o.glow,poles=[];{const pg=keep(new T.CylinderGeometry(.35,.5,1,6).translate(0,.5,0));const hm=std("pole",{color:0x777b80,roughness:.5,metalness:.6});
  const n=Math.max(3,Math.round(AL/120));for(let i=0;i<n;i++){const al=-AL/2+60+i*(AL-120)/(n-1),p=TP(al,AD-6);const me=new T.Mesh(pg,hm);me.scale.set(1,28,1);me.position.set(p[0],0,p[1]);root.add(me);
   const head=box(6,1.4,1.4,mDark,p[0],28.5,p[1],yawF,false);const sp=new T.Sprite(new T.SpriteMaterial({map:glow,color:i%2?new T.Color(2.3,2.7,3.3):new T.Color(3,2.5,1.8),transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,fog:false}));keep(sp.material);sp.scale.setScalar(16);sp.position.set(p[0],27.6,p[1]);root.add(sp);
   const pp=TP(al,AD-45);const pm=new T.Mesh(keep(quad(pp[0],pp[1],90,110,yawF,0)),i%2?poolC:poolM);pm.renderOrder=-9;root.add(pm);poles.push({sp,head})}}
 /* red obstruction lights on the tower and terminal roof */
 const obs=[];for(const p of[[tw[0],TWH+20.5,tw[1]],[...(()=>{const q=TP(-TL/2,-2);return[q[0],TH+2,q[1]]})()],[...(()=>{const q=TP(TL/2,-2);return[q[0],TH+2,q[1]]})()]]){const sp=new T.Sprite(new T.SpriteMaterial({map:glow,color:new T.Color(4,.3,.15),transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,fog:false}));keep(sp.material);sp.scale.setScalar(6);sp.position.set(...p);root.add(sp);obs.push(sp)}
 /* vehicle headlights */
 const hl=heads.map(me=>{const sp=new T.Sprite(new T.SpriteMaterial({map:glow,color:new T.Color(2.4,2.3,2),transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,fog:false}));keep(sp.material);sp.scale.setScalar(3.2);root.add(sp);return{me,sp}});
 /* ---------- taxi route for scripted pushback / taxi (debug sims) ---------- */
 function routeFor(gt){/* pushback curve, then forward along the apron lane, out to the parallel taxiway, towards the main runway's le end */
  const lane=AD*.72,s0=gt.gx,back=[],fwd=[];const q=(a,b,c,t)=>[(1-t)*(1-t)*a[0]+2*(1-t)*t*b[0]+t*t*c[0],(1-t)*(1-t)*a[1]+2*(1-t)*t*b[1]+t*t*c[1]];
  const A=TP(s0,12),B=TP(s0,lane),C=TP(s0+46,lane);for(let i=0;i<=24;i++)back.push(q(A,B,C,i/24));/* nose point path */
  const pts=[TP(s0+46,lane),TP(-TL/2-60,lane),TP(-TL/2-60,outT),MP(-M.len/2+60,TW),MP(-M.len/2+30,0)];
  const rnd=(P,r=45)=>{const o=[P[0]];for(let i=1;i<P.length-1;i++){const a=P[i-1],b=P[i],c=P[i+1],l1=Math.hypot(b[0]-a[0],b[1]-a[1]),l2=Math.hypot(c[0]-b[0],c[1]-b[1]),rr=Math.min(r,l1/2,l2/2),p1=[b[0]+(a[0]-b[0])*rr/l1,b[1]+(a[1]-b[1])*rr/l1],p2=[b[0]+(c[0]-b[0])*rr/l2,b[1]+(c[1]-b[1])*rr/l2];for(let k=0;k<=10;k++)o.push(q(p1,b,p2,k/10))}o.push(P[P.length-1]);return o};
  const fw=rnd(pts);return{back:poly(back),fwd:poly(fw),arr:poly([...fw].reverse().concat([...back].reverse().slice(1)))}}
 function poly(p){const cum=[0];for(let i=1;i<p.length;i++)cum.push(cum[i-1]+Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]));const L=cum[cum.length-1];
  return{L,at(s){s=cl(s,0,L);let i=1;while(i<cum.length-1&&cum[i]<s)i++;const t=(s-cum[i-1])/Math.max(1e-6,cum[i]-cum[i-1]),a=p[i-1],b=p[i];return{x:lerp(a[0],b[0],t),z:lerp(a[1],b[1],t),h:hdgOf(b[0]-a[0],b[1]-a[1])}}}}
 /* ---------- per-frame ---------- */
 function update(dt,env){const k=env.night;nightU.value=Math.max(k,env.lowVis?.7:0);timeU.value+=dt;prU.value=env.pr||1;visU.value=env.lowVis?0:1;wetU.value=lerp(wetU.value,env.wet?1:0,1-Math.exp(-dt/4));
  mGlass.emissiveIntensity=k*1.15;mGlass.color.copy(glassBase).multiplyScalar(1-k*.6);poolM.opacity=k*.55;poolC.opacity=k*.5;mLow.emissiveIntensity=k*1.1;mGlassB.emissiveIntensity=k*.7;for(const m of signs)m.emissiveIntensity=.08+k*.95;for(const m of plates)m.emissiveIntensity=.15+k*.9;for(const[o2,v]of spin)o2.rotation.y+=v*dt;if(asrB)asrB.material.opacity=(timeU.value%1.6)<.8?Math.max(k,.3):.12;for(const p of poles){p.sp.visible=k>.05;p.sp.material.opacity=k}
  const blink=(timeU.value%1.6)<.8?1:.15;for(const s of obs){s.visible=k>.05||env.lowVis;s.material.opacity=blink*Math.max(k,.3)}
  for(const m of movers){m.s=(m.s+m.v*dt)%(TL*2+160);const s=m.s,fw=s<TL+80,al=fw?-TL/2-40+s:TL/2+40-(s-TL-80),p=TP(al,fw?m.lane:m.lane+3.5);m.me.position.set(p[0],0,p[1]);m.me.rotation.y=yawF+(fw?Math.PI/2:-Math.PI/2)+Math.PI}
  for(const h of hl){h.sp.visible=k>.1;if(h.sp.visible){const v=new T.Vector3(0,1.2,-2.8).applyEuler(h.me.rotation).add(h.me.position);h.sp.position.copy(v)}}
  upd.forEach(f=>f(k))}
 function dispose(){root.removeFromParent();disp.forEach(x=>x.dispose&&x.dispose())}
 const ouOf=(x,z)=>(x-TC[0])*out[0]+(z-TC[1])*out[1];
 return{root,gates,towerPos,update,dispose,routeFor,TP,out,u:M.u,faceYaw,rws,M,veh,vgeo:VG,vMat,elev:ap.elev||0,ouOf,TH,TD}}
