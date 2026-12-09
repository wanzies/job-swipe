/* Redline 3D: WebGL chase-cam street race for the dashboard's Redline tab.
   Three.js r170 is self-hosted in vendor/ (MIT). Loaded only when the tab opens and WebGL works; the 2D canvas scene stays as fallback.
   No network data, no audio, no storage. All models and textures are generated here (original art). */
import * as T from "./vendor/three-r170.module.min.js";
const SEG=4,RW=7.6,LANES=[-5.4,-1.8,1.8,5.4],CH=40,LW=3.6;
const R=Math.random,rr=(a,b)=>a+R()*(b-a),ri=(a,b)=>Math.floor(rr(a,b+1)),cl=(v,a,b)=>v<a?a:v>b?b:v,lerp=(a,b,t)=>a+(b-a)*t;
const eio=p=>.5-Math.cos(cl(p,0,1)*Math.PI)/2;
const fmt=n=>Math.round(n).toLocaleString("en-US");
/* ---------------- textures (canvas, generated once) ---------------- */
function cnv(w,h){const c=document.createElement("canvas");c.width=w;c.height=h;return[c,c.getContext("2d")]}
function noise(g,w,h,n,a,b,al){for(let i=0;i<n;i++){g.fillStyle=`rgba(${R()<.5?a:b},${al*R()})`;const s=R()*2.2+.6;g.fillRect(R()*w,R()*h,s,s)}}
function tex(c,rep,srgb=true){const t=new T.CanvasTexture(c);if(srgb)t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;if(rep)t.repeat.set(rep[0],rep[1]);return t}
function texAsphalt(){const[c,g]=cnv(512,1024),pxm=512/(RW*2),X=x=>(x+RW)*pxm;g.fillStyle="#3c3c40";g.fillRect(0,0,512,1024);noise(g,512,1024,26000,"22,22,24","96,96,100",.35);
 for(const lx of LANES){[-0.85,.85].forEach(o=>{const gr=g.createLinearGradient(X(lx+o-.45),0,X(lx+o+.45),0);gr.addColorStop(0,"rgba(20,20,22,0)");gr.addColorStop(.5,"rgba(20,20,22,.22)");gr.addColorStop(1,"rgba(20,20,22,0)");g.fillStyle=gr;g.fillRect(X(lx+o-.45),0,X(lx+o+.45)-X(lx+o-.45),1024)})}
 for(let i=0;i<7;i++){g.fillStyle=`rgba(${R()<.5?"35,35,38":"95,95,98"},${rr(.18,.35)})`;g.save();g.translate(R()*512,R()*1024);g.rotate(rr(-.3,.3));g.fillRect(-rr(20,70),-rr(30,120),rr(40,140),rr(60,240));g.restore()}
 g.strokeStyle="rgba(25,25,27,.55)";g.lineWidth=1.4;for(let i=0;i<14;i++){g.beginPath();let x=R()*512,y=R()*1024;g.moveTo(x,y);for(let k=0;k<6;k++){x+=rr(-14,14);y+=rr(6,26);g.lineTo(x,y)}g.stroke()}
 const lw=.15*pxm,worn=(x,y,w,h,col)=>{g.fillStyle=col;g.fillRect(x,y,w,h);g.fillStyle="rgba(86,86,90,.45)";for(let i=0;i<w*h/16;i++)g.fillRect(x+R()*w,y+R()*h,2,2)};
 worn(X(-RW+.35)-lw/2,0,lw,1024,"#e3b62e");worn(X(-RW+.6)-lw/2,0,lw,1024,"#e3b62e");worn(X(RW-.35)-lw/2,0,lw,1024,"#e8e8e2");
 [-LW,0,LW].forEach(x=>worn(X(x)-lw/2,0,lw,1024*3/12,"#ecece6"));return tex(c)}
function texConcrete(){const[c,g]=cnv(256,256);g.fillStyle="#8f8a80";g.fillRect(0,0,256,256);noise(g,256,256,9000,"80,78,72","200,198,190",.35);for(let i=0;i<6;i++){g.fillStyle=`rgba(60,55,50,${rr(.05,.14)})`;g.fillRect(R()*256,0,rr(8,40),256)}g.fillStyle="rgba(40,40,40,.25)";g.fillRect(0,126,256,3);return tex(c)}
function texMetal(){const[c,g]=cnv(256,256);g.fillStyle="#9aa3ad";g.fillRect(0,0,256,256);for(let x=0;x<256;x+=16){const gr=g.createLinearGradient(x,0,x+16,0);gr.addColorStop(0,"rgba(0,0,0,.18)");gr.addColorStop(.5,"rgba(255,255,255,.18)");gr.addColorStop(1,"rgba(0,0,0,.18)");g.fillStyle=gr;g.fillRect(x,0,16,256)}
 for(let i=0;i<10;i++){g.fillStyle=`rgba(120,70,40,${rr(.08,.25)})`;g.fillRect(R()*256,R()*120,rr(3,10),rr(60,200))}noise(g,256,256,3000,"60,60,60","220,220,220",.2);return tex(c)}
function texFacade(){const[c,g]=cnv(256,256);g.fillStyle="#b0a796";g.fillRect(0,0,256,256);noise(g,256,256,4000,"120,110,100","230,225,215",.25);
 const gr=g.createLinearGradient(0,40,0,190);gr.addColorStop(0,"#5d7590");gr.addColorStop(.5,"#2b3a4c");gr.addColorStop(1,"#1b2532");g.fillStyle="#7c776d";g.fillRect(34,36,188,160);g.fillStyle=gr;g.fillRect(42,44,172,144);
 g.fillStyle="rgba(255,255,255,.14)";g.beginPath();g.moveTo(60,188);g.lineTo(120,44);g.lineTo(150,44);g.lineTo(90,188);g.fill();g.fillStyle="#7c776d";g.fillRect(126,44,6,144);g.fillStyle="#8e897e";g.fillRect(28,196,200,10);return tex(c)}
function texGround(){const[c,g]=cnv(256,256);g.fillStyle="#6f6a55";g.fillRect(0,0,256,256);noise(g,256,256,12000,"70,66,50","140,132,100",.4);for(let i=0;i<30;i++){g.fillStyle=`rgba(${R()<.5?"80,100,50":"110,105,80"},${rr(.15,.4)})`;g.beginPath();g.arc(R()*256,R()*256,rr(5,26),0,7);g.fill()}return tex(c)}
function texChevron(){const[c,g]=cnv(256,160);g.fillStyle="#141414";g.fillRect(0,0,256,160);g.fillStyle="#ffd21f";for(let k=0;k<3;k++){const x=30+k*72;g.beginPath();g.moveTo(x,20);g.lineTo(x+34,20);g.lineTo(x+74,80);g.lineTo(x+34,140);g.lineTo(x,140);g.lineTo(x+40,80);g.closePath();g.fill()}
 g.fillStyle="rgba(255,250,200,.9)";for(let k=0;k<3;k++)for(let j=0;j<5;j++){const x=30+k*72+20+Math.abs(j-2)*-14+28,y=36+j*22;g.beginPath();g.arc(x,y,5,0,7);g.fill()}return tex(c)}
function texGreen(txt,sub){const[c,g]=cnv(512,224);g.fillStyle="#0f6a3c";g.fillRect(0,0,512,224);g.strokeStyle="#e9f5ee";g.lineWidth=7;g.strokeRect(10,10,492,204);g.fillStyle="#f4fbf7";g.font='600 74px "Barlow Condensed",Arial,sans-serif';g.textAlign="center";g.fillText(txt,256,100);g.font='600 50px "Barlow Condensed",Arial,sans-serif';g.fillText(sub,256,176);return tex(c)}
function texRad(stops,s=64){const[c,g]=cnv(s,s),gr=g.createRadialGradient(s/2,s/2,0,s/2,s/2,s/2);stops.forEach(([o,col])=>gr.addColorStop(o,col));g.fillStyle=gr;g.fillRect(0,0,s,s);return tex(c)}
function texFlame(){const[c,g]=cnv(64,128),gr=g.createLinearGradient(0,0,0,128);gr.addColorStop(0,"rgba(255,255,255,1)");gr.addColorStop(.25,"rgba(150,230,255,.95)");gr.addColorStop(.6,"rgba(50,110,255,.6)");gr.addColorStop(1,"rgba(30,60,255,0)");g.fillStyle=gr;g.fillRect(0,0,64,128);
 const m=g.createLinearGradient(0,0,64,0);m.addColorStop(0,"rgba(0,0,0,1)");m.addColorStop(.5,"rgba(0,0,0,0)");m.addColorStop(1,"rgba(0,0,0,1)");g.globalCompositeOperation="destination-out";g.fillStyle=m;g.fillRect(0,0,64,128);return tex(c)}
function texSkyline(){const[c,g]=cnv(2048,256);g.clearRect(0,0,2048,256);let x=0;while(x<2048){const w=rr(30,110),h=rr(40,230);g.fillStyle=`rgba(${ri(120,150)},${ri(135,160)},${ri(160,185)},1)`;g.fillRect(x,256-h,w,h);if(R()<.3){g.fillStyle="rgba(110,125,150,1)";g.fillRect(x+w*.4,256-h-rr(10,40),3,40)}x+=w+rr(0,12)}
 g.fillStyle="rgba(190,205,225,.35)";g.fillRect(0,0,2048,256);return tex(c)}
function texSky(){const[c,g]=cnv(4,256),gr=g.createLinearGradient(0,0,0,256);gr.addColorStop(0,"#3f7ccc");gr.addColorStop(.42,"#86b2e2");gr.addColorStop(.5,"#cdd8e2");gr.addColorStop(1,"#bdb6a2");g.fillStyle=gr;g.fillRect(0,0,4,256);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t}
/* ---------------- geometry builder (merged per chunk and material) ---------------- */
class GB{constructor(){this.p=[];this.n=[];this.u=[];this.c=[]}
 tri(a,b,c,ua,ub,uc,col){const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];let nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;const l=Math.hypot(nx,ny,nz)||1;nx/=l;ny/=l;nz/=l;
  this.p.push(...a,...b,...c);for(let i=0;i<3;i++)this.n.push(nx,ny,nz);this.u.push(...ua,...ub,...uc);const k=col||[1,1,1];this.c.push(...k,...k,...k)}
 quad(a,b,c,d,ua,ub,uc,ud,col){this.tri(a,b,c,ua,ub,uc,col);this.tri(a,c,d,ua,uc,ud,col)}
 /* box centred at (x,y0..y0+h,z), size w (local x) by d (local z), yaw; tile = metres per texture repeat */
 box(x,y0,z,w,h,d,yaw,col,tile=4,faces=63){const cs=Math.cos(yaw),sn=Math.sin(yaw),P=(lx,ly,lz)=>[x+lx*cs+lz*sn,y0+ly,z-lx*sn+lz*cs],hw=w/2,hd=d/2,tu=1/tile;
  const v=[P(-hw,0,-hd),P(hw,0,-hd),P(hw,0,hd),P(-hw,0,hd),P(-hw,h,-hd),P(hw,h,-hd),P(hw,h,hd),P(-hw,h,hd)];
  const F=(i,a,b,c,d,uw,uh)=>{if(faces&(1<<i))this.quad(v[a],v[d],v[c],v[b],[0,0],[0,uh*tu],[uw*tu,uh*tu],[uw*tu,0],col)};
  F(0,0,1,5,4,w,h);F(1,2,3,7,6,w,h);F(2,1,2,6,5,d,h);F(3,3,0,4,7,d,h);F(4,4,5,6,7,w,d);F(5,3,2,1,0,w,d)}
 prism(x,y0,z,r,h,sides,col){for(let i=0;i<sides;i++){const a=i/sides*Math.PI*2,b=(i+1)/sides*Math.PI*2,A0=[x+Math.cos(a)*r,y0,z+Math.sin(a)*r],B0=[x+Math.cos(b)*r,y0,z+Math.sin(b)*r],A1=[A0[0],y0+h,A0[2]],B1=[B0[0],y0+h,B0[2]];
  this.quad(B0,A0,A1,B1,[0,0],[1,0],[1,h/4],[0,h/4],col);this.tri([x,y0+h,z],B1,A1,[.5,.5],[0,0],[1,0],col)}}
 mesh(mat){if(!this.p.length)return null;const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(this.p,3));g.setAttribute("normal",new T.Float32BufferAttribute(this.n,3));g.setAttribute("uv",new T.Float32BufferAttribute(this.u,2));g.setAttribute("color",new T.Float32BufferAttribute(this.c,3));g.computeBoundingSphere();const m=new T.Mesh(g,mat);m.matrixAutoUpdate=false;return m}}
/* ---------------- models ---------------- */
function profileShape(pts){const s=new T.Shape();pts.forEach(([x,y],i)=>i?s.lineTo(x,y):s.moveTo(x,y));s.closePath();return s}
function arch(out,cz,r,y0,dir){for(let i=0;i<=8;i++){const a=Math.PI*(dir>0?i/8:1-i/8);out.push([cz+Math.cos(a)*r*(dir>0?1:1)*(dir>0?1:1)*(dir>0?1:1),y0+Math.sin(a)*r*.9])}}
function bodyProfile(L,front,rear,hoodY,deckY,noseY,wr){const h=L/2,p=[[-h,.3],[-h-.03,.62],[-h+.05,deckY-.05],[-h+.45,deckY],[h-front,hoodY],[h-.25,hoodY-.08],[h,noseY],[h+.02,.42],[h-.08,.28]];
 const fa=h-.95,ra=-h+.95;p.push([fa+.5,.28]);for(let i=0;i<=10;i++){const a=i/10*Math.PI;p.push([fa+Math.cos(a)*.5,.28+Math.sin(a)*.52])}p.push([ra+.5,.28]);for(let i=0;i<=10;i++){const a=i/10*Math.PI;p.push([ra+Math.cos(a)*.5,.28+Math.sin(a)*.52])}p.push([-h+.1,.28]);return p}
function extrude(pts,w,bev){const g=new T.ExtrudeGeometry(profileShape(pts),{depth:w,bevelEnabled:!!bev,bevelThickness:bev||0,bevelSize:bev||0,bevelSegments:2,curveSegments:4});g.rotateY(-Math.PI/2);g.translate(w/2,0,0);g.computeVertexNormals();return g}
function wheel(mTire,mRim,r,w){const g=new T.Group(),t=new T.Mesh(new T.CylinderGeometry(r,r,w,22),mTire);t.rotation.z=Math.PI/2;g.add(t);const rim=new T.Mesh(new T.CylinderGeometry(r*.62,r*.62,w+.02,10),mRim);rim.rotation.z=Math.PI/2;g.add(rim);
 for(let i=0;i<5;i++){const s=new T.Mesh(new T.BoxGeometry(w+.03,r*.95,.06),mRim);s.rotation.x=i/5*Math.PI;g.add(s)}return g}
function shadowMesh(tx,w,l){const m=new T.Mesh(new T.PlaneGeometry(w,l),new T.MeshBasicMaterial({map:tx,transparent:true,depthWrite:false,opacity:.85,polygonOffset:true,polygonOffsetFactor:-2}));m.rotation.x=-Math.PI/2;m.position.y=.03;m.renderOrder=1;return m}
function mkPlayer(env,TX){const g=new T.Group(),body=new T.Group();g.add(body);
 const paint=new T.MeshPhysicalMaterial({color:0x121419,metalness:.3,roughness:.36,clearcoat:1,clearcoatRoughness:.06,envMapIntensity:.55});
 const stripe=new T.MeshPhysicalMaterial({color:0xe9e4d6,metalness:.2,roughness:.35,clearcoat:1,clearcoatRoughness:.08});
 const glass=new T.MeshStandardMaterial({color:0x0b1118,metalness:.9,roughness:.08,envMapIntensity:1.5,side:T.DoubleSide}),chrome=new T.MeshStandardMaterial({color:0xd9dde2,metalness:1,roughness:.18}),dark=new T.MeshStandardMaterial({color:0x0c0c0e,roughness:.8});
 const L=4.7,W=1.96,bp=bodyProfile(L,1.25,1.1,.94,.92,.74);const bg=extrude(bp,W,.05);body.add(new T.Mesh(bg,paint));
 const cab=[[-1.5,.9],[-.55,1.3],[.3,1.32],[1.0,.92]],cg=extrude(cab,1.56,.04);body.add(new T.Mesh(cg,paint));
 [-.2,.2].forEach(x=>{const s=new T.Mesh(extrude(bp,.24,.05),stripe);s.scale.set(1,1.012,1.006);s.position.x=x;s.position.y=-.004;body.add(s);const s2=new T.Mesh(extrude(cab,.24,.04),stripe);s2.scale.set(1,1.01,1.008);s2.position.x=x;body.add(s2)});
 const rw=new T.Mesh(new T.PlaneGeometry(1.36,.98),glass);rw.position.set(0,1.12,-1.03);rw.rotation.x=-(Math.PI-Math.atan2(.95,.4));body.add(rw);
 const ws=new T.Mesh(new T.PlaneGeometry(1.36,.8),glass);ws.position.set(0,1.13,.66);ws.rotation.x=-Math.atan2(.7,.4);body.add(ws);
 const sw=profileShape([[-1.3,.97],[-.55,1.26],[.28,1.27],[.9,.97]]);[-1,1].forEach(sd=>{const m=new T.Mesh(new T.ShapeGeometry(sw),glass);m.rotation.y=-Math.PI/2;m.position.x=sd*.8;body.add(m)});
 const tl=new T.MeshBasicMaterial({color:new T.Color(2.2,.12,.08),toneMapped:false}),tlg=[];[-1,1].forEach(sd=>{const m=new T.Mesh(new T.BoxGeometry(.6,.13,.05),tl);m.position.set(sd*.56,.74,-L/2-.03);body.add(m);
  const sp=new T.Sprite(new T.SpriteMaterial({map:TX.glow,color:0xff3020,blending:T.AdditiveBlending,depthWrite:false,transparent:true,opacity:.9}));sp.scale.set(1.1,.6,1);sp.position.set(sd*.56,.74,-L/2-.12);body.add(sp);tlg.push(sp)});
 const bump=new T.Mesh(new T.BoxGeometry(W*.98,.12,.12),chrome);bump.position.set(0,.36,-L/2-.06);body.add(bump);const pan=new T.Mesh(new T.BoxGeometry(W*.8,.16,.08),dark);pan.position.set(0,.5,-L/2-.02);body.add(pan);
 const plate=new T.Mesh(new T.BoxGeometry(.5,.13,.02),new T.MeshStandardMaterial({color:0xe8e6dc,roughness:.6}));plate.position.set(0,.53,-L/2-.07);body.add(plate);
 const lip=new T.Mesh(new T.BoxGeometry(W*.9,.05,.18),paint);lip.position.set(0,.95,-L/2+.18);lip.rotation.x=-.25;body.add(lip);
 const ex=[],fl=[];[-1,1].forEach(sd=>{const e=new T.Mesh(new T.CylinderGeometry(.065,.07,.3,12,1,true),chrome);e.rotation.x=Math.PI/2;e.position.set(sd*.48,.27,-L/2-.08);body.add(e);ex.push(e);
  const f=new T.Mesh(new T.ConeGeometry(.15,1.1,12,1,true),new T.MeshBasicMaterial({map:TX.flame,blending:T.AdditiveBlending,transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false}));f.rotation.x=-Math.PI/2;f.position.set(sd*.48,.27,-L/2-.75);f.visible=false;body.add(f);fl.push(f);
  const fg=new T.Sprite(new T.SpriteMaterial({map:TX.glow,color:0x4aa8ff,blending:T.AdditiveBlending,depthWrite:false,transparent:true}));fg.scale.set(1.2,1.2,1);fg.position.set(sd*.48,.27,-L/2-.25);fg.visible=false;body.add(fg);fl.push(fg)});
 const mT=new T.MeshStandardMaterial({color:0x111113,roughness:.92}),mR=new T.MeshStandardMaterial({color:0x9aa0a8,metalness:.9,roughness:.3});const wh=[];[[-.86,1.45],[.86,1.45],[-.86,-1.45],[.86,-1.45]].forEach(([x,z])=>{const s=new T.Group();s.position.set(x,.39,z);const w=wheel(mT,mR,.39,.32);s.add(w);g.add(s);wh.push({s,w,front:z>0})});
 g.add(shadowMesh(TX.shadow,2.9,5.9));return{g,body,wh,tl,tlg,fl}}
function mkTraffic(type,color,TX,shared){const g=new T.Group(),mat=new T.MeshStandardMaterial({color,metalness:.35,roughness:.45,envMapIntensity:.9});let L=4.5,W=1.85,lh=.75;
 if(type==="van"){L=5;W=2;const b=new T.Mesh(shared.vanBody||(shared.vanBody=new T.BoxGeometry(W,1.75,L)),mat);b.position.y=1.15;g.add(b);const gl=new T.Mesh(shared.vanGl||(shared.vanGl=new T.BoxGeometry(W*.85,.5,.02)),shared.glass);gl.position.set(0,1.55,-L/2-.01);g.add(gl);lh=.9}
 else if(type==="truck"){L=8;W=2.4;const b=new T.Mesh(shared.trBody||(shared.trBody=new T.BoxGeometry(W,2.9,L-1.2)),mat);b.position.set(0,2.0,-.5);g.add(b);const cab=new T.Mesh(shared.trCab||(shared.trCab=new T.BoxGeometry(W*.95,2.2,1.6)),shared.cabMat);cab.position.set(0,1.6,L/2-.9);g.add(cab);
  const bar=new T.Mesh(shared.trBar||(shared.trBar=new T.BoxGeometry(W,.18,.1)),shared.dark);bar.position.set(0,.45,-L/2+.1);g.add(bar);lh=.75}
 else{const bp=bodyProfile(L,1.15,.9,.9,.98,.72);g.add(new T.Mesh(shared.sedB||(shared.sedB=extrude(bp,W,.04)),mat));const cab=[[-1.35,.95],[-.75,1.36],[.45,1.38],[1.05,.9]];g.add(new T.Mesh(shared.sedC||(shared.sedC=extrude(cab,1.5,.03)),mat));
  const gl=new T.Mesh(shared.sedG||(shared.sedG=new T.PlaneGeometry(1.25,.5)),shared.glass);gl.position.set(0,1.16,-1.06);gl.rotation.x=-(Math.PI-Math.atan2(.6,.41));g.add(gl);
  [-1,1].forEach(sd=>{const m=new T.Mesh(shared.sedS||(shared.sedS=new T.ShapeGeometry(profileShape([[-1.2,1.0],[-.72,1.3],[.42,1.32],[.92,.98]]))),shared.glass);m.rotation.y=-Math.PI/2;m.position.x=sd*.76;g.add(m)})}
 [-1,1].forEach(sd=>{const m=new T.Mesh(shared.tlG||(shared.tlG=new T.BoxGeometry(.38,.14,.05)),shared.tl);m.position.set(sd*(W/2-.3),lh,-(type==="truck"?L/2-.05:L/2)-.03);g.add(m)});
 const wr=type==="truck"?.5:.36,wz=type==="truck"?[2.6,-1.6,-2.9]:[L/2-1,-(L/2-1)];wz.forEach(z=>[-1,1].forEach(sd=>{const w=new T.Mesh(shared["wh"+wr]||(shared["wh"+wr]=new T.CylinderGeometry(wr,wr,.3,14)),shared.tire);w.rotation.z=Math.PI/2;w.position.set(sd*(W/2-.12),wr,z);g.add(w)}));
 g.add(shadowMesh(TX.shadow,W+.9,L+1.2));return{g,L,W}}
/* ---------------- main ---------------- */
export function create(opt){
 const wrap=opt.wrap,RM=!!opt.RM,mobile=Math.min(innerWidth,innerHeight)<700||/iPhone|iPad|Android/.test(navigator.userAgent);
 const cv=document.createElement("canvas");cv.className="rc3-cv";cv.setAttribute("role","img");cv.setAttribute("aria-label","3D street race seen from behind a dark muscle car with light racing stripes, driving itself under concrete overpasses past traffic. Tap to boost.");
 let ren;try{ren=new T.WebGLRenderer({canvas:cv,antialias:!mobile,powerPreference:"high-performance",stencil:false});if(!ren.getContext())throw 0}catch(e){return null}
 wrap.insertBefore(cv,wrap.firstChild);cv.addEventListener("webglcontextlost",e=>{e.preventDefault();opt.onLost&&opt.onLost()});
 ren.outputColorSpace=T.SRGBColorSpace;ren.toneMapping=T.ACESFilmicToneMapping;ren.toneMappingExposure=.92;
 let pr=Math.min(devicePixelRatio||1,mobile?1.5:1.75),prMax=pr,slowT=0,fastT=0;ren.setPixelRatio(pr);
 const TX={asphalt:texAsphalt(),conc:texConcrete(),metal:texMetal(),facade:texFacade(),ground:texGround(),chev:texChevron(),green:[texGreen("CITY CENTRE","EXIT 12  ↑"),texGreen("HARBOUR","DOCKS 3  ↗"),texGreen("RING ROAD","NORTH  ↑")],
  glow:texRad([[0,"rgba(255,255,255,1)"],[.25,"rgba(255,255,255,.5)"],[1,"rgba(255,255,255,0)"]]),smoke:texRad([[0,"rgba(235,235,235,.9)"],[.5,"rgba(220,220,220,.4)"],[1,"rgba(210,210,210,0)"]]),shadow:texRad([[0,"rgba(0,0,0,.75)"],[.55,"rgba(0,0,0,.45)"],[1,"rgba(0,0,0,0)"]]),flame:texFlame(),skyline:texSkyline(),sky:texSky()};
 const scene=new T.Scene(),FOGC=new T.Color(0xbfc6cc);scene.fog=new T.Fog(FOGC,40,mobile?330:430);scene.background=FOGC.clone();
 const cam=new T.PerspectiveCamera(60,1,.3,700);scene.add(cam);
 /* sky dome + skyline ring (follow camera) */
 const sky=new T.Mesh(new T.SphereGeometry(650,24,12),new T.MeshBasicMaterial({map:TX.sky,side:T.BackSide,fog:false,depthWrite:false}));sky.renderOrder=-2;scene.add(sky);
 TX.skyline.repeat.set(3,1);const ring=new T.Mesh(new T.CylinderGeometry(560,560,120,40,1,true),new T.MeshBasicMaterial({map:TX.skyline,side:T.BackSide,transparent:true,fog:false,depthWrite:false}));ring.position.y=40;ring.renderOrder=-1;scene.add(ring);
 /* environment for paint reflections */
 const envS=new T.Scene();envS.add(new T.Mesh(new T.SphereGeometry(50,24,12),new T.MeshBasicMaterial({map:TX.sky,side:T.BackSide})));const bm=new T.MeshBasicMaterial({color:new T.Color(6,6,6)});[[0,30,0,40,1,40],[30,12,10,1,10,30],[-30,10,-10,1,8,26]].forEach(([x,y,z,a,b,c])=>{const m=new T.Mesh(new T.BoxGeometry(a,b,c),bm);m.position.set(x,y,z);envS.add(m)});
 const gnd=new T.Mesh(new T.PlaneGeometry(200,200),new T.MeshBasicMaterial({color:0x4a4640}));gnd.rotation.x=-Math.PI/2;gnd.position.y=-2;envS.add(gnd);
 const pm=new T.PMREMGenerator(ren);scene.environment=pm.fromScene(envS,.04).texture;pm.dispose();
 const hemi=new T.HemisphereLight(0xc6d8f5,0x5e4e3c,.95),sun=new T.DirectionalLight(0xffe4c0,2.1);sun.position.set(-40,80,30);scene.add(hemi,sun,sun.target);
 /* materials */
 TX.asphalt.repeat.set(1,1);const M={road:new T.MeshStandardMaterial({map:TX.asphalt,color:0x9c9c9c,roughness:.74,metalness:.04}),conc:new T.MeshStandardMaterial({map:TX.conc,vertexColors:true,roughness:.9}),metal:new T.MeshStandardMaterial({map:TX.metal,vertexColors:true,roughness:.6,metalness:.3}),
  fac:new T.MeshStandardMaterial({map:TX.facade,vertexColors:true,roughness:.7}),plain:new T.MeshStandardMaterial({vertexColors:true,roughness:.85}),ground:new T.MeshStandardMaterial({map:TX.ground,roughness:1}),
  chev:new T.MeshBasicMaterial({map:TX.chev,toneMapped:false,color:new T.Color(1.35,1.35,1.35)}),light:new T.MeshBasicMaterial({color:new T.Color(3,2.5,1.6),toneMapped:false}),green:TX.green.map(t=>new T.MeshStandardMaterial({map:t,roughness:.6,emissive:0x0a2a18})),
  glowP:new T.PointsMaterial({map:TX.glow,color:0xffc36b,size:2.6,sizeAttenuation:true,transparent:true,depthWrite:false,blending:T.AdditiveBlending,fog:true}),glowY:new T.PointsMaterial({map:TX.glow,color:0xffd23a,size:1.5,sizeAttenuation:true,transparent:true,depthWrite:false,blending:T.AdditiveBlending})};
 for(const k of ["road","conc","metal","fac","plain","ground","chev"])M[k].side=T.DoubleSide;M.green.forEach(m=>m.side=T.DoubleSide);
 /* ---------- endless path ---------- */
 const pts=[];let pBase=0,OX=0,OZ=0;const G={x:0,z:0,h:0,sec:null,cov:0,covGap:40,gant:90,blk:[null,null],i:0};
 function newSec(){const t=R();let k=0,n=ri(18,55);if(t<.3)k=0;else if(t<.68)k=1/rr(240,480);else{k=1/rr(75,110);n=Math.min(n,Math.floor(1.5/(k*SEG)))}
  let sg=R()<.5?-1:1;if(Math.abs(G.h)>.5&&R()<.8)sg=G.h>0?1:-1;G.sec={k:k*sg,n,e:Math.max(6,Math.round(n*.35)),j:0};G.sec.N=G.sec.n+2*G.sec.e}
 function side(si){let b=G.blk[si];if(!b||b.n<=0){const r=R();b=G.blk[si]={n:ri(5,9),first:true,type:si===0?(r<.62?"ware":r<.8?"tank":"yard"):(r<.6?"bld":r<.8?"shop":"trees"),h:si===0?rr(7,14):rr(10,34),d:rr(16,34),set:rr(6,12),col:ri(0,4)}}b.n--;const o={...b,first:b.first};b.first=false;return o}
 function genPt(){if(!G.sec||G.sec.j>=G.sec.N)newSec();const S=G.sec,j=S.j++;const k=j<S.e?S.k*eio(j/S.e):j<S.e+S.n?S.k:S.k*(1-eio((j-S.e-S.n)/S.e));
  let cov=false;if(G.cov>0){G.cov--;cov=true}else if(--G.covGap<=0){G.cov=ri(14,32);G.covGap=ri(70,150)}
  let gant=false;if(!cov&&--G.gant<=0){gant=true;G.gant=ri(90,170)}
  pts.push({x:G.x,z:G.z,h:G.h,k,cov,gant,i:G.i++,L:side(0),R:side(1)});G.h-=k*SEG;G.x+=Math.sin(G.h)*SEG;G.z+=Math.cos(G.h)*SEG}
 const pt=i=>{while(pBase+pts.length<=i+1)genPt();return pts[i-pBase]};
 function at(d,x,o){const f=d/SEG,i=Math.floor(f),t=f-i,a=pt(i),b=pt(i+1),h=a.h+(b.h-a.h)*t;o.x=a.x+(b.x-a.x)*t-Math.cos(h)*x-OX;o.z=a.z+(b.z-a.z)*t+Math.sin(h)*x-OZ;o.h=h;return o}
 /* ---------- chunks ---------- */
 const chunks=new Map(),WC=[[1,1,1],[.92,.95,1],[1,.95,.88],[.88,.92,.86],[.96,.9,.92]],FC=[[1,1,1],[.95,.88,.8],[.85,.9,.95],[1,.97,.9],[.9,.86,.84]];
 function buildChunk(ci){const i0=ci*CH,o=pt(i0),ox=o.x,oz=o.z,B={road:new GB(),conc:new GB(),metal:new GB(),fac:new GB(),plain:new GB(),ground:new GB(),chev:new GB(),light:new GB(),g0:new GB(),g1:new GB(),g2:new GB()},glow=[],glowY=[];
  const L=(p,x,y)=>[p.x-Math.cos(p.h)*x-ox,y,p.z+Math.sin(p.h)*x-oz];const vOff=((i0*SEG)/12)%1;
  const strip=(b,xa,xb,ya,yb,tu,col,flip,vt=12)=>{for(let i=i0;i<i0+CH;i++){const p=pt(i),q=pt(i+1),va=(i-i0)*SEG/vt+(vt===12?vOff:0),vb=va+SEG/vt,ua=tu?xa/tu:0,ub=tu?xb/tu:1;
   const a=L(p,xa,ya),bb=L(p,xb,yb),c=L(q,xb,yb),d=L(q,xa,ya);if(flip)b.quad(a,d,c,bb,[ua,va],[ua,vb],[ub,vb],[ub,va],col);else b.quad(a,bb,c,d,[ua,va],[ub,va],[ub,vb],[ua,vb],col)}};
  strip(B.road,-RW,RW,0,0,0,null,true);
  [-1,1].forEach(s=>{const e=s*RW,e2=s*(RW+.35),e3=s*(RW+4.2);const fl=s>0;strip(B.conc,e,e,0,.2,0,[.75,.75,.72],!fl,4);strip(B.conc,e,e2,.2,.2,4,[.95,.95,.92],fl,4);strip(B.conc,e2,e3,.2,.2,4,[.8,.79,.76],fl,4);strip(B.conc,e3,e3,.2,0,0,[.6,.6,.58],!fl,4);strip(B.ground,e3,s*(RW+95),0,-.02,8,null,fl,8)});
  for(let i=i0;i<i0+CH;i++){const p=pt(i),q=pt(i+1),yaw=p.h,P=(x,y,z=0)=>{const a=L(p,x,y);return[a[0]+Math.sin(yaw)*z,a[1],a[2]+Math.cos(yaw)*z]};
   if(p.cov){const W2=RW+16,ya=7.4,yb=8.8,cc=[.62,.62,.6];B.conc.quad(L(p,-W2,ya),L(q,-W2,ya),L(q,W2,ya),L(p,W2,ya),[0,0],[0,1],[8,1],[8,0],cc);B.conc.quad(L(p,-W2,yb),L(p,W2,yb),L(q,W2,yb),L(q,-W2,yb),[0,0],[8,0],[8,1],[0,1],[.85,.85,.82]);
    const prev=i>0?pt(i-1):{cov:false};if(!prev.cov)B.conc.quad(L(p,-W2,ya-.6),L(p,W2,ya-.6),L(p,W2,yb),L(p,-W2,yb),[0,0],[10,0],[10,.6],[0,.6],[.9,.9,.86]);
    if(i%3===0){[-1,1].forEach(s=>{const c=P(s*(RW+1.6),0);B.conc.box(c[0],0,c[2],1.1,ya,1.1,yaw,[.82,.82,.8],3)});const c=P(0,ya-.7);B.conc.box(c[0],ya-.75,c[2],RW*2+8,.75,.7,yaw,[.7,.7,.68],4)}
    if(i%2===0)for(const lx of [-6,-3,0,3,6]){const c=P(lx,ya-.06);B.light.box(c[0],ya-.1,c[2],.9,.08,.5,yaw,null);glow.push(c[0],ya-.35,c[2])}}
   if(!p.cov&&i%10===0)[-1,1].forEach(s=>{const c=P(s*(RW+1.0),0);B.plain.box(c[0],0,c[2],.2,9,.2,yaw,[.45,.47,.5]);const a=P(s*(RW-.8),8.8);B.plain.box(a[0],8.8,a[2],3.6,.14,.14,yaw,[.45,.47,.5]);const l=P(s*(RW-2.4),8.6);B.light.box(l[0],8.55,l[2],.7,.12,.35,yaw,null)});
   const ak=Math.abs(p.k);if(ak>1/260&&i%2===0&&!p.cov){const s=p.k>0?-1:1,c=P(s*(RW+.75),0);B.plain.box(c[0],0,c[2],.1,1.1,.1,yaw,[.3,.3,.3]);const fz=.06;const a=P(s*(RW+.75)-.7,1.1,-fz),b=P(s*(RW+.75)+.7,1.1,-fz),cc=P(s*(RW+.75)+.7,2.1,-fz),dd=P(s*(RW+.75)-.7,2.1,-fz);
    if(p.k>0)B.chev.quad(b,a,dd,cc,[0,0],[1,0],[1,1],[0,1]);else B.chev.quad(b,a,dd,cc,[1,0],[0,0],[0,1],[1,1]);const g=P(s*(RW+.75),1.6,-.2);glowY.push(...g)}
   else if(!p.cov&&R()<.05){for(let k=0;k<3;k++){const xx=-(RW+5.5+k*1.6),a=P(xx-.7,1.2),b=P(xx+.7,1.2),cc=P(xx+.7,2.2),dd=P(xx-.7,2.2);B.chev.quad(b,a,dd,cc,[0,0],[1,0],[1,1],[0,1]);const g=P(xx,1.7,-.2);glowY.push(...g);const c=P(xx,0);B.plain.box(c[0],0,c[2],.1,1.2,.1,yaw,[.3,.3,.3])}}
   if(p.gant){[-1,1].forEach(s=>{const c=P(s*(RW+1.2),0);B.plain.box(c[0],0,c[2],.4,7.4,.4,yaw,[.55,.57,.6])});const b=P(0,7);B.plain.box(b[0],7,b[2],RW*2+3,.5,.4,yaw,[.55,.57,.6]);const gi=ri(0,2),x0=1,x1=6.8,a=P(x0,5.2,-.25),bb=P(x1,5.2,-.25),cc=P(x1,7.9,-.25),dd=P(x0,7.9,-.25);B["g"+gi].quad(bb,a,dd,cc,[1,0],[0,0],[0,1],[1,1])}
   [0,1].forEach(si=>{const sd=si?1:-1,b=si?p.R:p.L;if(!b.first||p.cov)return;const len=b.n*SEG+SEG*ri(4,7),cx=sd*(RW+4.2+b.set+b.d/2),c=P(cx,0,len/2-2);
    if(b.type==="ware"){B.metal.box(c[0],0,c[2],b.d,b.h,len,yaw,WC[b.col],6,47);B.plain.box(c[0],b.h,c[2],b.d+.6,.4,len+.6,yaw,[.5,.5,.52]);const dz=P(sd*(RW+4.2+b.set-.05),0,len/2-2);B.plain.box(dz[0],0,dz[2],.1,4.2,4.5,yaw,[.25,.27,.3])}
    else if(b.type==="tank"){for(let k=0;k<2;k++){const t=P(cx+sd*k*2,0,k*9);B.plain.prism(t[0],0,t[2],3.6,rr(7,11),10,[.92,.92,.9])}const w=P(sd*(RW+4.6),0,len/2-2);B.conc.box(w[0],0,w[2],.3,1.0,len,yaw,[.8,.8,.78],3)}
    else if(b.type==="yard"){const w=P(sd*(RW+4.6),0,len/2-2);B.conc.box(w[0],0,w[2],.3,1.4,len,yaw,[.78,.78,.75],3);for(let k=0;k<3;k++){const t=P(cx+rr(-5,5),0,rr(0,len));B.metal.box(t[0],0,t[2],2.5,2.6,6,yaw+rr(-.3,.3),[[.7,.3,.25],[.25,.4,.65],[.3,.55,.35]][k%3],3)}}
    else if(b.type==="bld"){B.fac.box(c[0],0,c[2],b.d,b.h,len,yaw,FC[b.col],4,47);B.plain.box(c[0],b.h,c[2],b.d,.5,len,yaw,[.45,.44,.42])}
    else if(b.type==="shop"){B.fac.box(c[0],0,c[2],b.d,5,len,yaw,FC[b.col],4,47);const aw=P(sd*(RW+4.2+b.set-.6),3.2,len/2-2);B.plain.box(aw[0],3.2,aw[2],1.4,.2,len*.9,yaw,[[.75,.2,.18],[.2,.35,.6],[.85,.6,.15]][b.col%3])}
    else{for(let k=0;k<4;k++){const t=P(sd*(RW+6+rr(0,6)),0,k*len/4);B.plain.box(t[0],0,t[2],.35,2.4,.35,yaw,[.35,.25,.18]);const tr=rr(1.5,2.1),gc=rr(.85,1.15);B.plain.prism(t[0],2,t[2],tr,1.7,7,[.26*gc,.42*gc,.19*gc]);B.plain.prism(t[0],3.7,t[2],tr*.72,1.1,7,[.3*gc,.49*gc,.22*gc]);B.plain.prism(t[0],4.8,t[2],tr*.38,.6,6,[.33*gc,.52*gc,.24*gc])}}});
   if(!p.cov&&i%12===6){const c=P(-(RW+3.2),0);B.plain.box(c[0],0,c[2],.26,10,.26,yaw,[.38,.3,.22]);B.plain.box(c[0],8.8,c[2],2.6,.16,.16,yaw,[.38,.3,.22])}}
  const grp=new T.Group();const mm={road:M.road,conc:M.conc,metal:M.metal,fac:M.fac,plain:M.plain,ground:M.ground,chev:M.chev,light:M.light,g0:M.green[0],g1:M.green[1],g2:M.green[2]};
  for(const k in B){const m=B[k].mesh(mm[k]);if(m){m.updateMatrix();if(k==="road")m.renderOrder=0;grp.add(m)}}
  if(glow.length){const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(glow,3));grp.add(new T.Points(g,M.glowP))}
  if(glowY.length){const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(glowY,3));grp.add(new T.Points(g,M.glowY))}
  grp.userData={ox,oz};grp.position.set(ox-OX,0,oz-OZ);scene.add(grp);chunks.set(ci,grp)}
 function dropChunk(ci){const g=chunks.get(ci);if(!g)return;g.traverse(o=>{if(o.geometry)o.geometry.dispose()});scene.remove(g);chunks.delete(ci)}
 let AHEAD=mobile?3:4;
 function chunksTick(d,force){const c0=Math.floor(d/SEG/CH);let built=0;for(let c=c0-1;c<=c0+AHEAD;c++)if(!chunks.has(c)&&c>=0){if(built&&!force)break;buildChunk(c);built++}
  for(const k of [...chunks.keys()])if(k<c0-1||k>c0+AHEAD+1)dropChunk(k);const keep=c0*CH-CH-4;while(pts.length&&pBase<keep){pts.shift();pBase++}}
 /* ---------- player, traffic, fx ---------- */
 const PL=mkPlayer(scene.environment,TX);scene.add(PL.g);
 const shared={glass:new T.MeshStandardMaterial({color:0x10161e,metalness:.85,roughness:.12,side:T.DoubleSide}),tl:new T.MeshBasicMaterial({color:new T.Color(1.6,.1,.06),toneMapped:false}),tire:new T.MeshStandardMaterial({color:0x121214,roughness:.9}),cabMat:new T.MeshStandardMaterial({color:0xd8d6cf,roughness:.5}),dark:new T.MeshStandardMaterial({color:0x222,roughness:.8})};
 const TYPES=[["sedan",0x2f5d3c],["sedan",0x6b1d24],["sedan",0xb9bdc2],["sedan",0x1f3f78],["van",0xe9e7e0],["truck",0x2a5a9e],["sedan",0x2f5d3c],["van",0x8a9097],["truck",0xd9d5c9],["sedan",0x9a7b2c]];
 const pool=TYPES.map(([t,c])=>mkTraffic(t,c,TX,shared));
 const P={d:30,x:LANES[1],lane:1,v:40,lv:0,slip:0,roll:0,drift:0,dPts:0,bT:0,meter:.3,score:0,nm:0,chain:0,chainT:0,t:0,laneT:3,brake:0,cov:0,spin:0,fov:60,camH:0};let cars=[];
 const tmp={x:0,z:0,h:0},tmp2={x:0,z:0,h:0};
 function laneFree(l,a,b){return!cars.some(c=>c.lane===l&&c.d>a&&c.d<b)}
 function spawn(dmin,dmax){for(let t=0;t<8;t++){const d=rr(dmin,dmax),l=ri(0,3);if(!laneFree(l,d-26,d+26))continue;let busy=0;for(let k=0;k<4;k++)if(!laneFree(k,d-22,d+22))busy++;if(busy>=2)continue;
  const free=pool.filter(m=>!m.used);if(!free.length)return;const m=free[ri(0,free.length-1)];m.used=true;scene.add(m.g);cars.push({d,lane:l,x:LANES[l]+rr(-.3,.3),v:rr(20,34)*(m.L>6?.85:1),m,pass:false});return}}
 const nWant=mobile?8:10;
 function traffic(dt){cars.forEach(c=>c.d+=c.v*dt);cars=cars.filter(c=>{if(c.d<P.d-25){c.m.used=false;scene.remove(c.m.g);return false}return true});
  let n=0;while(cars.length<nWant&&n++<3)spawn(P.d+Math.max(160,(mobile?260:330)-40),P.d+(mobile?300:380))}
 function ahead(l,look){let d=1e9,v=0;for(const c of cars){const dz=c.d-P.d;if(dz>-7&&dz<look&&Math.abs(c.x-LANES[l])<2.3&&dz<d){d=dz;v=c.v}}return[d,v]}
 /* smoke sprites */
 const smk=[];for(let i=0;i<(mobile?36:56);i++){const s=new T.Sprite(new T.SpriteMaterial({map:TX.smoke,transparent:true,depthWrite:false,opacity:0,color:0xdedede}));s.visible=false;scene.add(s);smk.push({s,a:0,vx:0,vz:0,vy:0,sc:1})}let smkI=0;
 /* skid marks: ring buffer ribbons */
 const SKN=700,skP=new Float32Array(SKN*18),skG=new T.BufferGeometry();skG.setAttribute("position",new T.BufferAttribute(skP,3));skG.setDrawRange(0,0);const skM=new T.Mesh(skG,new T.MeshBasicMaterial({color:0x0a0a0a,transparent:true,opacity:.6,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}));skM.frustumCulled=false;skM.renderOrder=1;scene.add(skM);
 let skI=0,skCount=0;const skLast=[null,null];
 function skid(k,x,z,h){const L=skLast[k];if(L&&Math.hypot(x-L[0],z-L[1])<.6)return;if(L){const w=.14,cx=Math.cos(h)*w,sz=Math.sin(h)*w,o=skI*18,y=.025,v=[L[0]-cx,y,L[1]+sz,L[0]+cx,y,L[1]-sz,x+cx,y,z-sz,L[0]-cx,y,L[1]+sz,x+cx,y,z-sz,x-cx,y,z+sz];skP.set(v,o);skI=(skI+1)%SKN;skCount=Math.min(SKN,skCount+1);skG.setDrawRange(0,skCount*6);skG.attributes.position.needsUpdate=true}skLast[k]=[x,z]}
 /* speed streaks attached to the camera */
 const STN=40,stP=new Float32Array(STN*6),stG=new T.BufferGeometry();stG.setAttribute("position",new T.BufferAttribute(stP,3));const streaks=new T.LineSegments(stG,new T.LineBasicMaterial({color:0xcfefff,transparent:true,opacity:0,blending:T.AdditiveBlending,depthWrite:false,fog:false}));streaks.frustumCulled=false;cam.add(streaks);
 const st=[];for(let i=0;i<STN;i++)st.push({a:R()*Math.PI*2,r:rr(.9,2.2),z:-rr(2,14)});
 /* ---------- HUD (DOM) ---------- */
 const hud=document.createElement("div");hud.className="r3-hud";hud.innerHTML=`<div class="r3-p r3-tl"><span>NEAR MISSES</span><b id="r3nm">0</b></div><div class="r3-p r3-tc"><span>SCORE</span><b id="r3sc">0</b></div><div class="r3-p r3-tr"><b id="r3tm">0:00</b><span>TIME</span></div>
  <div class="r3-pop" id="r3pop" aria-hidden="true"><i class="r3-ico"></i><em id="r3pa"></em><strong id="r3pb"></strong><b id="r3pc"></b></div>
  <div class="r3-bl"><div class="r3-tag" id="r3dr">DRIFT <i>★</i></div><div class="r3-tag" id="r3ms">NEAR MISS <i>★</i></div><div class="r3-boost" id="r3bo"><u id="r3bf"></u><span id="r3bl">BOOST</span></div></div>
  <div class="r3-spd"><span>MPH</span><b id="r3mph">0</b></div><div class="r3-hint" id="r3hint">Tap the road to boost</div>`;
 wrap.appendChild(hud);const $h=id=>hud.querySelector("#"+id),H={nm:$h("r3nm"),sc:$h("r3sc"),tm:$h("r3tm"),pop:$h("r3pop"),pa:$h("r3pa"),pb:$h("r3pb"),pc:$h("r3pc"),dr:$h("r3dr"),ms:$h("r3ms"),bf:$h("r3bf"),bo:$h("r3bo"),bl:$h("r3bl"),mph:$h("r3mph"),hint:$h("r3hint")},HC={};
 const setT=(k,v)=>{if(HC[k]!==v){HC[k]=v;H[k].textContent=v}};let popT=0,msT=0;
 function pop(a,b,c,col){H.pa.textContent=a||"";H.pb.textContent=b;H.pc.textContent=c||"";H.pop.style.setProperty("--pc",col||"#ffd43b");H.pop.classList.remove("on");void H.pop.offsetWidth;H.pop.classList.add("on");popT=1.9}
 const CH_N=["","","DOUBLE","TRIPLE","QUAD"];
 cv.addEventListener("click",()=>{hintT=0;if(P.bT<=0&&P.meter>=.25){P.bT=3.8*P.meter;pop("","BOOST!","","#5fe3ff")}});let hintT=6;
 /* ---------- update ---------- */
 function update(dt){P.t+=dt;hintT-=dt;const pp=pt(Math.floor(P.d/SEG)),k=pp.k,ak=Math.abs(k),boosting=P.bT>0;
  let tv=(RM?36:60)-cl(ak*SEG*900,0,10);if(boosting)tv=RM?44:79;const look=P.v*1.3+18;
  const[d0]=ahead(P.lane,look);P.laneT-=dt;if(d0<look||P.laneT<0){let best=P.lane,bd=d0;[P.lane-1,P.lane+1].forEach(l=>{if(l<0||l>3)return;const[d]=ahead(l,look*1.1);if(d>bd+12){bd=d;best=l}});if(best!==P.lane&&(d0<look||bd>=1e9))P.lane=best;if(P.laneT<0)P.laneT=rr(2.5,6)}
  const[d1,v1]=ahead(P.lane,look);P.brake=0;if(d1<look*.8&&Math.abs(P.x-LANES[P.lane])<2.2){tv=Math.min(tv,v1+(d1-12)*1.1);P.brake=1}
  P.v+=(cl(tv,15,82)-P.v)*Math.min(1,dt*(tv<P.v?2.4:.8));P.d+=P.v*dt;
  const wantD=!RM&&ak>1/125&&P.v>42?1:0;P.drift+=(wantD-P.drift)*Math.min(1,dt*(wantD?2.4:1.6));
  const tx=cl(LANES[P.lane]-Math.sign(k)*.9*P.drift,-5.6,5.6),dv=cl((tx-P.x)*2.6,-7,7);P.lv+=(dv-P.lv)*Math.min(1,dt*5);P.x=cl(P.x+P.lv*dt,-5.9,5.9);
  P.slip+=((Math.sign(k)*.44*P.drift+P.lv*.035)-P.slip)*Math.min(1,dt*4);P.roll+=((Math.sign(k)*Math.min(1,ak*110)*.045+P.lv*.006)-P.roll)*Math.min(1,dt*5);
  if(P.drift>.5)P.dPts+=dt*P.v*14;else if(P.dPts>0&&P.drift<.25){const pts=Math.round(P.dPts/10)*10;if(pts>=200){P.score+=pts;P.meter=Math.min(1,P.meter+.22);pop("","DRIFT!",fmt(pts),"#ff9a3c")}P.dPts=0}
  cars.forEach(c=>{if(!c.pass&&c.d<P.d){c.pass=true;const dx=Math.abs(c.x-P.x);if(dx<3.75&&P.v-c.v>6){P.chain=P.chainT>0?P.chain+1:1;P.chainT=3.5;P.nm++;const pts=Math.round((250+(3.75-dx)*160)/10)*10*(c.m.L>6?1.5:1)*P.chain;P.score+=pts;P.meter=Math.min(1,P.meter+.14);msT=1.4;
   pop(P.chain>1?(CH_N[P.chain]||P.chain+"×"):"","NEAR MISS!",fmt(pts),"#ffd43b")}}});P.chainT-=dt;msT-=dt;
  if(P.bT>0){P.bT-=dt;P.meter=Math.max(0,P.meter-dt/3.8);if(P.meter<=0)P.bT=0}else if(P.meter>=1&&ak<1/140){P.bT=3.8;pop("","BOOST!","","#5fe3ff")}
  P.score+=dt*P.v*(boosting?4:2);P.spin+=P.v*dt/.39;traffic(dt);chunksTick(P.d)}
 /* ---------- render ---------- */
 const cpos=new T.Vector3(),clook=new T.Vector3(),cl0=new T.Vector3(),camInit={v:false};
 function place(){at(P.d,P.x,tmp);const h=tmp.h-P.slip;PL.g.position.set(tmp.x,0,tmp.z);PL.g.rotation.set(0,h,0);PL.body.rotation.set(0,0,P.roll);PL.body.position.y=RM?0:Math.sin(P.t*23)*.006*P.v/60;
  PL.wh.forEach(w=>{w.w.rotation.x=P.spin;w.s.rotation.y=w.front?P.slip*.9-P.lv*.02:0});
  const br=P.brake?1.6:1;PL.tl.color.setRGB(2.2*br,.12,.08);PL.tlg.forEach(s=>s.material.opacity=P.brake?1:.75);
  const bo=P.bT>0&&!RM;PL.fl.forEach((f,i)=>{f.visible=bo;if(bo){if(f.isSprite){f.material.opacity=.7+R()*.3}else{const s=.8+R()*.45;f.scale.set(1,s,1);f.position.z=-2.35-.55*s}}});
  for(const c of cars){at(c.d,c.x,tmp2);c.m.g.position.set(tmp2.x,0,tmp2.z);c.m.g.rotation.y=tmp2.h}
  /* rear wheel fx */
  if(P.drift>.45){[-1,1].forEach((sd,k)=>{const lx=sd*.86,lz=-1.45,cs=Math.cos(h),sn=Math.sin(h),wx=tmp.x-cs*lx+sn*lz,wz=tmp.z+sn*lx+cs*lz;skid(k,wx,wz,h);
    if(R()<(mobile?.5:.8)){const s=smk[smkI];smkI=(smkI+1)%smk.length;s.s.visible=true;s.s.position.set(wx,.4,wz);s.a=.55;s.sc=1.2;s.vx=-sn*rr(-3,3)+rr(-1,1);s.vz=-cs*rr(-3,3)+rr(-1,1);s.vy=rr(.6,1.6)}})}else{skLast[0]=skLast[1]=null}
  const at2=P.d;at(at2,0,tmp2)}
 function fx(dt){for(const s of smk){if(!s.s.visible)continue;s.a-=dt*.5;if(s.a<=0){s.s.visible=false;continue}s.sc+=dt*5;s.s.scale.set(s.sc,s.sc,1);s.s.position.x+=s.vx*dt;s.s.position.z+=s.vz*dt;s.s.position.y+=s.vy*dt;s.s.material.opacity=s.a}
  const bo=P.bT>0&&!RM,op=streaks.material.opacity+((bo?.55:0)-streaks.material.opacity)*Math.min(1,dt*6);streaks.material.opacity=op;
  if(op>.01){for(let i=0;i<STN;i++){const q=st[i];q.z+=dt*60;if(q.z>-.5){q.z=-rr(10,16);q.a=R()*Math.PI*2;q.r=rr(.9,2.4)}const x=Math.cos(q.a)*q.r,y=Math.sin(q.a)*q.r*.65,o=i*6;stP[o]=x;stP[o+1]=y;stP[o+2]=q.z;stP[o+3]=x*1.04;stP[o+4]=y*1.04;stP[o+5]=q.z-2.2}stG.attributes.position.needsUpdate=true}
  const cov=pt(Math.floor((P.d+2)/SEG)).cov?1:0;P.cov+=(cov-P.cov)*Math.min(1,dt*3);hemi.intensity=lerp(.95,.42,P.cov);sun.intensity=lerp(2.1,.22,P.cov);ren.toneMappingExposure=lerp(.92,1.1,P.cov)}
 function camera(dt,snap){const back=W_<H_?6.6:6.3,up=W_<H_?2.5:2.0;at(P.d-back,P.x*.8,tmp2);const tx=tmp2.x,tz=tmp2.z;at(P.d+9,P.x*.85,tmp2);
  cpos.set(tx,up+(RM?0:Math.sin(P.t*40)*.02*(P.bT>0?1:0)),tz);clook.set(tmp2.x,W_<H_?1.15:1.05,tmp2.z);
  if(snap||!camInit.v){cam.position.copy(cpos);cl0.copy(clook);camInit.v=true}else{const f=Math.min(1,dt*7);cam.position.lerp(cpos,f);cl0.lerp(clook,Math.min(1,dt*9))}cam.lookAt(cl0);
  const base=W_<H_?70:52;P.fov+=((base+(P.bT>0&&!RM?11:0)+P.v*.04)-P.fov)*Math.min(1,dt*3);if(Math.abs(cam.fov-P.fov)>.05){cam.fov=P.fov;cam.updateProjectionMatrix()}
  sky.position.copy(cam.position);ring.position.set(cam.position.x,40,cam.position.z)}
 function recenter(){const px=PL.g.position.x,pz=PL.g.position.z;if(Math.hypot(px,pz)<1500)return;OX+=px;OZ+=pz;chunks.forEach(g=>g.position.set(g.userData.ox-OX,0,g.userData.oz-OZ));
  for(let i=0;i<skP.length;i+=3){skP[i]-=px;skP[i+2]-=pz}skG.attributes.position.needsUpdate=true;skLast.forEach(l=>{if(l){l[0]-=px;l[1]-=pz}});smk.forEach(s=>{s.s.position.x-=px;s.s.position.z-=pz});cam.position.x-=px;cam.position.z-=pz;cl0.x-=px;cl0.z-=pz}
 function hudTick(dt){setT("nm",String(P.nm));setT("sc",fmt(P.score));const tm=Math.floor(P.t);setT("tm",Math.floor(tm/60)+":"+String(tm%60).padStart(2,"0"));setT("mph",String(Math.round(P.v*2.237)));
  H.dr.classList.toggle("on",P.drift>.5);H.ms.classList.toggle("on",msT>0);H.bf.style.transform=`scaleX(${P.meter.toFixed(3)})`;H.bo.classList.toggle("on",P.bT>0);H.bo.classList.toggle("full",P.meter>=1);setT("bl",P.bT>0?"BOOSTING":P.meter>=1?"BOOST READY":"BOOST");
  if(popT>0){popT-=dt;if(popT<=0)H.pop.classList.remove("on")}H.hint.style.opacity=hintT>0?Math.min(1,hintT/1.5)*.9:0;
  const np=opt.np;hud.style.setProperty("--np",(np?np.offsetHeight:0)+"px")}
 let W_=1,H_=1;
 function resize(w,h){W_=w;H_=h;ren.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();hud.classList.toggle("narrow",w<620)}
 function frame(dt){if(dt>1/40){slowT+=dt;fastT=0}else{fastT+=dt;slowT=Math.max(0,slowT-dt*.5)}
  if(slowT>1.5&&pr>.6){pr=Math.max(.6,pr*.82);ren.setPixelRatio(pr);ren.setSize(W_,H_,false);slowT=0;if(pr<.9&&AHEAD>2)AHEAD--}
  if(fastT>6&&pr<prMax){pr=Math.min(prMax,pr*1.1);ren.setPixelRatio(pr);ren.setSize(W_,H_,false);fastT=0}
  update(dt);place();recenter();fx(dt);camera(dt);hudTick(dt);ren.render(scene,cam)}
 /* initial world */
 chunksTick(P.d,true);for(let i=0;i<nWant;i++)spawn(P.d+40,P.d+(mobile?300:380));place();camera(0,true);
 return{frame,resize,boost:()=>{P.meter=1},
  state:()=>({d:P.d,x:P.x,v:P.v,mph:Math.round(P.v*2.237),drift:P.drift,slip:P.slip,bT:P.bT,meter:P.meter,score:P.score,nm:P.nm,cars:cars.length,chunks:chunks.size,pr,AHEAD,k:pt(Math.floor(P.d/SEG)).k,cov:P.cov,calls:ren.info.render.calls,tris:ren.info.render.triangles}),
  seek:fn=>{let ok=false;for(let i=0;i<3000;i++){update(1/60);place();fx(1/60);recenter();if(fn(P,pt(Math.floor(P.d/SEG)))){ok=true;break}}chunksTick(P.d,true);camera(1/60,true);return ok},
  destroy:()=>{try{ren.dispose()}catch(e){}cv.remove();hud.remove()}}}
