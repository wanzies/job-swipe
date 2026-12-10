/* Redline 3D: WebGL chase-cam street race for the dashboard's Redline tab.
   Three.js r170 is self-hosted in vendor/ (MIT). Loaded only when the tab opens and WebGL works; the 2D canvas scene stays as fallback.
   Time of day follows real Singapore time (computed sun position); weather comes from Open-Meteo's current conditions (refreshed every 10 min, clear sky if it fails).
   Debug/simulation: ?rtime=HH:MM&rwx=clear|cloudy|overcast|fog|drizzle|rain|storm. No audio, no storage. Scenery textures are generated here (original art).
   HQ assets (lazy, self-hosted; the procedural car/figures below stay as the fallback):
   - assets/redline/camaro_zl1.glb: "2017 Chevrolet Camaro ZL1" by Ddiaz Design (https://sketchfab.com/3d-models/2017-chevrolet-camaro-zl1-c57c5b0ff3e347c5aa40795a23e22187),
     licensed CC BY 4.0 (http://creativecommons.org/licenses/by/4.0/). Modified: optimised (simplified, quantised, WebP textures), wheels re-pivoted, repainted with stripes in-engine.
   - assets/redline/peds.glb: Quaternius animated characters (Business Man, Casual Character, Hoodie Character, Worker, Animated Woman x2, Beach Character), CC0, via poly.pizza.
   - vendor/three-addons-r170.min.js: three.js r170 examples (GLTFLoader, SkeletonUtils, EffectComposer, UnrealBloomPass, OutputPass), MIT. */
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
function texFacade(){const[c,g]=cnv(512,512);g.fillStyle="#b0a796";g.fillRect(0,0,512,512);noise(g,512,512,16000,"120,110,100","230,225,215",.25);
 for(const[ox,oy]of[[0,0],[256,0],[0,256],[256,256]]){const gr=g.createLinearGradient(0,oy+40,0,oy+190);gr.addColorStop(0,"#5d7590");gr.addColorStop(.5,"#2b3a4c");gr.addColorStop(1,"#1b2532");g.fillStyle="#7c776d";g.fillRect(ox+34,oy+36,188,160);g.fillStyle=gr;g.fillRect(ox+42,oy+44,172,144);
  g.fillStyle="rgba(255,255,255,.14)";g.beginPath();g.moveTo(ox+60,oy+188);g.lineTo(ox+120,oy+44);g.lineTo(ox+150,oy+44);g.lineTo(ox+90,oy+188);g.fill();g.fillStyle="#7c776d";g.fillRect(ox+126,oy+44,6,144);g.fillStyle="#8e897e";g.fillRect(ox+28,oy+196,200,10)}return tex(c)}
function texFacadeLit(){const[c,g]=cnv(512,512);g.fillStyle="#000";g.fillRect(0,0,512,512);const L=["255,214,150","255,236,190","200,225,255","255,190,120"];
 for(const[ox,oy]of[[0,0],[256,0],[0,256],[256,256]])for(const hx of[0,1]){if(R()<.35)continue;const a=rr(.45,1);g.fillStyle=`rgba(${L[ri(0,3)]},${a})`;g.fillRect(ox+42+hx*90,oy+44,82,144);if(R()<.5){g.fillStyle="rgba(0,0,0,.55)";g.fillRect(ox+42+hx*90,oy+44+rr(20,90),82,rr(10,40))}}return tex(c)}
function texMoon(){const[c,g]=cnv(64,64),gr=g.createRadialGradient(32,32,0,32,32,32);gr.addColorStop(0,"rgba(255,255,255,1)");gr.addColorStop(.42,"rgba(240,244,255,1)");gr.addColorStop(.5,"rgba(200,215,255,.35)");gr.addColorStop(1,"rgba(160,180,255,0)");g.fillStyle=gr;g.fillRect(0,0,64,64);
 g.fillStyle="rgba(150,160,185,.35)";[[26,26,5],[38,34,4],[30,40,3]].forEach(([x,y,r])=>{g.beginPath();g.arc(x,y,r,0,7);g.fill()});return tex(c)}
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
/* ---------------- modern pony-car model (original, Camaro-inspired proportions; no badges or brand assets) ---------------- */
function interp(K,z){const n=K.length;if(z<=K[0][0])return K[0][1];if(z>=K[n-1][0])return K[n-1][1];let i=0;while(z>K[i+1][0])i++;
 const z0=K[i][0],z1=K[i+1][0],v0=K[i][1],v1=K[i+1][1],t=(z-z0)/(z1-z0),vm=i>0?K[i-1][1]:v0,zm=i>0?K[i-1][0]:z0-(z1-z0),vp=i<n-2?K[i+2][1]:v1,zp=i<n-2?K[i+2][0]:z1+(z1-z0);
 const m0=(v1-vm)/(z1-zm)*(z1-z0),m1=(vp-v0)/(zp-z0)*(z1-z0),t2=t*t,t3=t2*t;return(2*t3-3*t2+1)*v0+(t3-2*t2+t)*m0+(-2*t3+3*t2)*v1+(t3-t2)*m1}
function loftGeo(S,closed,C){const n=S[0].length,m=S.length,pos=new Float32Array(n*m*3),idx=[];let o=0;for(const s of S)for(const p of s){pos[o++]=p[0];pos[o++]=p[1];pos[o++]=p[2]}
 const nn=closed?n:n-1;for(let j=0;j<m-1;j++)for(let i=0;i<nn;i++){const a=j*n+i,b=j*n+(i+1)%n,c=(j+1)*n+(i+1)%n,d=(j+1)*n+i;idx.push(a,b,c,a,c,d)}
 const g=new T.BufferGeometry();g.setAttribute("position",new T.BufferAttribute(pos,3));if(C)g.setAttribute("color",new T.BufferAttribute(new Float32Array(C),3));g.setIndex(idx);g.computeVertexNormals();return g}
function mergeG(list){let tot=0;const parts=list.map(([g,m,col])=>{const q=g.index?g.toNonIndexed():g.clone();if(m)q.applyMatrix4(m);if(!q.attributes.normal)q.computeVertexNormals();
  if(col||!q.attributes.color){const c=col||[1,1,1],n=q.attributes.position.count,a=new Float32Array(n*3);for(let i=0;i<n;i++){a[i*3]=c[0];a[i*3+1]=c[1];a[i*3+2]=c[2]}q.setAttribute("color",new T.BufferAttribute(a,3))}tot+=q.attributes.position.count;return q});
 const P=new Float32Array(tot*3),N=new Float32Array(tot*3),C=new Float32Array(tot*3);let o=0;for(const q of parts){const c=q.attributes.position.count;P.set(q.attributes.position.array,o*3);N.set(q.attributes.normal.array,o*3);C.set(q.attributes.color.array,o*3);o+=c;q.dispose()}
 const g=new T.BufferGeometry();g.setAttribute("position",new T.BufferAttribute(P,3));g.setAttribute("normal",new T.BufferAttribute(N,3));g.setAttribute("color",new T.BufferAttribute(C,3));g.computeBoundingSphere();return g}
const _q=new T.Quaternion(),_e=new T.Euler(),_v=new T.Vector3(),_s=new T.Vector3();
const mtx=(x,y,z,rx=0,ry=0,rz=0,sx=1,sy=1,sz=1)=>new T.Matrix4().compose(_v.set(x,y,z),_q.setFromEuler(_e.set(rx,ry,rz)),_s.set(sx,sy,sz));
function mkCamaro(TX){const g=new T.Group(),body=new T.Group();g.add(body);
 const KZ=[-2.40,-2.33,-2.08,-1.37,-.70,0,.70,1.44,2.0,2.27,2.40],K=a=>KZ.map((z,i)=>[z,a[i]]);
 const HW=K([.84,.915,.945,.965,.925,.905,.915,.94,.915,.885,.84]),YB=K([.32,.25,.21,.20,.19,.19,.19,.20,.22,.25,.28]),YW=K([.70,.73,.75,.78,.765,.755,.745,.735,.69,.64,.58]),
  YT=K([.99,1.035,1.025,1.012,1.0,.99,.975,.945,.885,.815,.755]),CR=K([.02,.02,.02,.02,.02,.02,.035,.055,.05,.035,.02]),IN=K([0,0,0,0,.028,.03,.02,0,0,0,0]);
 const yt=z=>interp(YT,z),cr=z=>interp(CR,z),AX=[1.44,-1.37];
 function sec(z){const hw=interp(HW,z),yb=interp(YB,z),yw=interp(YW,z),t=yt(z),c=cr(z),inn=interp(IN,z);
  const H=[[0,yb],[hw-.14,yb],[hw-.05,yb+.04],[hw-.035-inn*.5,yb+.16],[hw-.02-inn,lerp(yb+.16,yw,.55)],[hw-.004,yw-.07],[hw,yw],[hw-.035,yw+(t-yw)*.45],[hw-.12,t-.015],[hw*.62,t+c*.55],[.30,t+c],[.12,t+c],[0,t+c]];
  const col=H.map((p,i)=>i<2?.1:1);
  for(const ax of AX){const dz=z-ax,r=.405;if(Math.abs(dz)<r){const a=.35+Math.sqrt(r*r-dz*dz);for(let i=0;i<=5;i++)if(H[i][1]<a){H[i][1]=a;col[i]=.07}if(H[6][1]<a+.03)H[6][1]=a+.03;if(H[7][1]<H[6][1]+.04)H[7][1]=H[6][1]+.04}}
  const ring=[],cc=[];H.forEach((p,i)=>{ring.push([p[0],p[1],z]);cc.push(col[i])});for(let i=11;i>=1;i--){ring.push([-H[i][0],H[i][1],z]);cc.push(col[i])}return[ring,cc]}
 const S=[],C=[],push=(r,c)=>{S.push(r);c.forEach(v=>C.push(v,v,v))},shrink=(r,k,z)=>{const cy=r.reduce((s,p)=>s+p[1],0)/r.length;return r.map(p=>[p[0]*k,cy+(p[1]-cy)*k,z])};
 {const[r,c]=sec(-2.40);push(shrink(r,.45,-2.428),c);push(shrink(r,.93,-2.418),c)}
 const NS=60;for(let i=0;i<=NS;i++){const t=i/NS,z=-2.40+4.80*(.55*t+.45*(.5-.5*Math.cos(Math.PI*t)));const[r,c]=sec(z);push(r,c)}
 {const[r,c]=sec(2.40);push(shrink(r,.93,2.416),c);push(shrink(r,.55,2.426),c)}
 const paintL=[[loftGeo(S,true,C)]],glassL=[],trimL=[],chromeL=[],tlL=[],stripeL=[];
 /* greenhouse */
 const CZ=[.80,.45,.08,-.45,-.95,-1.38,-1.80],CY=K2(CZ,[.9,1.14,1.29,1.325,1.295,1.15,.9]),CWB=K2(CZ,[.80,.82,.83,.83,.82,.80,.77]),CWT=K2(CZ,[.74,.66,.625,.615,.61,.615,.66]);
 function K2(zs,a){return zs.map((z,i)=>[z,a[i]]).reverse()}
 const cyz=z=>interp(CY,z);
 function csec(z,ix,off=0){const wb=interp(CWB,z),wt=interp(CWT,z),y=cyz(z),yb=yt(z)-.02,ywt=Math.max(yb,y-.075),h=[[wb,yb],[lerp(wb,wt,.5),lerp(yb,ywt,.5)],[wt,ywt],[wt-.06,Math.max(yb,y-.018)],[wt*.5,Math.max(yb,y)],[0,Math.max(yb,y+.006)]];
  const full=[...h,...h.slice(0,5).reverse().map(p=>[-p[0],p[1]])];return(ix||full.map((_,i)=>i)).map(i=>{const p=full[i];return[p[0]*(1+off*1.6)+Math.sign(p[0])*off*.4,p[1]+off,z]})}
 const cl2=(a,b,n,f)=>{const o=[];for(let i=0;i<=n;i++){const z=lerp(a,b,i/n);o.push(f(z))}return o};
 glassL.push([loftGeo(cl2(-1.80,.80,44,z=>csec(z)),false)]);
 paintL.push([loftGeo(cl2(-.98,.12,16,z=>csec(z,[2,3,4,5,6,7,8],.006)),false)]);
 paintL.push([loftGeo(cl2(-1.80,-.92,14,z=>csec(z,[0,1,2,3],.005)),false)]);paintL.push([loftGeo(cl2(-1.80,-.92,14,z=>csec(z,[7,8,9,10],.005)),false)]);
 paintL.push([loftGeo(cl2(.06,.80,10,z=>csec(z,[2,3],.005)),false)]);paintL.push([loftGeo(cl2(.06,.80,10,z=>csec(z,[7,8],.005)),false)]);
 /* twin stripes: hood, roof, deck */
 const bodyTop=z=>yt(z)+cr(z)+.004;[1,-1].forEach(sd=>{const st=(a,b,n,yf)=>stripeL.push([loftGeo(cl2(a,b,n,z=>{const y=yf(z);return[[sd*.25,y,z],[sd*.16,y+.001,z],[sd*.07,y,z]]}),false)]);
  st(.82,2.37,22,bodyTop);st(-.97,.1,12,z=>cyz(z)+.016);st(-2.33,-1.79,6,bodyTop)});
 const B=(w,h,d)=>new T.BoxGeometry(w,h,d),DK=[.04,.04,.045],BK=[.015,.015,.017];
 /* front fascia, lights, vents */
 trimL.push([B(1.14,.19,.03),mtx(0,.44,2.415),DK],[B(.98,.07,.03),mtx(0,.605,2.432),BK],[B(1.5,.03,.2),mtx(0,.25,2.33),BK]);
 [-1,1].forEach(sd=>{trimL.push([B(.36,.085,.03),mtx(sd*.62,.64,2.425,0,sd*.32,sd*.12),[.12,.12,.13]]);chromeL.push([B(.2,.045,.02),mtx(sd*.64,.65,2.44,0,sd*.32,sd*.12)]);tlL.push(["hl",B(.33,.014,.02),mtx(sd*.62,.605,2.44,0,sd*.32,sd*.12)]);
  trimL.push([B(.22,.012,.16),mtx(sd*.42,bodyTop(1.7)+.002,1.72,.12,0,0),BK],[B(.03,.075,.3),mtx(sd*.925,.62,.98,0,sd*.08,0),BK],[B(.035,.075,1.95),mtx(sd*.9,.265,.03),BK]);
  paintL.push([B(.1,.1,.22),mtx(sd*.975,1.035,.55,0,sd*.15,0)],[B(.12,.035,.06),mtx(sd*.91,1.0,.6)]);glassL.push([B(.012,.08,.18),mtx(sd*1.026,1.035,.53,0,sd*.15,0)])});
 /* rear: lamp panel, quad lamps, spoiler, diffuser, quad tips */
 trimL.push([B(1.64,.15,.04),mtx(0,.825,-2.415),[.02,.02,.022]],[B(1.52,.13,.26),mtx(0,.27,-2.3),DK],[B(.56,.16,.03),mtx(0,.555,-2.42),BK],[B(.52,.12,.02),mtx(0,.555,-2.437),[.85,.84,.8]]);
 [-1,1].forEach(sd=>{[.43,.71].forEach(x=>tlL.push(["tl",B(.27,.075,.03),mtx(sd*x,.83,-2.435)]));[.40,.54].forEach(x=>{chromeL.push([new T.CylinderGeometry(.05,.05,.1,14,1,true),mtx(sd*x,.27,-2.42,Math.PI/2)]);trimL.push([new T.CircleGeometry(.045,12),mtx(sd*x,.27,-2.42,0,Math.PI),BK])})});
 paintL.push([B(1.62,.045,.2),mtx(0,1.05,-2.25,.18)]);tlL.push(["tl",B(.4,.016,.02),mtx(0,1.078,-2.352)]);
 const paint=new T.MeshPhysicalMaterial({color:0x14171c,metalness:.3,roughness:.3,clearcoat:1,clearcoatRoughness:.03,vertexColors:true,side:T.DoubleSide});
 const stripe=new T.MeshPhysicalMaterial({color:0xece8de,metalness:.1,roughness:.42,clearcoat:1,clearcoatRoughness:.06,side:T.DoubleSide});
 const glass=new T.MeshStandardMaterial({color:0x06080c,metalness:0,roughness:.06,envMapIntensity:.6,vertexColors:true,side:T.DoubleSide});
 const trim=new T.MeshStandardMaterial({color:0xffffff,roughness:.5,metalness:.2,vertexColors:true,side:T.DoubleSide}),chrome=new T.MeshStandardMaterial({color:0xdfe3e8,metalness:1,roughness:.14,vertexColors:true,side:T.DoubleSide});
 const tl=new T.MeshBasicMaterial({color:new T.Color(2.4,.1,.06),toneMapped:false}),hl=new T.MeshBasicMaterial({color:new T.Color(2.4,2.35,2.2),toneMapped:false});
 const add=(L,m)=>{if(L.length)body.add(new T.Mesh(mergeG(L),m))};add(paintL,paint);add(stripeL,stripe);add(glassL,glass);add(trimL,trim);add(chromeL,chrome);
 add(tlL.filter(x=>x[0]==="tl").map(x=>[x[1],x[2]]),tl);add(tlL.filter(x=>x[0]==="hl").map(x=>[x[1],x[2]]),hl);
 const tlg=[];[-1,1].forEach(sd=>{const sp=new T.Sprite(new T.SpriteMaterial({map:TX.glow,color:0xff2a1a,blending:T.AdditiveBlending,depthWrite:false,transparent:true,opacity:.8}));sp.scale.set(1.0,.42,1);sp.position.set(sd*.57,.83,-2.52);body.add(sp);tlg.push(sp)});
 const fl=[],fm=new T.MeshBasicMaterial({map:TX.flame,blending:T.AdditiveBlending,transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false}),fgeo=new T.ConeGeometry(.1,.9,10,1,true);
 [-1,1].forEach(sd=>{[.40,.54].forEach(x=>{const f=new T.Mesh(fgeo,fm);f.rotation.x=-Math.PI/2;f.position.set(sd*x,.27,-2.9);f.userData.z0=-2.48;f.visible=false;body.add(f);fl.push(f)});
  const fg=new T.Sprite(new T.SpriteMaterial({map:TX.glow,color:0x4aa8ff,blending:T.AdditiveBlending,depthWrite:false,transparent:true}));fg.scale.set(1.3,1.1,1);fg.position.set(sd*.47,.27,-2.62);fg.visible=false;body.add(fg);fl.push(fg)});
 /* wheels: low-profile tyre, machined 10-spoke rim, disc, red caliper */
 const mTire=new T.MeshStandardMaterial({color:0x111113,roughness:.88}),mRim=new T.MeshStandardMaterial({color:0xffffff,metalness:1,roughness:.2,vertexColors:true,side:T.DoubleSide}),mCal=new T.MeshStandardMaterial({color:0xc4161c,roughness:.38,metalness:.2});
 const tireG=new T.LatheGeometry([[.245,-.135],[.31,-.138],[.338,-.122],[.352,-.07],[.352,.07],[.338,.122],[.31,.138],[.245,.135]].map(([x,y])=>new T.Vector2(x,y)),30).rotateZ(Math.PI/2);
 function rimG(sd){const L=[[new T.CylinderGeometry(.245,.245,.25,24,1,true),mtx(0,0,0,0,0,Math.PI/2),[.55,.57,.6]],[new T.CylinderGeometry(.248,.248,.02,24,1,true),mtx(sd*.115,0,0,0,0,Math.PI/2),[.95,.96,.98]],
   [new T.CylinderGeometry(.06,.07,.06,12),mtx(sd*.105,0,0,0,0,Math.PI/2),[.8,.82,.85]],[new T.CylinderGeometry(.035,.035,.065,10),mtx(sd*.112,0,0,0,0,Math.PI/2),[.08,.08,.09]],[new T.CylinderGeometry(.19,.19,.024,22),mtx(sd*.0,0,0,0,0,Math.PI/2),[.42,.42,.44]]];
  for(let k=0;k<5;k++)[-.14,.14].forEach(o=>{const a=k/5*Math.PI*2+o;L.push([B(.03,.2,.034),mtx(sd*.1,Math.cos(a)*.145,Math.sin(a)*.145,a+o*.6,0,0),[.9,.92,.95]])});return mergeG(L)}
 const rims=[rimG(-1),rimG(1)],wh=[];[[-.82,1.44],[.82,1.44],[-.83,-1.37],[.83,-1.37]].forEach(([x,z])=>{const sd=Math.sign(x),s=new T.Group();s.position.set(x,.352,z);const w=new T.Group();w.add(new T.Mesh(tireG,mTire),new T.Mesh(rims[sd>0?1:0],mRim));s.add(w);
  const cal=new T.Mesh(B(.06,.13,.1),mCal);cal.position.set(sd*.035,.12,-.12*Math.sign(z||1));s.add(cal);g.add(s);wh.push({s,w,front:z>0})});
 const spot=new T.SpotLight(0xfff0d8,0,80,.5,.55,1.6);spot.position.set(0,.7,2.2);spot.target.position.set(0,0,24);g.add(spot,spot.target);
 g.add(shadowMesh(TX.shadow,2.7,5.7));return{g,body,wh,tl,tlg,fl,spot,hl,paint}}

function mkTraffic(type,color,TX,shared){const g=new T.Group(),mat=new T.MeshStandardMaterial({color,metalness:.35,roughness:.45,envMapIntensity:.9});let L=4.5,W=1.85,lh=.75;
 if(type==="van"){L=5;W=2;const b=new T.Mesh(shared.vanBody||(shared.vanBody=new T.BoxGeometry(W,1.75,L)),mat);b.position.y=1.15;g.add(b);const gl=new T.Mesh(shared.vanGl||(shared.vanGl=new T.BoxGeometry(W*.85,.5,.02)),shared.glass);gl.position.set(0,1.55,-L/2-.01);g.add(gl);lh=.9}
 else if(type==="truck"){L=8;W=2.4;const b=new T.Mesh(shared.trBody||(shared.trBody=new T.BoxGeometry(W,2.9,L-1.2)),mat);b.position.set(0,2.0,-.5);g.add(b);const cab=new T.Mesh(shared.trCab||(shared.trCab=new T.BoxGeometry(W*.95,2.2,1.6)),shared.cabMat);cab.position.set(0,1.6,L/2-.9);g.add(cab);
  const bar=new T.Mesh(shared.trBar||(shared.trBar=new T.BoxGeometry(W,.18,.1)),shared.dark);bar.position.set(0,.45,-L/2+.1);g.add(bar);lh=.75}
 else{const bp=bodyProfile(L,1.15,.9,.9,.98,.72);g.add(new T.Mesh(shared.sedB||(shared.sedB=extrude(bp,W,.04)),mat));const cab=[[-1.35,.95],[-.75,1.36],[.45,1.38],[1.05,.9]];g.add(new T.Mesh(shared.sedC||(shared.sedC=extrude(cab,1.5,.03)),mat));
  const gl=new T.Mesh(shared.sedG||(shared.sedG=new T.PlaneGeometry(1.25,.5)),shared.glass);gl.position.set(0,1.16,-1.06);gl.rotation.x=-(Math.PI-Math.atan2(.6,.41));g.add(gl);
  [-1,1].forEach(sd=>{const m=new T.Mesh(shared.sedS||(shared.sedS=new T.ShapeGeometry(profileShape([[-1.2,1.0],[-.72,1.3],[.42,1.32],[.92,.98]]))),shared.glass);m.rotation.y=-Math.PI/2;m.position.x=sd*.76;g.add(m)})}
 [-1,1].forEach(sd=>{const z=-(type==="truck"?L/2-.05:L/2)-.03,m=new T.Mesh(shared.tlG||(shared.tlG=new T.BoxGeometry(.38,.14,.05)),shared.tl);m.position.set(sd*(W/2-.3),lh,z);g.add(m);const sp=new T.Sprite(shared.tlS);sp.scale.set(1.1,.55,1);sp.position.set(sd*(W/2-.3),lh,z-.2);g.add(sp)});
 const wr=type==="truck"?.5:.36,wz=type==="truck"?[2.6,-1.6,-2.9]:[L/2-1,-(L/2-1)];wz.forEach(z=>[-1,1].forEach(sd=>{const w=new T.Mesh(shared["wh"+wr]||(shared["wh"+wr]=new T.CylinderGeometry(wr,wr,.3,14)),shared.tire);w.rotation.z=Math.PI/2;w.position.set(sd*(W/2-.12),wr,z);g.add(w)}));
 g.add(shadowMesh(TX.shadow,W+.9,L+1.2));return{g,L,W}}
/* ---------------- main ---------------- */
const CAMLIST=[["chase","Chase"],["front","Front ¾"],["hood","Hood"],["side","Side"],["drone","Drone"],["wheel","Low wheel"]],SESS={cam:"chase"};/* chosen angle lives only in memory for this page session */
export function create(opt){
 const wrap=opt.wrap,RM=!!opt.RM,mobile=Math.min(innerWidth,innerHeight)<700||/iPhone|iPad|Android/.test(navigator.userAgent);
 const LITE=(()=>{try{const q=new URLSearchParams(location.search).get("rq");if(q==="lite")return true;if(q==="full")return false}catch(e){}return mobile})();/* light render tier: phones */
 const cv=document.createElement("canvas");cv.className="rc3-cv";cv.setAttribute("role","img");cv.setAttribute("aria-label","3D street race seen from behind a dark sports coupe with white racing stripes, driving itself through Singapore-time day or night and live weather, past traffic and pedestrians. Tap to boost.");
 let ren;try{ren=new T.WebGLRenderer({canvas:cv,antialias:!mobile,powerPreference:"high-performance",stencil:false});if(!ren.getContext())throw 0}catch(e){return null}
 wrap.insertBefore(cv,wrap.firstChild);cv.addEventListener("webglcontextlost",e=>{e.preventDefault();if(!dead&&opt.onLost)opt.onLost()});
 ren.outputColorSpace=T.SRGBColorSpace;ren.toneMapping=T.ACESFilmicToneMapping;ren.toneMappingExposure=.92;
 let pr=Math.min(devicePixelRatio||1,mobile?1.5:1.75),prMax=pr,slowT=0,fastT=0;ren.setPixelRatio(pr);
 const TX={asphalt:texAsphalt(),conc:texConcrete(),metal:texMetal(),facade:texFacade(),ground:texGround(),chev:texChevron(),green:[texGreen("CITY CENTRE","EXIT 12  ↑"),texGreen("HARBOUR","DOCKS 3  ↗"),texGreen("RING ROAD","NORTH  ↑")],
  glow:texRad([[0,"rgba(255,255,255,1)"],[.25,"rgba(255,255,255,.5)"],[1,"rgba(255,255,255,0)"]]),smoke:texRad([[0,"rgba(235,235,235,.9)"],[.5,"rgba(220,220,220,.4)"],[1,"rgba(210,210,210,0)"]]),shadow:texRad([[0,"rgba(0,0,0,.75)"],[.55,"rgba(0,0,0,.45)"],[1,"rgba(0,0,0,0)"]]),flame:texFlame(),skyline:texSkyline(),sky:texSky(),facLit:texFacadeLit(),moon:texMoon()};
 const scene=new T.Scene(),FOGC=new T.Color(0xbfc6cc);scene.fog=new T.Fog(FOGC,40,mobile?330:430);scene.background=FOGC.clone();
 const cam=new T.PerspectiveCamera(60,1,.3,700);scene.add(cam);
 /* sky dome + skyline ring (follow camera) */
 const sky=new T.Mesh(new T.SphereGeometry(650,24,12),new T.MeshBasicMaterial({map:TX.sky,side:T.BackSide,fog:false,depthWrite:false}));sky.renderOrder=-2;scene.add(sky);
 TX.skyline.repeat.set(3,1);const ring=new T.Mesh(new T.CylinderGeometry(560,560,120,40,1,true),new T.MeshBasicMaterial({map:TX.skyline,side:T.BackSide,transparent:true,fog:false,depthWrite:false}));ring.position.y=40;ring.renderOrder=-1;scene.add(ring);
 /* environment for reflections: see envBake() (time-of-day, re-baked as the sky changes) */
 const hemi=new T.HemisphereLight(0xc6d8f5,0x5e4e3c,.95),sun=new T.DirectionalLight(0xffe4c0,2.1);sun.position.set(-40,80,30);scene.add(hemi,sun,sun.target);
 /* materials */
 TX.asphalt.repeat.set(1,1);const M={road:new T.MeshStandardMaterial({map:TX.asphalt,color:0x9c9c9c,roughness:.74,metalness:.04}),conc:new T.MeshStandardMaterial({map:TX.conc,vertexColors:true,roughness:.9}),metal:new T.MeshStandardMaterial({map:TX.metal,vertexColors:true,roughness:.6,metalness:.3}),
  fac:new T.MeshStandardMaterial({map:TX.facade,vertexColors:true,roughness:.7,emissive:0xffffff,emissiveMap:TX.facLit,emissiveIntensity:0}),plain:new T.MeshStandardMaterial({vertexColors:true,roughness:.85}),ground:new T.MeshStandardMaterial({map:TX.ground,roughness:1}),
  chev:new T.MeshBasicMaterial({map:TX.chev,toneMapped:false,color:new T.Color(1.35,1.35,1.35)}),light:new T.MeshBasicMaterial({color:new T.Color(3,2.5,1.6),toneMapped:false}),green:TX.green.map(t=>new T.MeshStandardMaterial({map:t,roughness:.6,emissive:0x0a2a18})),
  glowP:new T.PointsMaterial({map:TX.glow,color:0xffc36b,size:2.6,sizeAttenuation:true,transparent:true,depthWrite:false,blending:T.AdditiveBlending,fog:true}),glowY:new T.PointsMaterial({map:TX.glow,color:0xffd23a,size:1.5,sizeAttenuation:true,transparent:true,depthWrite:false,blending:T.AdditiveBlending}),
  glowS:new T.PointsMaterial({map:TX.glow,color:0xffcf8a,size:3.4,sizeAttenuation:true,transparent:true,depthWrite:false,blending:T.AdditiveBlending,opacity:0}),
  pool:new T.MeshBasicMaterial({map:TX.glow,color:0xffb866,transparent:true,depthWrite:false,blending:T.AdditiveBlending,opacity:0,polygonOffset:true,polygonOffsetFactor:-3,fog:true}),
  zeb:new T.MeshStandardMaterial({color:0xe6e6e0,roughness:.7,polygonOffset:true,polygonOffsetFactor:-1})};
 for(const k of ["road","conc","metal","fac","plain","ground","chev","pool","zeb"])M[k].side=T.DoubleSide;M.green.forEach(m=>m.side=T.DoubleSide);
 /* ---------- endless path ---------- */
 const pts=[];let pBase=0,OX=0,OZ=0;const G={x:0,z:0,h:0,sec:null,cov:0,covGap:40,gant:90,crs:22,blk:[null,null],i:0};
 function newSec(){const t=R();let k=0,n=ri(18,55);if(t<.3)k=0;else if(t<.68)k=1/rr(240,480);else{k=1/rr(75,110);n=Math.min(n,Math.floor(1.5/(k*SEG)))}
  let sg=R()<.5?-1:1;if(Math.abs(G.h)>.5&&R()<.8)sg=G.h>0?1:-1;G.sec={k:k*sg,n,e:Math.max(6,Math.round(n*.35)),j:0};G.sec.N=G.sec.n+2*G.sec.e}
 function side(si){let b=G.blk[si];if(!b||b.n<=0){const r=R();b=G.blk[si]={n:ri(5,9),first:true,type:si===0?(r<.62?"ware":r<.8?"tank":"yard"):(r<.6?"bld":r<.8?"shop":"trees"),h:si===0?rr(7,14):rr(10,34),d:rr(16,34),set:rr(6,12),col:ri(0,4)}}b.n--;const o={...b,first:b.first};b.first=false;return o}
 function genPt(){if(!G.sec||G.sec.j>=G.sec.N)newSec();const S=G.sec,j=S.j++;const k=j<S.e?S.k*eio(j/S.e):j<S.e+S.n?S.k:S.k*(1-eio((j-S.e-S.n)/S.e));
  let cov=false;if(G.cov>0){G.cov--;cov=true}else if(--G.covGap<=0){G.cov=ri(14,32);G.covGap=ri(70,150)}
  let gant=false;if(!cov&&--G.gant<=0){gant=true;G.gant=ri(90,170)}
  let cross=false;if(!cov&&!gant&&G.cov===0&&G.covGap>3&&Math.abs(k)<1/700&&--G.crs<=0){cross=true;G.crs=ri(70,140)}
  pts.push({x:G.x,z:G.z,h:G.h,k,cov,gant,cross,i:G.i++,L:side(0),R:side(1)});G.h-=k*SEG;G.x+=Math.sin(G.h)*SEG;G.z+=Math.cos(G.h)*SEG}
 const pt=i=>{while(pBase+pts.length<=i+1)genPt();return pts[i-pBase]};
 function at(d,x,o){const f=d/SEG,i=Math.floor(f),t=f-i,a=pt(i),b=pt(i+1),h=a.h+(b.h-a.h)*t;o.x=a.x+(b.x-a.x)*t-Math.cos(h)*x-OX;o.z=a.z+(b.z-a.z)*t+Math.sin(h)*x-OZ;o.h=h;return o}
 /* ---------- chunks ---------- */
 const chunks=new Map(),WC=[[1,1,1],[.92,.95,1],[1,.95,.88],[.88,.92,.86],[.96,.9,.92]],FC=[[1,1,1],[.95,.88,.8],[.85,.9,.95],[1,.97,.9],[.9,.86,.84]];
 function buildChunk(ci){const i0=ci*CH,o=pt(i0),ox=o.x,oz=o.z,B={road:new GB(),conc:new GB(),metal:new GB(),fac:new GB(),plain:new GB(),ground:new GB(),chev:new GB(),light:new GB(),g0:new GB(),g1:new GB(),g2:new GB(),pool:new GB(),zeb:new GB()},glow=[],glowY=[],glowS=[];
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
   if(!p.cov&&i%10===0)[-1,1].forEach(s=>{const c=P(s*(RW+1.0),0);B.plain.box(c[0],0,c[2],.2,9,.2,yaw,[.45,.47,.5]);const a=P(s*(RW-.8),8.8);B.plain.box(a[0],8.8,a[2],3.6,.14,.14,yaw,[.45,.47,.5]);const l=P(s*(RW-2.4),8.6);B.light.box(l[0],8.55,l[2],.7,.12,.35,yaw,null);glowS.push(l[0],8.42,l[2]);const pr=5.2,lx=s*(RW-2.6);B.pool.quad(P(lx-pr,.03,-pr),P(lx+pr,.03,-pr),P(lx+pr,.03,pr),P(lx-pr,.03,pr),[0,0],[1,0],[1,1],[0,1])});
   if(p.cross){for(let x=-RW+.9;x<RW-.8;x+=1.05)B.zeb.quad(P(x,.016,0),P(x+.55,.016,0),P(x+.55,.016,3.2),P(x,.016,3.2),[0,0],[1,0],[1,1],[0,1]);
    [-1,1].forEach(s=>{const c=P(s*(RW+.55),0,-.4);B.plain.box(c[0],0,c[2],.12,3,.12,yaw,[.25,.27,.3]);const h2=P(s*(RW+.55),2.3,-.4);B.plain.box(h2[0],2.3,h2[2],.28,.62,.24,yaw,[.08,.08,.09]);glowY.push(...P(s*(RW+.55),2.45,-.62))})}
   const ak=Math.abs(p.k);if(ak>1/260&&i%2===0&&!p.cov){const s=p.k>0?-1:1,c=P(s*(RW+.75),0);B.plain.box(c[0],0,c[2],.1,1.1,.1,yaw,[.3,.3,.3]);const fz=.06;const a=P(s*(RW+.75)-.7,1.1,-fz),b=P(s*(RW+.75)+.7,1.1,-fz),cc=P(s*(RW+.75)+.7,2.1,-fz),dd=P(s*(RW+.75)-.7,2.1,-fz);
    if(p.k>0)B.chev.quad(b,a,dd,cc,[0,0],[1,0],[1,1],[0,1]);else B.chev.quad(b,a,dd,cc,[1,0],[0,0],[0,1],[1,1]);const g=P(s*(RW+.75),1.6,-.2);glowY.push(...g)}
   else if(!p.cov&&R()<.05){for(let k=0;k<3;k++){const xx=-(RW+5.5+k*1.6),a=P(xx-.7,1.2),b=P(xx+.7,1.2),cc=P(xx+.7,2.2),dd=P(xx-.7,2.2);B.chev.quad(b,a,dd,cc,[0,0],[1,0],[1,1],[0,1]);const g=P(xx,1.7,-.2);glowY.push(...g);const c=P(xx,0);B.plain.box(c[0],0,c[2],.1,1.2,.1,yaw,[.3,.3,.3])}}
   if(p.gant){[-1,1].forEach(s=>{const c=P(s*(RW+1.2),0);B.plain.box(c[0],0,c[2],.4,7.4,.4,yaw,[.55,.57,.6])});const b=P(0,7);B.plain.box(b[0],7,b[2],RW*2+3,.5,.4,yaw,[.55,.57,.6]);const gi=ri(0,2),x0=1,x1=6.8,a=P(x0,5.2,-.25),bb=P(x1,5.2,-.25),cc=P(x1,7.9,-.25),dd=P(x0,7.9,-.25);B["g"+gi].quad(bb,a,dd,cc,[1,0],[0,0],[0,1],[1,1])}
   [0,1].forEach(si=>{const sd=si?1:-1,b=si?p.R:p.L;if(!b.first||p.cov)return;const len=b.n*SEG+SEG*ri(4,7),cx=sd*(RW+4.2+b.set+b.d/2),c=P(cx,0,len/2-2);
    if(b.type==="ware"){B.metal.box(c[0],0,c[2],b.d,b.h,len,yaw,WC[b.col],6,47);B.plain.box(c[0],b.h,c[2],b.d+.6,.4,len+.6,yaw,[.5,.5,.52]);const dz=P(sd*(RW+4.2+b.set-.05),0,len/2-2);B.plain.box(dz[0],0,dz[2],.1,4.2,4.5,yaw,[.25,.27,.3])}
    else if(b.type==="tank"){for(let k=0;k<2;k++){const t=P(cx+sd*k*2,0,k*9);B.plain.prism(t[0],0,t[2],3.6,rr(7,11),10,[.92,.92,.9])}const w=P(sd*(RW+4.6),0,len/2-2);B.conc.box(w[0],0,w[2],.3,1.0,len,yaw,[.8,.8,.78],3)}
    else if(b.type==="yard"){const w=P(sd*(RW+4.6),0,len/2-2);B.conc.box(w[0],0,w[2],.3,1.4,len,yaw,[.78,.78,.75],3);for(let k=0;k<3;k++){const t=P(cx+rr(-5,5),0,rr(0,len));B.metal.box(t[0],0,t[2],2.5,2.6,6,yaw+rr(-.3,.3),[[.7,.3,.25],[.25,.4,.65],[.3,.55,.35]][k%3],3)}}
    else if(b.type==="bld"){B.fac.box(c[0],0,c[2],b.d,b.h,len,yaw,FC[b.col],8,47);B.plain.box(c[0],b.h,c[2],b.d,.5,len,yaw,[.45,.44,.42])}
    else if(b.type==="shop"){B.fac.box(c[0],0,c[2],b.d,5,len,yaw,FC[b.col],8,47);const aw=P(sd*(RW+4.2+b.set-.6),3.2,len/2-2);B.plain.box(aw[0],3.2,aw[2],1.4,.2,len*.9,yaw,[[.75,.2,.18],[.2,.35,.6],[.85,.6,.15]][b.col%3])}
    else{for(let k=0;k<4;k++){const t=P(sd*(RW+6+rr(0,6)),0,k*len/4);B.plain.box(t[0],0,t[2],.35,2.4,.35,yaw,[.35,.25,.18]);const tr=rr(1.5,2.1),gc=rr(.85,1.15);B.plain.prism(t[0],2,t[2],tr,1.7,7,[.26*gc,.42*gc,.19*gc]);B.plain.prism(t[0],3.7,t[2],tr*.72,1.1,7,[.3*gc,.49*gc,.22*gc]);B.plain.prism(t[0],4.8,t[2],tr*.38,.6,6,[.33*gc,.52*gc,.24*gc])}}});
   if(!p.cov&&i%12===6){const c=P(-(RW+3.2),0);B.plain.box(c[0],0,c[2],.26,10,.26,yaw,[.38,.3,.22]);B.plain.box(c[0],8.8,c[2],2.6,.16,.16,yaw,[.38,.3,.22])}}
  const grp=new T.Group();const mm={road:M.road,conc:M.conc,metal:M.metal,fac:M.fac,plain:M.plain,ground:M.ground,chev:M.chev,light:M.light,g0:M.green[0],g1:M.green[1],g2:M.green[2],pool:M.pool,zeb:M.zeb};
  for(const k in B){const m=B[k].mesh(mm[k]);if(m){m.updateMatrix();if(k==="road")m.renderOrder=0;grp.add(m)}}
  if(glow.length){const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(glow,3));grp.add(new T.Points(g,M.glowP))}
  if(glowY.length){const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(glowY,3));grp.add(new T.Points(g,M.glowY))}
  if(glowS.length){const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(glowS,3));grp.add(new T.Points(g,M.glowS))}
  grp.userData={ox,oz};grp.position.set(ox-OX,0,oz-OZ);scene.add(grp);chunks.set(ci,grp)}
 function dropChunk(ci){const g=chunks.get(ci);if(!g)return;g.traverse(o=>{if(o.geometry)o.geometry.dispose()});scene.remove(g);chunks.delete(ci)}
 let AHEAD=mobile?3:4;
 function chunksTick(d,force){const c0=Math.floor(d/SEG/CH);let built=0;for(let c=c0-1;c<=c0+AHEAD;c++)if(!chunks.has(c)&&c>=0){if(built&&!force)break;buildChunk(c);built++}
  for(const k of [...chunks.keys()])if(k<c0-1||k>c0+AHEAD+1)dropChunk(k);const keep=c0*CH-CH-4;while(pts.length&&pBase<keep){pts.shift();pBase++}}
 /* ---------- player, traffic, fx ---------- */
 const PL=mkCamaro(TX);scene.add(PL.g);
 const shared={glass:new T.MeshStandardMaterial({color:0x10161e,metalness:.85,roughness:.12,side:T.DoubleSide}),tl:new T.MeshBasicMaterial({color:new T.Color(1.6,.1,.06),toneMapped:false}),tire:new T.MeshStandardMaterial({color:0x121214,roughness:.9}),cabMat:new T.MeshStandardMaterial({color:0xd8d6cf,roughness:.5}),dark:new T.MeshStandardMaterial({color:0x222,roughness:.8}),tlS:new T.SpriteMaterial({map:TX.glow,color:0xff2a1a,blending:T.AdditiveBlending,depthWrite:false,transparent:true,opacity:.3})};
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
 /* ---------- pedestrians (instanced; sidewalk only, never on the carriageway) ---------- */
 const NP=mobile?16:28,pedM=new T.MeshStandardMaterial({color:0xffffff,roughness:.82}),umbM=new T.MeshStandardMaterial({color:0xffffff,roughness:.55,side:T.DoubleSide});
 const legG=new T.CapsuleGeometry(.068,.74,3,6).translate(0,-.44,0),armG=new T.CapsuleGeometry(.05,.5,3,6).translate(0,-.3,0),torG=new T.CapsuleGeometry(.16,.34,3,8).scale(1.12,1,.66),
  headG=new T.SphereGeometry(.105,10,8),hairG=new T.SphereGeometry(.113,10,6,0,Math.PI*2,0,Math.PI*.55),umbG=mergeG([[new T.ConeGeometry(.62,.26,10,1,true),mtx(0,0,0)],[new T.CylinderGeometry(.012,.012,.9,5),mtx(0,-.45,0)]]);
 const IM=(g,m,n)=>{const x=new T.InstancedMesh(g,m,n);x.frustumCulled=false;x.instanceMatrix.setUsage(T.DynamicDrawUsage);scene.add(x);return x};
 const pLeg=IM(legG,pedM,NP*2),pArm=IM(armG,pedM,NP*2),pTor=IM(torG,pedM,NP),pHead=IM(headG,pedM,NP),pHair=IM(hairG,pedM,NP),pUmb=IM(umbG,umbM,NP);
 const pSh=IM(new T.PlaneGeometry(.8,.8).rotateX(-Math.PI/2),new T.MeshBasicMaterial({map:TX.shadow,transparent:true,depthWrite:false,opacity:.6,polygonOffset:true,polygonOffsetFactor:-2}),NP);
 const SH=["#d94b3d","#3d6fd9","#f2f2f2","#2b2b2b","#e8b33a","#3fa36b","#8c4bd9","#f07aa8","#1f8aa6","#c46b2d","#6b7a8c","#b0d94b","#ffffff","#7a1f2b"],PA=["#1f2a44","#2b2b2b","#5a5f6a","#c2b280","#3b4f7a","#6b4b3a","#d8d4c8","#111111"],
  SK=["#f1c9a5","#e0ac69","#c68642","#8d5524","#ffdbac","#a86b3c"],HA=["#1b1b1b","#3b2a1a","#6b4a2a","#b08850","#2a2a2a","#8a8a8a"],UM=["#1d1d1f","#c0392b","#2c6fbb","#f1c40f","#27ae60","#8e44ad","#34495e"];
 const pc=new T.Color(),pick=a=>a[ri(0,a.length-1)],peds=[],crossSeen=new Set();
 function pedColors(i){const sh=pick(SH),pa=pick(PA),sk=pick(SK),sleeve=R()<.5;pTor.setColorAt(i,pc.set(sh));pHead.setColorAt(i,pc.set(sk));pHair.setColorAt(i,pc.set(pick(HA)));pUmb.setColorAt(i,pc.set(pick(UM)));pSh.setColorAt(i,pc.set(0xffffff));
  for(const k of [0,1]){pLeg.setColorAt(i*2+k,pc.set(pa));pArm.setColorAt(i*2+k,pc.set(sleeve?sh:sk))}}
 function pedWalk(p,d){p.mode="walk";p.s=R()<.5?-1:1;p.dir=R()<.5?-1:1;p.x=p.s*(RW+(p.dir>0?2.32:2.8));p.d=d;p.v=rr(1.05,1.55);p.sc=rr(.9,1.08);p.ph=R()*6}
 for(let i=0;i<NP;i++){const p={i};pedWalk(p,P.d+rr(4,mobile?300:360));pedColors(i);peds.push(p)}
 /* idle at a zebra crossing: stand on the kerb facing the road */
 function pedWait(p,ci,s,k){p.mode="wait";p.s=s;p.x=s*(RW+rr(.85,1.35));p.d=ci*SEG+.4+k*.85+rr(0,.3);p.v=0;p.sc=rr(.9,1.08);p.ph=R()*6}
 const mB=new T.Matrix4(),mL=new T.Matrix4(),mO=new T.Matrix4(),pv=new T.Vector3(),tp={x:0,z:0,h:0};
 let pedActive=NP;
 function pedsTick(dt){const hr=((simMs()+288e5)/36e5)%24,act=hr>=7&&hr<23?1:hr>=23||hr<1?.6:hr<6?.3:.65;pedActive=Math.max(4,Math.round(NP*act));
  const c0=Math.floor((P.d+30)/SEG),c1=Math.floor((P.d+(mobile?260:320))/SEG);
  for(let ci=c0;ci<=c1;ci++){const q=pt(ci);if(!q.cross||crossSeen.has(ci))continue;crossSeen.add(ci);let k=0;for(const p of peds){if(k>=4)break;if(p.i>=pedActive||p.mode==="wait"||(p.d>P.d-2&&p.d<P.d+230))continue;pedWait(p,ci,k<2?-1:1,k%2);k++}}
  if(crossSeen.size>40){const lo=Math.floor(P.d/SEG)-50;for(const v of crossSeen)if(v<lo)crossSeen.delete(v)}
  const umb=E.rain>.3;let n=0;
  for(const p of peds){if(p.mode==="walk"){p.d+=p.v*p.dir*dt;p.ph+=p.v*dt*4.4}else p.ph+=dt*1.3;if(p.d<P.d-9)pedWalk(p,P.d+rr(170,mobile?290:350));if(p.i>=pedActive){if(SKP)SKP[p.i].o.visible=false;continue}
   at(p.d,p.x,tp);const yaw=p.mode==="wait"?tp.h+p.s*Math.PI/2:tp.h+(p.dir<0?Math.PI:0),wk=p.mode==="walk",sw=wk?Math.sin(p.ph)*.55:Math.sin(p.ph)*.04,bob=wk?Math.abs(Math.cos(p.ph))*.035:0;
   if(SKP){skPed(p,SKP[p.i],yaw,tp.x,tp.z,umb,dt);mB.makeRotationY(yaw);mB.setPosition(tp.x,.2,tp.z);mB.scale(pv.set(p.sc,p.sc,p.sc));mL.makeTranslation(0,.012,0);pSh.setMatrixAt(p.i,mO.multiplyMatrices(mB,mL));n++;continue}
   mB.makeRotationY(yaw);mB.setPosition(tp.x,.2+bob,tp.z);mB.scale(pv.set(p.sc,p.sc,p.sc));const j=p.i;
   for(const k of [0,1]){const sd=k?1:-1,s2=k?sw:-sw;mL.makeRotationX(s2);mL.setPosition(sd*.09,.92,0);pLeg.setMatrixAt(j*2+k,mO.multiplyMatrices(mB,mL));
    mL.makeRotationX(umb&&k?-1.1:-s2*.8);mL.setPosition(sd*.22,1.46,umb&&k?.05:0);pArm.setMatrixAt(j*2+k,mO.multiplyMatrices(mB,mL))}
   mL.makeTranslation(0,1.2,0);pTor.setMatrixAt(j,mO.multiplyMatrices(mB,mL));mL.makeTranslation(0,1.67,0);pHead.setMatrixAt(j,mO.multiplyMatrices(mB,mL));mL.makeTranslation(0,1.685,-.012);pHair.setMatrixAt(j,mO.multiplyMatrices(mB,mL));
   mL.makeTranslation(.18,2.14,.12);pUmb.setMatrixAt(j,mO.multiplyMatrices(mB,mL));mL.makeTranslation(0,.012-bob/p.sc,0);pSh.setMatrixAt(j,mO.multiplyMatrices(mB,mL));n++}
  for(const m of [pTor,pHead,pHair,pSh])m.count=pedActive;pLeg.count=pArm.count=pedActive*2;pUmb.count=umb?pedActive:0;
  for(const m of [pLeg,pArm,pTor,pHead,pHair,pUmb,pSh])m.instanceMatrix.needsUpdate=true;return n}
 /* ---------- real-time sky, sun and weather (Singapore) ---------- */
 const LAT=1.3521,LON=103.8198,D2R=Math.PI/180;
 function sunPos(ms){const n=(ms-946728000000)/864e5,L=(280.46+.9856474*n)%360,g=(357.528+.9856003*n)*D2R,lam=(L+1.915*Math.sin(g)+.02*Math.sin(2*g))*D2R,eps=(23.439-4e-7*n)*D2R;
  const ra=Math.atan2(Math.cos(eps)*Math.sin(lam),Math.cos(lam)),dec=Math.asin(Math.sin(eps)*Math.sin(lam)),gmst=((18.697374558+24.06570982441908*n)%24+24)%24,ha=(gmst*15+LON)*D2R-ra,la=LAT*D2R;
  const el=Math.asin(Math.sin(la)*Math.sin(dec)+Math.cos(la)*Math.cos(dec)*Math.cos(ha)),az=Math.atan2(-Math.sin(ha),Math.tan(dec)*Math.cos(la)-Math.sin(la)*Math.cos(ha));return{el:el/D2R,az}}
 function parseOvr(){const o={};try{const q=new URLSearchParams(location.search),t=q.get("rtime"),w=q.get("rwx");if(t&&/^\d{1,2}(:\d{2})?$/.test(t)){const[a,b]=t.split(":");o.hour=Math.min(23.99,+a+(+b||0)/60)}if(w&&/^(clear|cloudy|overcast|fog|drizzle|rain|storm)$/.test(w))o.wx=w}catch(e){}return o}
 let OVR=parseOvr();const WX={code:0,cloud:0,pr:0,temp:null,ok:false,t:-1e9,busy:false};
 function fetchWx(){if(WX.busy)return;WX.busy=true;WX.t=performance.now();const ac=window.AbortController?new AbortController():null,to=setTimeout(()=>ac&&ac.abort(),9000);
  fetch("https://api.open-meteo.com/v1/forecast?latitude=1.35&longitude=103.82&current=weather_code,cloud_cover,precipitation,temperature_2m&timezone=Asia%2FSingapore",ac?{signal:ac.signal}:{}).then(r=>r.ok?r.json():Promise.reject()).then(d=>{const c=d&&d.current;if(!c)return;
   WX.code=+c.weather_code||0;WX.cloud=+c.cloud_cover||0;WX.pr=+c.precipitation||0;WX.temp=typeof c.temperature_2m==="number"?c.temperature_2m:null;WX.ok=true}).catch(()=>{}).finally(()=>{clearTimeout(to);WX.busy=false})}
 const SIMW={clear:[0,0,0],cloudy:[2,.6,0],overcast:[3,1,0],fog:[45,.9,0],drizzle:[53,.95,.4],rain:[63,1,3],storm:[95,1,7]};
 function wxNow(){let code=WX.code,cloud=WX.cloud/100,pr=WX.pr;if(OVR.wx)[code,cloud,pr]=SIMW[OVR.wx];else if(!WX.ok){code=0;cloud=0;pr=0}
  let rain=0;if((code>=51&&code<=67)||(code>=80&&code<=82))rain=cl(.35+pr/4,.35,1);if(code>=95)rain=1;if(!rain&&pr>=.1)rain=cl(pr/3,.25,.8);
  return{code,cloud:Math.max(cloud,rain?.9:0),rain,storm:code>=95,fog:code===45||code===48}}
 function simMs(){const now=Date.now();if(OVR.hour==null)return now;const sg=new Date(now+288e5);return Date.UTC(sg.getUTCFullYear(),sg.getUTCMonth(),sg.getUTCDate())+(OVR.hour-8)*36e5}
 const hx=h=>new T.Color(h),PAL={day:["#3f7ccc","#86b2e2","#cdd8e2","#bdb6a2"].map(hx),gold:["#33508f","#d4906a","#ffc58c","#8a7462"].map(hx),night:["#02050c","#081022","#18223a","#0c0f15"].map(hx),
  oDay:["#76808b","#98a0a8","#b3b8bc","#8a8a84"].map(hx),oNight:["#06080c","#0e1218","#1b1f26","#0b0c0e"].map(hx)};
 const E={el:30,az:0,day:1,night:0,gold:0,cloud:0,rain:0,wet:0,fog:0,storm:false,flash:0,flashT:6,code:0,sky:PAL.day.map(c=>c.clone()),skyT:0,init:false};
 const skyC=TX.sky.image,skyG=skyC.getContext("2d"),cTmp=[0,1,2,3].map(()=>new T.Color()),cA=new T.Color(),cB=new T.Color();
 function drawSky(){const gr=skyG.createLinearGradient(0,0,0,256),s=E.sky.map(c=>"#"+c.getHexString(T.SRGBColorSpace));gr.addColorStop(0,s[0]);gr.addColorStop(.42,s[1]);gr.addColorStop(.5,s[2]);gr.addColorStop(1,s[3]);skyG.fillStyle=gr;skyG.fillRect(0,0,skyC.width,256);TX.sky.needsUpdate=true}
 /* stars, sun and moon discs */
 const starG=new T.BufferGeometry(),stA=[];for(let i=0;i<(mobile?260:420);i++){const a=R()*Math.PI*2,e=rr(.06,1.45),r=600;stA.push(Math.cos(a)*Math.cos(e)*r,Math.sin(e)*r,Math.sin(a)*Math.cos(e)*r)}
 starG.setAttribute("position",new T.Float32BufferAttribute(stA,3));const stars=new T.Points(starG,new T.PointsMaterial({color:0xdfe8ff,size:1.6,sizeAttenuation:false,transparent:true,opacity:0,fog:false,depthWrite:false}));stars.renderOrder=-1;stars.frustumCulled=false;scene.add(stars);
 const sunS=new T.Sprite(new T.SpriteMaterial({map:TX.glow,color:0xfff2d0,blending:T.AdditiveBlending,transparent:true,depthWrite:false,fog:false,opacity:0}));sunS.scale.set(120,120,1);sunS.renderOrder=-1;scene.add(sunS);
 const moonS=new T.Sprite(new T.SpriteMaterial({map:TX.moon,color:0xe8eeff,transparent:true,depthWrite:false,fog:false,opacity:0}));moonS.scale.set(26,26,1);moonS.renderOrder=-1;scene.add(moonS);
 const sunDir=new T.Vector3(0,1,0),_mv=new T.Vector3();
 /* rain streaks attached to the camera */
 const RNN=mobile?380:760,rnP=new Float32Array(RNN*6),rnG=new T.BufferGeometry();rnG.setAttribute("position",new T.BufferAttribute(rnP,3));const rainL=new T.LineSegments(rnG,new T.LineBasicMaterial({color:0xb9c7d6,transparent:true,opacity:0,depthWrite:false,fog:false}));rainL.frustumCulled=false;rainL.visible=false;cam.add(rainL);
 const rn=[];for(let i=0;i<RNN;i++)rn.push([rr(-11,11),rr(-5,9),-rr(1.5,30)]);
 const roadC0=new T.Color(0x9c9c9c),roadC1=new T.Color(0x56565a),concC0=new T.Color(1,1,1),concC1=new T.Color(.62,.62,.64);
 function envTick(dt,snap){E.skyT-=dt;const ms=simMs(),sp=sunPos(ms),w=wxNow(),k=snap?1:Math.min(1,dt*.6);E.el=sp.el;E.az=sp.az;E.code=w.code;E.storm=w.storm;
  const sm=(a,b,x)=>{const t=cl((x-a)/(b-a),0,1);return t*t*(3-2*t)};
  E.day+=(sm(-7,9,sp.el)-E.day)*k;E.night+=((1-sm(-9,1,sp.el))-E.night)*k;E.gold+=(Math.exp(-Math.pow((sp.el-2.5)/6.5,2))*(1-w.cloud*.75)-E.gold)*k;
  E.cloud+=(w.cloud-E.cloud)*k;E.rain+=(w.rain-E.rain)*k;E.fog+=((w.fog?1:0)-E.fog)*k;E.wet+=((w.rain>0?1:0)-E.wet)*(snap?1:Math.min(1,dt*(w.rain>0?.25:.03)));
  if(E.storm&&!RM){E.flashT-=dt;if(E.flashT<=0){E.flash=1;E.flashT=rr(5,14)}}E.flash=Math.max(0,E.flash-dt*3.5);
  const ce=Math.min(1,E.cloud*.95);for(let i=0;i<4;i++){cA.copy(PAL.night[i]).lerp(PAL.day[i],E.day).lerp(PAL.gold[i],E.gold*.8);cB.copy(PAL.oNight[i]).lerp(PAL.oDay[i],E.day);cTmp[i].copy(cA).lerp(cB,ce)}
  let ch=snap||!E.init;for(let i=0;i<4;i++){const a=E.sky[i],b=cTmp[i];if(Math.abs(a.r-b.r)+Math.abs(a.g-b.g)+Math.abs(a.b-b.b)>.004)ch=true}
  if(ch&&(E.skyT<=0||snap||!E.init)){for(let i=0;i<4;i++)E.sky[i].copy(cTmp[i]);drawSky();E.skyT=.5;E.init=true}
  const fl=E.flash;scene.fog.color.copy(E.sky[2]).lerp(cA.set(0xdde4ff),fl*.5);const fn=lerp(40,14,Math.max(E.rain,E.fog)),ff=(mobile?330:430)*lerp(1,.45,E.rain)*lerp(1,.4,E.fog);scene.fog.near=fn;scene.fog.far=ff;
  ring.material.color.setRGB(lerp(.1,1,E.day),lerp(.12,1,E.day),lerp(.18,1,E.day)).multiplyScalar(1-.35*E.cloud);ring.material.opacity=lerp(.9,1,E.day)*(1-.5*E.fog);
  /* sun or moon light */
  const el=Math.max(sp.el,-2)*D2R;sunDir.set(Math.sin(sp.az)*Math.cos(el),Math.sin(el),Math.cos(sp.az)*Math.cos(el));
  const sunUp=sm(-3,4,sp.el),dimC=1-.8*E.cloud;sun.color.set(0xffe4c0).lerp(cA.set(0xff9450),E.gold*.85).lerp(cB.set(0x8ea4d6),1-sunUp);
  sun.intensity=lerp(.12*(1-.6*E.cloud),2.15*dimC,sunUp)*(1-.92*P.cov);if(sunUp<.5)sun.position.set(-sunDir.x*100,60,-sunDir.z*100);else sun.position.copy(sunDir).multiplyScalar(100);
  if(shCatch){_sd.copy(sun.position).normalize();sun.target.position.copy(PL.g.position);sun.position.copy(PL.g.position).addScaledVector(_sd,45)}
  hemi.color.copy(E.sky[1]).lerp(cA.set(0xffffff),.35);hemi.groundColor.set(0x5e4e3c).multiplyScalar(lerp(.25,1,E.day));
  hemi.intensity=(lerp(.2,.9,E.day)+.28*E.cloud*E.day)*(1-.5*P.cov)+fl*2.2;
  ren.toneMappingExposure=lerp(1.32,.92,E.day)*lerp(1,1.12,P.cov*E.day)+fl*.4;scene.environmentIntensity=lerp(.16,1,E.day)*(1-.35*E.cloud)+E.wet*.15;
  /* sky objects */
  sunS.position.copy(cam.position).addScaledVector(sunDir,560);sunS.material.opacity=sm(-3,3,sp.el)*(1-cl(E.cloud*1.15,0,1))*.95;sunS.material.color.set(0xfff2d0).lerp(cA.set(0xff8a40),E.gold);
  moonS.position.copy(cam.position).add(_mv.set(-sunDir.x,.55,-sunDir.z).normalize().multiplyScalar(560));moonS.material.opacity=E.night*(1-cl(E.cloud*1.1,0,1));
  stars.position.copy(cam.position);stars.material.opacity=E.night*(1-cl(E.cloud*1.2,0,1))*.9;
  /* lamps, windows, wet road */
  const nt=E.night,lampOn=Math.max(nt,E.cloud*E.rain*.6);M.glowS.opacity=lampOn*.95;M.pool.opacity=lampOn*(.42+E.wet*.35);M.glowP.opacity=lerp(.55,1,nt);M.glowP.size=lerp(2.6,3.4,nt);
  M.fac.emissiveIntensity=nt*1.05;M.green.forEach(m=>m.emissive.setRGB(.04+.25*nt,.16+.5*nt,.1+.32*nt));
  M.road.roughness=lerp(.74,.16,E.wet);M.road.metalness=lerp(.04,.22,E.wet);M.road.color.copy(roadC0).lerp(roadC1,E.wet);M.conc.color.copy(concC0).lerp(concC1,E.wet*.7);M.zeb.roughness=M.road.roughness;
  envBake(snap);PL.spot.intensity=Math.max(nt,E.rain*.5)*520;PL.tlg.forEach(s=>s.scale.set(lerp(1,1.7,nt),lerp(.42,.7,nt),1));shared.tlS.opacity=.2+nt*.8;
  /* rain */
  const rv=E.rain*(RM?.5:1);rainL.visible=rv>.02;rainL.material.opacity=rv*lerp(.32,.55,E.night);if(rainL.visible){const fall=dt*24,fwd=dt*P.v*.45,n=Math.floor(RNN*cl(rv*1.1,.15,1));
   for(let i=0;i<RNN;i++){const q=rn[i],o=i*6;if(i>=n){rnP.fill(0,o,o+6);continue}q[1]-=fall;q[2]+=fwd;if(q[1]<-5||q[2]>-1){q[0]=rr(-11,11);q[1]=rr(5,9);q[2]=-rr(1.5,30)}rnP[o]=q[0];rnP[o+1]=q[1];rnP[o+2]=q[2];rnP[o+3]=q[0]+.06;rnP[o+4]=q[1]+.85;rnP[o+5]=q[2]-.12}rnG.attributes.position.needsUpdate=true}}
 function wxLabel(){const w=wxNow();let s=w.storm?"STORM":w.rain>=.6?"RAIN":w.rain>0?"DRIZZLE":w.fog?"HAZE":w.cloud>.75?"OVERCAST":w.cloud>.35?"CLOUDY":E.night>.5?"CLEAR NIGHT":"CLEAR";
  const ms=simMs(),tm=new Date(ms).toLocaleTimeString("en-SG",{timeZone:"Asia/Singapore",hour:"numeric",minute:"2-digit"}).toUpperCase();
  const sim=OVR.hour!=null||OVR.wx;return s+(WX.ok&&!OVR.wx&&WX.temp!=null?" "+Math.round(WX.temp)+"°":"")+" · "+tm+(sim?" · SIM":"")}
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
 const hud=document.createElement("div");hud.className="r3-hud";hud.innerHTML=`<div class="r3-p r3-tl"><span>NEAR MISSES</span><b id="r3nm">0</b></div><div class="r3-p r3-tc"><span>SCORE</span><b id="r3sc">0</b></div><div class="r3-p r3-tr"><b id="r3tm">0:00</b><span>TIME</span></div><div class="r3-wx" id="r3wx"></div><div class="r3-cr" id="r3cr" hidden title="This work is based on &quot;2017 Chevrolet Camaro ZL1&quot; by Ddiaz Design, licensed under CC BY 4.0; optimised and repainted. Pedestrians: Quaternius (CC0)."><a href="https://sketchfab.com/3d-models/2017-chevrolet-camaro-zl1-c57c5b0ff3e347c5aa40795a23e22187" target="_blank" rel="noopener">Camaro ZL1 model by Ddiaz Design</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a> · modified</div>
  <div class="r3-pop" id="r3pop" aria-hidden="true"><i class="r3-ico"></i><em id="r3pa"></em><strong id="r3pb"></strong><b id="r3pc"></b></div>
  <div class="r3-bl"><div class="r3-tag" id="r3dr">DRIFT <i>★</i></div><div class="r3-tag" id="r3ms">NEAR MISS <i>★</i></div><div class="r3-boost" id="r3bo"><u id="r3bf"></u><span id="r3bl">BOOST</span></div></div>
  <div class="r3-spd"><span>MPH</span><b id="r3mph">0</b></div><div class="r3-hint" id="r3hint">Tap the road to boost</div>`;
 wrap.appendChild(hud);const $h=id=>hud.querySelector("#"+id),H={nm:$h("r3nm"),sc:$h("r3sc"),tm:$h("r3tm"),pop:$h("r3pop"),pa:$h("r3pa"),pb:$h("r3pb"),pc:$h("r3pc"),dr:$h("r3dr"),ms:$h("r3ms"),bf:$h("r3bf"),bo:$h("r3bo"),bl:$h("r3bl"),mph:$h("r3mph"),hint:$h("r3hint"),wx:$h("r3wx")},HC={};let wxT=0;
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
  P.score+=dt*P.v*(boosting?4:2);P.spin+=P.v*dt/.352;traffic(dt);chunksTick(P.d)}
 /* ---------- render ---------- */
 const cpos=new T.Vector3(),clook=new T.Vector3(),cl0=new T.Vector3(),camInit={v:false};
 function place(){at(P.d,P.x,tmp);const h=tmp.h-P.slip;PL.g.position.set(tmp.x,0,tmp.z);PL.g.rotation.set(0,h,0);PL.body.rotation.set(0,0,P.roll);PL.body.position.y=RM?0:Math.sin(P.t*23)*.006*P.v/60;
  PL.wh.forEach(w=>{w.w.rotation.x=P.spin;w.s.rotation.y=w.front?P.slip*.9-P.lv*.02:0});
  const br=P.brake?1.6:1;PL.tl.color.setRGB(2.2*br,.12,.08);PL.tlg.forEach(s=>s.material.opacity=P.brake?1:.75);if(PL.tick)PL.tick();
  const bo=P.bT>0&&!RM;PL.fl.forEach((f,i)=>{f.visible=bo;if(bo){if(f.isSprite){f.material.opacity=.7+R()*.3}else{const s=.8+R()*.45;f.scale.set(1,s,1);f.position.z=f.userData.z0-.45*s}}});
  for(const c of cars){at(c.d,c.x,tmp2);c.m.g.position.set(tmp2.x,0,tmp2.z);c.m.g.rotation.y=tmp2.h}
  /* rear wheel fx */
  if(P.drift>.45){[-1,1].forEach((sd,k)=>{const lx=sd*.86,lz=-1.45,cs=Math.cos(h),sn=Math.sin(h),wx=tmp.x-cs*lx+sn*lz,wz=tmp.z+sn*lx+cs*lz;skid(k,wx,wz,h);
    if(R()<(mobile?.5:.8)){const s=smk[smkI];smkI=(smkI+1)%smk.length;s.s.visible=true;s.s.material.color.set(0xdedede);s.s.position.set(wx,.4,wz);s.a=.55;s.sc=1.2;s.vx=-sn*rr(-3,3)+rr(-1,1);s.vz=-cs*rr(-3,3)+rr(-1,1);s.vy=rr(.6,1.6)}})}else{skLast[0]=skLast[1]=null}
  if(E.wet>.35&&P.v>18&&!RM)[-1,1].forEach(sd=>{if(R()>(mobile?.3:.5)*E.wet)return;const lx=sd*.83,lz=-1.6,cs=Math.cos(h),sn=Math.sin(h),wx=tmp.x-cs*lx+sn*lz,wz=tmp.z+sn*lx+cs*lz,s=smk[smkI];smkI=(smkI+1)%smk.length;
   s.s.visible=true;s.s.material.color.set(0xaab6c4);s.s.position.set(wx,.25,wz);s.a=.22;s.sc=.6;s.vx=sn*-P.v*.12+rr(-.6,.6);s.vz=cs*-P.v*.12+rr(-.6,.6);s.vy=rr(.3,.9)});
  const at2=P.d;at(at2,0,tmp2)}
 function fx(dt){for(const s of smk){if(!s.s.visible)continue;s.a-=dt*.5;if(s.a<=0){s.s.visible=false;continue}s.sc+=dt*5;s.s.scale.set(s.sc,s.sc,1);s.s.position.x+=s.vx*dt;s.s.position.z+=s.vz*dt;s.s.position.y+=s.vy*dt;s.s.material.opacity=s.a}
  const bo=P.bT>0&&!RM,op=streaks.material.opacity+((bo?.55:0)-streaks.material.opacity)*Math.min(1,dt*6);streaks.material.opacity=op;
  if(op>.01){for(let i=0;i<STN;i++){const q=st[i];q.z+=dt*60;if(q.z>-.5){q.z=-rr(10,16);q.a=R()*Math.PI*2;q.r=rr(.9,2.4)}const x=Math.cos(q.a)*q.r,y=Math.sin(q.a)*q.r*.65,o=i*6;stP[o]=x;stP[o+1]=y;stP[o+2]=q.z;stP[o+3]=x*1.04;stP[o+4]=y*1.04;stP[o+5]=q.z-2.2}stG.attributes.position.needsUpdate=true}
  const cov=pt(Math.floor((P.d+2)/SEG)).cov?1:0;P.cov+=(cov-P.cov)*Math.min(1,dt*3);envTick(dt)}
 /* ---------- camera presets: chase (default), front 3/4 close-up, hood, side, drone, low rear wheel ---------- */
 let CAMM=SESS.cam,camTr=1,camNear=.3,fk=0,hc=0,hcInit=false,sideT=1,sideV=1;const camFrom={p:new T.Vector3(),l:new T.Vector3(),fov:60},lkCur=new T.Vector3(),chP=new T.Vector3(),dP=new T.Vector3(),dL=new T.Vector3(),fP=new T.Vector3(),fL=new T.Vector3();let dFov=60,dNear=.3,droneY=10,hidC=false;
 const camOff={rear3q:[2.7,1.25,-4.9],front3q:[3.1,1.15,4.6],side:[4.9,1.4,.25],low:[1.6,.55,-4.2]};
 const angd=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
 const covAt=d=>pt(Math.floor(d/SEG)).cov;
 function setCam(m,instant){if(!CAMLIST.some(c=>c[0]===m)&&!camOff[m]&&m!=="ped")m="chase";if(m===CAMM)return;
  PL.g.updateMatrixWorld(true);camFrom.p.copy(cam.position);PL.g.worldToLocal(camFrom.p);camFrom.l.copy(lkCur);PL.g.worldToLocal(camFrom.l);camFrom.fov=cam.fov;
  CAMM=m;SESS.cam=m;camTr=instant?1:0;syncCine()}
 function desired(mode,dt){/* fills dP (position), dL (look-at), dFov, dNear for a preset; world space, tracks the car (not the lane) */
  const cx=PL.g.position.x,cz=PL.g.position.z,cs=Math.cos(hc),sn=Math.sin(hc),por=W_<H_,pf=por?Math.min(1.85,1.12*H_/W_):1,sv=sideV,sw=1-Math.abs(sv),S=(lx,ly,lz,o)=>o.set(cx+lx*cs+lz*sn,ly,cz-lx*sn+lz*cs);
  dNear=.1;dFov=60;
  if(mode==="chase"){dP.copy(chP);dL.copy(cl0);dFov=P.fov;dNear=.3;return}
  if(mode==="front"){const az=RM?0:Math.sin(P.t*.35)*.1,r=1+sw*.5,lx0=2.55*sv*r,lz0=4.5,c=Math.cos(az),s2=Math.sin(az),tx=-.05*sv,tz=1.1,ox=lx0-tx,oz=lz0-tz;
   const k=por?1.4:1,tz2=por?.1:tz;S(tx+(ox*c+oz*s2)*k,.62+(por?.35:0),tz+(-ox*s2+oz*c)*k,dP);S(tx,.52,tz2,dL);dFov=por?68:46;return}
  if(mode==="hood"){S(0,1.08,1.5,dP);S(0,.95,30,dL);dFov=(por?78:68)+fk;return}
  if(mode==="side"){S(5.9*sv*(1+sw*.4)*(por?1.2:1),1.25+(por?.25:0),.7+sw*3,dP);S(0,.6,.0,dL);dFov=por?72:44;return}
  if(mode==="drone"){let cv=false;for(let k=-1;k<=8;k++)if(covAt(P.d-12+k*4)){cv=true;break}
   const ty=cv?5.6:10.2;droneY+=(ty-droneY)*Math.min(1,dt*(ty<droneY?7:2.5));S(1.4*sv,droneY,-12.5-(por?3:0),dP);S(0,.5,3.2,dL);dFov=por?66:54;dNear=.3;return}
  if(mode==="wheel"){S(1.5*sv*(1+sw*.4),.45,-3.1-sw*1.6,dP);S(-.35*sv,.8,9,dL);dFov=(por?80:66)+fk;return}
  /* legacy debug presets */
  const h=hc,o=camOff[mode]||camOff.rear3q,f=por?Math.min(2.3,1.15*H_/W_):1,c2=Math.cos(h),s3=Math.sin(h);
  if(mode==="ped"){const pd=peds.filter(p=>p.i<pedActive&&p.d>P.d+6&&p.d<P.d+60).sort((a,b)=>a.d-b.d)[0]||peds[0];at(pd.d-5.5,pd.x*.62,tmp2);dP.set(tmp2.x,1.75,tmp2.z);at(pd.d+1,pd.x,tmp2);dL.set(tmp2.x,1.05,tmp2.z)}
  else{dP.set(cx+o[0]*c2*f+o[2]*s3*f,o[1]*(f>1?1.25:1),cz-o[0]*s3*f+o[2]*c2*f);dL.set(cx,.62,cz)}dFov=40;dNear=.3}
 function camera(dt,snap){
  /* chase state: same smoothing as always, kept separate from the live camera so other presets can blend to/from it */
  const back=W_<H_?6.6:6.3,up=W_<H_?2.5:2.0;at(P.d-back,P.x*.8,tmp2);const tx=tmp2.x,tz=tmp2.z;at(P.d+9,P.x*.85,tmp2);
  cpos.set(tx,up+(RM?0:Math.sin(P.t*40)*.02*(P.bT>0?1:0)),tz);clook.set(tmp2.x,W_<H_?1.15:1.05,tmp2.z);
  if(snap||!camInit.v){chP.copy(cpos);cl0.copy(clook);camInit.v=true}else{const f=Math.min(1,dt*7);chP.lerp(cpos,f);cl0.lerp(clook,Math.min(1,dt*9))}
  const base=W_<H_?70:52;P.fov+=((base+(P.bT>0&&!RM?11:0)+P.v*.04)-P.fov)*Math.min(1,dt*3);
  if(CAMM==="chase"&&camTr>=1){cam.position.copy(chP);lkCur.copy(cl0);cam.lookAt(cl0);if(Math.abs(cam.fov-P.fov)>.05||cam.near!==.3){cam.fov=P.fov;cam.near=.3;cam.updateProjectionMatrix()}
   if(hidC){for(const c of cars)c.m.g.visible=true;hidC=false}
   sky.position.copy(cam.position);ring.position.set(cam.position.x,40,cam.position.z);return}
  /* other presets: follow the car's (lightly smoothed) heading and position */
  PL.g.updateMatrixWorld(true);const carH=PL.g.rotation.y;if(!hcInit||snap){hc=carH;hcInit=true;sideV=sideT}else hc+=angd(carH,hc)*Math.min(1,dt*(CAMM==="hood"?14:6));
  if(Math.abs(P.x)>1&&Math.sign(P.x)!==sideT)sideT=Math.sign(P.x);/* camera sits on the road-centre side of the car; flips only once the car has changed lanes */
  sideV+=(sideT-sideV)*(snap?1:Math.min(1,dt*3.2));fk+=((P.bT>0&&!RM?9:0)-fk)*Math.min(1,dt*3);
  desired(CAMM,dt);let px=dP.x,py=dP.y,pz=dP.z,lx=dL.x,ly=dL.y,lz=dL.z,fv=dFov,nr=dNear;
  if(camTr<1){camTr=Math.min(1,camTr+dt/.6);const k=eio(camTr);
   /* position blends along an arc around the car (cylindrical, car-local) so the lens never cuts through the bodywork */
   const f0=camFrom.p;fP.set(px,py,pz);PL.g.worldToLocal(fP);const r0=Math.hypot(f0.x,f0.z),t0=Math.atan2(f0.x,f0.z),r1=Math.hypot(fP.x,fP.z),t1=Math.atan2(fP.x,fP.z);
   let dl=angd(t1,t0);if(Math.abs(dl)>2.4){const sd=Math.abs(fP.x)>.3?Math.sign(fP.x):(f0.x>=0?1:-1),alt=dl-Math.sign(dl||1)*Math.PI*2;dl=Math.sin(t0+dl/2)*sd>0?dl:alt}
   const th=t0+dl*k,yy=lerp(f0.y,fP.y,k);let rr0=lerp(r0,r1,k);if(yy<1.4){const w=Math.sin(Math.PI*k);rr0=Math.max(rr0,w*1.08/Math.hypot(Math.sin(th)/1.55,Math.cos(th)/3.0))}
   fP.set(rr0*Math.sin(th),yy,rr0*Math.cos(th));PL.g.localToWorld(fP);fL.copy(camFrom.l);PL.g.localToWorld(fL);
   px=fP.x;py=fP.y;pz=fP.z;lx=lerp(fL.x,lx,k);ly=lerp(fL.y,ly,k);lz=lerp(fL.z,lz,k);fv=lerp(camFrom.fov,fv,k);nr=camTr<1?Math.min(nr,.1):nr;if(CAMM==="chase")nr=camTr<1?.1:.3}
  cam.position.set(px,Math.max(.26,py),pz);lkCur.set(lx,ly,lz);cam.lookAt(lkCur);
  if(Math.abs(cam.fov-fv)>.05||cam.near!==nr){cam.fov=fv;cam.near=nr;cam.updateProjectionMatrix()}
  /* traffic that would overlap the lens is hidden for that moment, so the camera never sits inside another car */
  hidC=true;for(const c of cars){const g=c.m.g,r=c.m.L/2+1.7;g.visible=!(py<3&&Math.hypot(g.position.x-px,g.position.z-pz)<r)}
  sky.position.copy(cam.position);ring.position.set(cam.position.x,40,cam.position.z)}
 function recenter(){const px=PL.g.position.x,pz=PL.g.position.z;if(Math.hypot(px,pz)<1500)return;OX+=px;OZ+=pz;chunks.forEach(g=>g.position.set(g.userData.ox-OX,0,g.userData.oz-OZ));
  for(let i=0;i<skP.length;i+=3){skP[i]-=px;skP[i+2]-=pz}skG.attributes.position.needsUpdate=true;skLast.forEach(l=>{if(l){l[0]-=px;l[1]-=pz}});smk.forEach(s=>{s.s.position.x-=px;s.s.position.z-=pz});cam.position.x-=px;cam.position.z-=pz;cl0.x-=px;cl0.z-=pz;chP.x-=px;chP.z-=pz;lkCur.x-=px;lkCur.z-=pz;PL.g.position.x-=px;PL.g.position.z-=pz;for(const c of cars){c.m.g.position.x-=px;c.m.g.position.z-=pz}}
 function hudTick(dt){setT("nm",String(P.nm));setT("sc",fmt(P.score));const tm=Math.floor(P.t);setT("tm",Math.floor(tm/60)+":"+String(tm%60).padStart(2,"0"));setT("mph",String(Math.round(P.v*2.237)));wxT-=dt;if(wxT<=0){wxT=1;setT("wx",wxLabel())}
  H.dr.classList.toggle("on",P.drift>.5);H.ms.classList.toggle("on",msT>0);H.bf.style.transform=`scaleX(${P.meter.toFixed(3)})`;H.bo.classList.toggle("on",P.bT>0);H.bo.classList.toggle("full",P.meter>=1);setT("bl",P.bT>0?"BOOSTING":P.meter>=1?"BOOST READY":"BOOST");
  if(popT>0){popT-=dt;if(popT<=0)H.pop.classList.remove("on")}H.hint.style.opacity=hintT>0?Math.min(1,hintT/1.5)*.9:0;
  const np=opt.np;hud.style.setProperty("--np",(np?np.offsetHeight:0)+"px")}
 /* ---------- camera control + cinematic mode (any angle but Chase fades the whole HUD, now-playing card, tab bar and header) ---------- */
 const kLb=document.createElement("div");kLb.className="r3-lb";kLb.setAttribute("aria-hidden","true");kLb.innerHTML="<i></i><i></i>";wrap.appendChild(kLb);
 const kCtl=document.createElement("div");kCtl.className="r3-cam";
 kCtl.innerHTML=`<button type="button" class="r3-cb" aria-haspopup="true" aria-expanded="false" aria-label="Camera angle"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8.5A1.5 1.5 0 0 1 5.5 7H8l1.2-2h5.6L16 7h2.5A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z"/><circle cx="12" cy="13" r="3.4"/></svg><em></em></button><div class="r3-cm" role="group" aria-label="Camera angles">${CAMLIST.map((c,i)=>`<button type="button" data-c="${c[0]}" aria-pressed="false"><kbd>${i+1}</kbd>${c[1]}</button>`).join("")}</div>`;
 wrap.appendChild(kCtl);const kB=kCtl.querySelector(".r3-cb"),kBadge=kB.querySelector("em"),kBtns=[...kCtl.querySelectorAll(".r3-cm button")];
 let lastAct=performance.now(),kOpen=false,kIdle=false;
 const isCineM=()=>CAMM!=="chase";
 function setMenu(o){kOpen=!!o;kCtl.classList.toggle("open",kOpen);kB.setAttribute("aria-expanded",String(kOpen))}
 function syncCine(){const c=isCineM();wrap.classList.toggle("cine",c);document.body.classList.toggle("r-cine",c);kBtns.forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.c===CAMM)));
  const i=CAMLIST.findIndex(x=>x[0]===CAMM);kBadge.textContent=i>0?String(i+1):"";kB.setAttribute("aria-label","Camera angle: "+(i>=0?CAMLIST[i][1]:CAMM));wakeUI();if(!c)setMenu(false)}
 function wakeUI(){lastAct=performance.now();if(kIdle){kIdle=false;kCtl.classList.remove("ghost");document.body.classList.remove("r-cine-idle")}}
 function idleTick(){const id=isCineM()&&!kOpen&&performance.now()-lastAct>2500;if(id!==kIdle){kIdle=id;kCtl.classList.toggle("ghost",id);document.body.classList.toggle("r-cine-idle",id)}if(kOpen&&isCineM()&&performance.now()-lastAct>4500)setMenu(false)}
 function pickCam(id){setCam(id);setMenu(false)}
 function cycleCam(d){const i=CAMLIST.findIndex(x=>x[0]===CAMM);pickCam(CAMLIST[(Math.max(0,i)+d+CAMLIST.length)%CAMLIST.length][0])}
 kB.addEventListener("click",()=>{wakeUI();setMenu(!kOpen)});
 kBtns.forEach(b=>b.addEventListener("click",()=>{pickCam(b.dataset.c);kB.focus({preventScroll:true})}));
 ["pointerdown","touchstart","touchmove","touchend","click","wheel"].forEach(ev=>kCtl.addEventListener(ev,e=>{e.stopPropagation();wakeUI()},{passive:true}));/* keeps the tab pager and the tap-to-boost from reacting to the control */
 ["pointerdown","pointermove","touchstart"].forEach(ev=>wrap.addEventListener(ev,e=>{wakeUI();if(ev==="pointerdown"&&kOpen&&!kCtl.contains(e.target))setMenu(false)},{passive:true}));
 function onCamKey(e){if(e.ctrlKey||e.metaKey||e.altKey||e.repeat)return;const t=e.target;if(t&&t.closest&&t.closest("input,textarea,select,[contenteditable]"))return;if(!wrap.closest("#race.act")||document.querySelector(".ov.on,.shm.on,.cbt.on"))return;
  const k=e.key;if(k==="c"||k==="C"){e.preventDefault();cycleCam(e.shiftKey?-1:1)}else if(k.length===1&&k>="1"&&k<="6"){e.preventDefault();pickCam(CAMLIST[+k-1][0])}else return;wakeUI()}
 document.addEventListener("keydown",onCamKey);
 let W_=1,H_=1;
 function resize(w,h){W_=w;H_=h;ren.setSize(w,h,false);if(comp)comp.setSize(w,h);cam.aspect=w/h;cam.updateProjectionMatrix();hud.classList.toggle("narrow",w<620);wrap.classList.toggle("r3n",w<620)}
 function frame(dt){if(dt>1/40){slowT+=dt;fastT=0}else{fastT+=dt;slowT=Math.max(0,slowT-dt*.5)}
  if(slowT>1.5&&pr>.6){pr=Math.max(.6,pr*.82);applyPR();slowT=0;if(pr<.9&&AHEAD>2)AHEAD--}
  if(fastT>6&&pr<prMax){pr=Math.min(prMax,pr*1.1);applyPR();fastT=0}
  if(!OVR.wx&&performance.now()-WX.t>6e5)fetchWx();
  update(dt);place();recenter();fx(dt);pedsTick(dt);camera(dt);hudTick(dt);idleTick();fxTick();if(comp)comp.render(dt);else ren.render(scene,cam)}
 /* ---------- HQ upgrade: real Camaro ZL1 model, PBR car paint, post-processing, rigged pedestrians (all lazy; the procedural scene above stays as the fallback) ---------- */
 let ADD=null,comp=null,bloomP=null,gradeP=null,dead=false,SKP=null,shCatch=null,envT=-1e9,envRT=null;const HQS={fx:false,car:false,peds:false,err:[]};
 function applyPR(){ren.setPixelRatio(pr);ren.setSize(W_,H_,false);if(comp){comp.setPixelRatio(pr);comp.setSize(W_,H_)}}
 const GradeShader={uniforms:{tDiffuse:{value:null},gain:{value:new T.Vector3(1,1,1)},lift:{value:new T.Vector3(0,0,0)},sat:{value:1},con:{value:1},vig:{value:.35},blur:{value:0},ctr:{value:new T.Vector2(.5,.55)},asp:{value:1}},
  vertexShader:"varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
  fragmentShader:`uniform sampler2D tDiffuse;uniform vec3 gain,lift;uniform float sat,con,vig,blur,asp;uniform vec2 ctr;varying vec2 vUv;
  void main(){vec4 c=texture2D(tDiffuse,vUv);
   if(blur>.0005){vec2 d=vUv-ctr;float k=smoothstep(.12,.6,length(d*vec2(asp,1.)));vec3 a=c.rgb;for(int i=1;i<8;i++){a+=texture2D(tDiffuse,vUv-d*(float(i)/7.)*blur*k).rgb;}c.rgb=a/8.;}
   float l=dot(c.rgb,vec3(.2126,.7152,.0722));c.rgb=max(mix(vec3(l),c.rgb,sat),0.);
   c.rgb=pow(c.rgb/.18+1e-5,vec3(con))*.18;c.rgb=c.rgb*gain+lift;
   vec2 v=(vUv-.5)*vec2(asp,1.)*.9;c.rgb*=mix(1.,smoothstep(1.05,.2,length(v)),vig);gl_FragColor=c;}`};
 function setupFX(A){const sz=ren.getDrawingBufferSize(new T.Vector2());
  const rt=new T.WebGLRenderTarget(Math.max(1,sz.x),Math.max(1,sz.y),{type:T.HalfFloatType,samples:LITE?0:4});
  comp=new A.EffectComposer(ren,rt);comp.addPass(new A.RenderPass(scene,cam));
  bloomP=new A.UnrealBloomPass(new T.Vector2(256,256),.35,.55,.92);if(LITE){const ss=bloomP.setSize.bind(bloomP);bloomP.setSize=(w,h)=>ss(Math.max(1,w*.5),Math.max(1,h*.5))}
  comp.addPass(bloomP);gradeP=new A.ShaderPass(GradeShader);comp.addPass(gradeP);comp.addPass(new A.OutputPass());
  comp.setPixelRatio(pr);comp.setSize(W_,H_);HQS.fx=true}
 /* per day / dusk / night / rain grade, bloom and speed blur */
 const gD=new T.Vector3(1.02,1,.97),gG=new T.Vector3(1.1,.98,.86),gN=new T.Vector3(.9,.97,1.13),gR=new T.Vector3(.93,.98,1.05),gT=new T.Vector3();
 function fxTick(){if(!comp)return;const u=gradeP.uniforms,nt=E.night,gd=E.gold*(1-nt*.5),rn=E.rain;
  gT.copy(gD).lerp(gN,nt).lerp(gG,gd*.85).lerp(gR,rn*.7);u.gain.value.copy(gT);u.lift.value.set(.0015,.0025,.005).multiplyScalar(nt);
  u.sat.value=lerp(lerp(1.1,.97,nt),.82,rn)+gd*.08;u.con.value=lerp(lerp(1.06,1.1,nt),.98,rn);u.vig.value=lerp(.32,.5,nt);u.asp.value=W_/H_;
  const sb=(CAMM==="chase"||CAMM==="hood"||CAMM==="wheel")&&camTr>=1&&!RM&&!LITE;u.blur.value=sb?(P.bT>0?.05:.014*cl((P.v-35)/40,0,1)):0;u.ctr.value.set(.5,W_<H_?.6:.56);
  bloomP.strength=lerp(.22,.62,nt)+rn*nt*.15+E.flash*.4;bloomP.threshold=lerp(1.05,.78,nt);bloomP.radius=lerp(.45,.6,nt)}
 /* time-of-day environment for reflections: live sky dome + horizon city + softboxes by day / sodium lamps by night (re-baked as the sky changes) */
 const envS=new T.Scene();envS.add(new T.Mesh(new T.SphereGeometry(50,32,16),new T.MeshBasicMaterial({map:TX.sky,side:T.BackSide})));
 const envKey=new T.MeshBasicMaterial({color:new T.Color(2.6,2.6,2.6)}),envCity=new T.MeshBasicMaterial({color:0x30343a}),envLamp=new T.MeshBasicMaterial({color:0}),envG=new T.MeshBasicMaterial({color:0x4a4640});
 [[0,30,0,40,1,40],[30,12,10,1,10,30],[-30,10,-10,1,8,26]].forEach(([x,y,z,a,b,c])=>{const m=new T.Mesh(new T.BoxGeometry(a,b,c),envKey);m.position.set(x,y,z);envS.add(m)});
 for(let i=0;i<30;i++){const a=i/30*Math.PI*2+rr(-.05,.05),h=rr(3,13),m=new T.Mesh(new T.BoxGeometry(rr(6,11),h,3),envCity);m.position.set(Math.cos(a)*42,h/2-2,Math.sin(a)*42);m.lookAt(0,h/2-2,0);envS.add(m)}
 for(let i=-5;i<=5;i++)[-1,1].forEach(s=>{const m=new T.Mesh(new T.BoxGeometry(.6,.25,1.8),envLamp);m.position.set(s*8,6.5,i*7);envS.add(m)});
 const envGnd=new T.Mesh(new T.PlaneGeometry(200,200),envG);envGnd.rotation.x=-Math.PI/2;envGnd.position.y=-1.2;envS.add(envGnd);
 const pmg=new T.PMREMGenerator(ren);
 function envBake(force){const now=performance.now();if(!force&&now-envT<(LITE?12e3:3500))return;envT=now;const lampOn=Math.max(E.night,E.cloud*E.rain*.6);
  envKey.color.setScalar(lerp(.22,2.6,E.day)*(1-.55*E.cloud));envLamp.color.setRGB(3.4,2.3,1.1).multiplyScalar(lampOn);envCity.color.copy(E.sky[3]).multiplyScalar(lerp(.5,.55,E.day));
  envG.color.set(0x4a4640).multiplyScalar(lerp(.12,1,E.day)*(1-E.wet*.35));
  const rt=pmg.fromScene(envS,.02);scene.environment=rt.texture;if(envRT)envRT.dispose();envRT=rt}
 /* soft contact shadow baked once from the model's own silhouette */
 function bakeShadow(obj,w,l){const rs=new T.WebGLRenderTarget(128,256),oc=new T.OrthographicCamera(-w/2,w/2,l/2,-l/2,.1,10),sc2=new T.Scene();oc.position.set(0,5,0);oc.up.set(0,0,-1);oc.lookAt(0,0,0);
  const par=obj.parent;sc2.add(obj);sc2.overrideMaterial=new T.MeshBasicMaterial({color:0xffffff});sc2.background=new T.Color(0);
  const tm=ren.toneMapping;ren.toneMapping=T.NoToneMapping;ren.setRenderTarget(rs);ren.render(sc2,oc);ren.setRenderTarget(null);ren.toneMapping=tm;if(par)par.add(obj);
  const px=new Uint8Array(128*256*4);ren.readRenderTargetPixels(rs,0,0,128,256,px);rs.dispose();sc2.overrideMaterial.dispose();
  let a=new Float32Array(128*256);for(let i=0;i<a.length;i++)a[i]=px[i*4]/255;
  const blur=(src,r)=>{const W=128,H=256,t=new Float32Array(W*H),o=new Float32Array(W*H);for(let y=0;y<H;y++)for(let x=0;x<W;x++){let s=0,n=0;for(let k=-r;k<=r;k++){const xx=x+k;if(xx>=0&&xx<W){s+=src[y*W+xx];n++}}t[y*W+x]=s/n}
   for(let y=0;y<H;y++)for(let x=0;x<W;x++){let s=0,n=0;for(let k=-r;k<=r;k++){const yy=y+k;if(yy>=0&&yy<H){s+=t[yy*W+x];n++}}o[y*W+x]=s/n}return o};
  const b1=blur(blur(a,3),3),b2=blur(a,1),d=new Uint8Array(128*256*4);for(let i=0;i<a.length;i++){d[i*4+3]=Math.round(255*Math.min(1,b1[i]*.62+b2[i]*.3))}
  const tx=new T.DataTexture(d,128,256);tx.needsUpdate=true;const m=new T.Mesh(new T.PlaneGeometry(w,l),new T.MeshBasicMaterial({map:tx,color:0,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}));
  m.rotation.x=-Math.PI/2;m.position.y=.025;m.renderOrder=1;return m}
 /* lamp glows: model-space masks drive emissive head/tail lamps from the model's own lamp geometry */
 function lampify(mat,M4,U){mat.onBeforeCompile=s=>{s.uniforms.uHL=U.hl;s.uniforms.uTL=U.tl;s.uniforms.uM=U.m;
   s.vertexShader=s.vertexShader.replace("#include <common>","#include <common>\nuniform mat4 uM;varying vec3 vOP;").replace("#include <begin_vertex>","#include <begin_vertex>\nvOP=(uM*vec4(position,1.)).xyz;");
   s.fragmentShader=s.fragmentShader.replace("#include <common>","#include <common>\nuniform float uHL,uTL;varying vec3 vOP;").replace("#include <emissivemap_fragment>",`#include <emissivemap_fragment>
   float lmL=dot(diffuseColor.rgb,vec3(.3,.59,.11));totalEmissiveRadiance+=vec3(1.,.95,.88)*uHL*smoothstep(1.72,1.92,vOP.z)*(.15+smoothstep(.3,.75,lmL)*3.);
   totalEmissiveRadiance+=vec3(1.,.035,.02)*uTL*(1.-smoothstep(-2.12,-1.92,vOP.z))*(.25+lmL*2.5);`)};mat.customProgramCacheKey=()=>"r3lamp"}
 function stripify(mat,U){mat.onBeforeCompile=s=>{s.uniforms.uM=U.m;s.uniforms.uSt=U.st;
   s.vertexShader=s.vertexShader.replace("#include <common>","#include <common>\nuniform mat4 uM;varying vec3 vOP;varying vec3 vON;").replace("#include <begin_vertex>","#include <begin_vertex>\nvOP=(uM*vec4(position,1.)).xyz;vON=normalize(mat3(uM)*normal);");
   s.fragmentShader=s.fragmentShader.replace("#include <common>","#include <common>\nuniform float uSt;varying vec3 vOP;varying vec3 vON;float stM(){float sx=abs(vOP.x),aa=fwidth(sx)*1.2+1e-4;return (smoothstep(.055-aa,.055+aa,sx)-smoothstep(.255-aa,.255+aa,sx))*smoothstep(.45,.7,normalize(vON).y)*step(.62,vOP.y)*uSt;}")
    .replace("#include <color_fragment>","#include <color_fragment>\nfloat stK=stM();diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.79,.76),stK);")
    .replace("#include <metalnessmap_fragment>","#include <metalnessmap_fragment>\nmetalnessFactor=mix(metalnessFactor,.02,stK);")
    .replace("#include <roughnessmap_fragment>","#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.4,stK);")};mat.customProgramCacheKey=()=>"r3paint"}
 function useCar(g){const root=g.scene,G=new T.Group(),body=new T.Group();G.add(body);root.updateMatrixWorld(true);
  const paint=new T.MeshPhysicalMaterial({color:0x24282e,metalness:.62,roughness:.33,clearcoat:1,clearcoatRoughness:.03,envMapIntensity:1.15});
  const glass=new T.MeshPhysicalMaterial({color:0x090b0e,metalness:0,roughness:.02,transparent:true,opacity:.66,envMapIntensity:1.7,depthWrite:false});
  const red=new T.MeshPhysicalMaterial({color:0x7a0606,roughness:.06,metalness:0,transparent:true,opacity:.8,emissive:0xff1408,emissiveIntensity:0,clearcoat:1,clearcoatRoughness:.02,depthWrite:false});
  const amber=new T.MeshPhysicalMaterial({color:0x9a4a00,roughness:.06,transparent:true,opacity:.75,emissive:0xff7a10,emissiveIntensity:0,clearcoat:1,depthWrite:false});
  const calR=new T.MeshStandardMaterial({color:0xb4121b,metalness:.35,roughness:.32});
  const U={hl:{value:0},tl:{value:0},m:{value:new T.Matrix4()},st:{value:1}},Us={m:{value:new T.Matrix4()},st:{value:1}};stripify(paint,Us);
  const v=new T.Vector3(),tlB=[new T.Box3(),new T.Box3()],hlB=[new T.Box3(),new T.Box3()];let nM=0;
  root.traverse(o=>{if(!o.isMesh)return;nM++;const n=(o.material&&o.material.name)||"";o.castShadow=!LITE;
   if(/Paint/.test(n)){o.material=paint;Us.m.value.copy(o.matrixWorld)}
   else if(/Window/.test(n)){o.material=glass;o.renderOrder=2}
   else if(/RED_GLASS/.test(n)){o.material=red;o.renderOrder=2;const p=o.geometry.attributes.position;for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld);if(v.z<-2.05&&v.y>.62)tlB[v.x>0?1:0].expandByPoint(v)}}
   else if(/ORANGE_GLASS/.test(n)){o.material=amber;o.renderOrder=2}
   else if(/Light_Material/.test(n)){const m=o.material.clone();U.m.value.copy(o.matrixWorld);lampify(m,null,U);o.material=m;const p=o.geometry.attributes.position;for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld);if(v.z>1.85&&v.y>.5)hlB[v.x>0?1:0].expandByPoint(v)}}
   else if(/CaliperLFSG2/.test(n))o.material=calR;
   if(o.material.transmission)o.material.transmission=0;if(o.material.envMapIntensity!==undefined&&o.material!==paint&&o.material!==glass)o.material.envMapIntensity=Math.max(o.material.envMapIntensity,1)});
  if(nM<10)throw new Error("model incomplete");
  const wh=[];for(const[k,front]of[["LF",1],["RF",1],["LR",0],["RR",0]]){const w=root.getObjectByName("wheel_"+k);if(!w)throw new Error("no wheel "+k);const s=new T.Group();s.position.copy(w.position);w.position.set(0,0,0);s.add(w);
   for(const c of["2","4","5"]){const m=root.getObjectByName("caliper_"+k+"_"+c);if(m){m.position.set(0,0,0);s.add(m)}}G.add(s);wh.push({s,w,front:!!front})}
  body.add(root);const shM=bakeShadow(G,2.9,5.9);
  /* tail-lamp halos, headlight flares, quad-exhaust boost flames (same look as before, moved to this model's lamp and tip positions) */
  const tlg=[],hlg=[];tlB.forEach((b,i)=>{const c=b.isEmpty()?new T.Vector3(i?.62:-.62,.84,-2.3):b.getCenter(new T.Vector3());const sp=new T.Sprite(new T.SpriteMaterial({map:TX.glow,color:0xff2a1a,blending:T.AdditiveBlending,depthWrite:false,transparent:true,opacity:.55}));sp.scale.set(.62,.28,1);sp.position.set(c.x,c.y,c.z-.1);body.add(sp);tlg.push(sp)});
  hlB.forEach((b,i)=>{const c=b.isEmpty()?new T.Vector3(i?.7:-.7,.68,2.05):b.getCenter(new T.Vector3());const sp=new T.Sprite(new T.SpriteMaterial({map:TX.glow,color:0xeaf2ff,blending:T.AdditiveBlending,depthWrite:false,transparent:true,opacity:0}));sp.scale.set(.9,.5,1);sp.position.set(c.x,c.y,c.z+.1);body.add(sp);hlg.push(sp)});
  const fl=[],fm=new T.MeshBasicMaterial({map:TX.flame,blending:T.AdditiveBlending,transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false}),fgeo=new T.ConeGeometry(.075,.9,10,1,true);
  [-1,1].forEach(sd=>{[.41,.53].forEach(x=>{const f=new T.Mesh(fgeo,fm);f.rotation.x=-Math.PI/2;f.position.set(sd*x,.3,-2.8);f.userData.z0=-2.36;f.visible=false;body.add(f);fl.push(f)});
   const fg=new T.Sprite(new T.SpriteMaterial({map:TX.glow,color:0x4aa8ff,blending:T.AdditiveBlending,depthWrite:false,transparent:true}));fg.scale.set(1.3,1.1,1);fg.position.set(sd*.47,.3,-2.5);fg.visible=false;body.add(fg);fl.push(fg)});
  const spot=new T.SpotLight(0xfff0d8,0,80,.5,.55,1.6);spot.position.set(0,.7,2.2);spot.target.position.set(0,0,24);G.add(spot,spot.target);
  G.add(shM);
  if(!LITE){shCatch=new T.Mesh(new T.PlaneGeometry(9,11),new T.ShadowMaterial({opacity:.45,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3}));shCatch.rotation.x=-Math.PI/2;shCatch.position.y=.03;shCatch.receiveShadow=true;shCatch.renderOrder=1;G.add(shCatch);
   ren.shadowMap.enabled=true;ren.shadowMap.type=T.PCFSoftShadowMap;sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);const sc=sun.shadow.camera;sc.left=-4.5;sc.right=4.5;sc.top=4.5;sc.bottom=-4.5;sc.near=1;sc.far=90;sc.updateProjectionMatrix();sun.shadow.bias=-.0004;sun.shadow.normalBias=.03;sun.shadow.radius=3}
  const tl={color:new T.Color(2.2,.12,.08)};
  const tick=()=>{const nt=E.night,on=Math.max(nt,E.rain*.55,E.fog*.6),br=tl.color.r>2.5?1:0;U.hl.value=on*1.7;U.tl.value=lerp(.3,1,on)+br*1.6;red.emissiveIntensity=lerp(.05,.9,on)+br*1.4;amber.emissiveIntensity=on*.5;
   tlg.forEach(s=>{s.scale.set(lerp(.62,.95,nt),lerp(.28,.4,nt),1);s.material.opacity=br?.75:.5});hlg.forEach(s=>{s.material.opacity=on*.5;s.scale.set(lerp(.4,.62,on),lerp(.22,.3,on),1)});if(shCatch)shCatch.material.opacity=.5*cl(E.el/8,0,1)*(1-.8*E.cloud)*(1-.9*P.cov)};
  /* swap in place: everything else keeps using PL.* */
  G.position.copy(PL.g.position);G.rotation.copy(PL.g.rotation);scene.remove(PL.g);PL.g.traverse(o=>{if(o.geometry)o.geometry.dispose()});
  Object.assign(PL,{g:G,body,wh,tl,tlg,fl,spot,tick,U,paint});scene.add(G);HQS.car=true;const cr=hud.querySelector("#r3cr");if(cr)cr.hidden=false}
 /* pedestrians: Quaternius CC0 rigged characters, one shared Walk/Idle clip set, cloned per walker */
 const _wv=new T.Vector3();
 function usePeds(g,A){const walk=T.AnimationClip.findByName(g.animations,"Walk"),idle=T.AnimationClip.findByName(g.animations,"Idle");if(!walk||!g.scenes.length)throw new Error("no walk clip");
  const pm=new T.MeshStandardMaterial({vertexColors:true,roughness:.8,metalness:0,flatShading:true,envMapIntensity:1});
  g.scenes.forEach(s=>s.traverse(o=>{if(o.isBone)o.name=o.name.replace(/_\d+$/,"");if(o.isMesh){o.material=pm;o.castShadow=false}}));/* GLTFLoader de-duplicates names across the file (Hips_1...); the shared clips target the plain bone names */
  const list=[];for(let i=0;i<NP;i++){const c=A.skClone(g.scenes[i%g.scenes.length]);c.visible=false;scene.add(c);const mx=new T.AnimationMixer(c),aw=mx.clipAction(walk),ai=idle?mx.clipAction(idle):null;aw.play();aw.time=R()*walk.duration;if(ai){ai.play();ai.setEffectiveWeight(0)}
   const um=new T.Mesh(umbG,new T.MeshStandardMaterial({color:new T.Color(pick(UM)),roughness:.55,side:T.DoubleSide}));um.visible=false;um.scale.setScalar(.95);c.add(um);
   list.push({o:c,mx,aw,ai,um,ua:c.getObjectByName("UpperArmR"),la:c.getObjectByName("LowerArmR"),wr:c.getObjectByName("WristR"),w:-1})}
  for(const m of[pLeg,pArm,pTor,pHead,pHair,pUmb])m.visible=false;SKP=list;HQS.peds=true}
 const _q1=new T.Quaternion(),_d1=new T.Vector3(),_d2=new T.Vector3();
 function aimBone(b,child,dirW){if(!b||!child)return;b.parent.getWorldQuaternion(_q1).invert();_d1.copy(dirW).applyQuaternion(_q1).normalize();_d2.copy(child.position).normalize();b.quaternion.setFromUnitVectors(_d2,_d1);b.updateMatrixWorld(true)}
 const armU=new T.Vector3(-.28,-.8,.5),armL=new T.Vector3(.12,.72,.68),_qa=new T.Quaternion();
 function skPed(p,s,yaw,x,z,umb,dt){const o=s.o,wk=p.mode==="walk";o.visible=true;o.position.set(x,.2,z);o.rotation.y=yaw;o.scale.setScalar(p.sc*.96);
  const w=wk?1:0;if(s.w!==w){s.w=w;s.aw.setEffectiveWeight(w);if(s.ai)s.ai.setEffectiveWeight(1-w);else if(!w)s.aw.setEffectiveWeight(1)}
  s.aw.timeScale=wk?p.v/(1.28*p.sc):.0;const near=Math.abs(p.d-P.d)<(LITE?70:120);if(near&&dt>0)s.mx.update(Math.min(dt,.1));
  s.um.visible=umb;if(umb&&near&&s.ua&&s.la&&s.wr){o.updateMatrixWorld(true);o.getWorldQuaternion(_qa);aimBone(s.ua,s.la,_d1.copy(armU).applyQuaternion(_qa));aimBone(s.la,s.wr,_d1.copy(armL).applyQuaternion(_qa));
   s.wr.getWorldPosition(_wv);o.worldToLocal(_wv);s.um.position.set(_wv.x,_wv.y+.9,_wv.z)}else if(umb){s.um.position.set(-.2,1.95,.25)}}
 function hqLoad(){const ld=document.createElement("div");ld.className="r3-ld";ld.setAttribute("aria-live","polite");ld.textContent="Loading Camaro ZL1…";wrap.appendChild(ld);
  const end=()=>{ld.classList.add("done");setTimeout(()=>ld.remove(),700)};
  import("./vendor/three-addons-r170.min.js").then(A=>{if(dead)return;ADD=A;try{setupFX(A)}catch(e){comp=null;HQS.err.push("fx");console.warn("redline fx off:",e&&e.message)}
   try{envBake(true)}catch(e){}
   const L=new A.GLTFLoader(),pg={c:[0,2.5e6],p:[0,9e5]},up=()=>{const f=(pg.c[0]+pg.p[0])/(pg.c[1]+pg.p[1]);ld.textContent="Loading Camaro ZL1 · "+Math.min(99,Math.round(f*100))+"%"};
   const pc=L.loadAsync("assets/redline/camaro_zl1.glb?v=46",e=>{pg.c=[e.loaded,e.total||pg.c[1]];up()}).then(g=>{if(!dead)useCar(g)}).catch(e=>{HQS.err.push("car");console.warn("redline Camaro model off (procedural car kept):",e&&e.message)});
   const pp=L.loadAsync("assets/redline/peds.glb?v=46",e=>{pg.p=[e.loaded,e.total||pg.p[1]];up()}).then(g=>{if(!dead)usePeds(g,A)}).catch(e=>{HQS.err.push("peds");console.warn("redline pedestrians off (simple figures kept):",e&&e.message)});
   Promise.all([pc,pp]).then(end)}).catch(e=>{HQS.err.push("addons");console.warn("redline HQ off:",e&&e.message);end()})}
 const _sd=new T.Vector3();
 /* initial world */
 chunksTick(P.d,true);for(let i=0;i<nWant;i++)spawn(P.d+40,P.d+(mobile?300:380));place();envTick(0,true);pedsTick(0);camera(0,true);
 syncCine();envBake(true);hqLoad();return{frame,resize,wake:wakeUI,boost:()=>{P.meter=1},cams:()=>CAMLIST.map(c=>c[0]),setCam:m=>{setCam(m);return CAMM},camInfo:()=>({m:CAMM,p:cam.position.toArray().map(v=>+v.toFixed(2)),car:PL.g.position.toArray().map(v=>+v.toFixed(2)),x:+P.x.toFixed(2),sideV:+sideV.toFixed(2),sideT,d:+P.d.toFixed(0),hid:cars.filter(c=>c.m.g.visible===false).length}),
  state:()=>({d:P.d,x:P.x,v:P.v,mph:Math.round(P.v*2.237),drift:P.drift,slip:P.slip,bT:P.bT,meter:P.meter,score:P.score,nm:P.nm,cars:cars.length,chunks:chunks.size,pr,AHEAD,k:pt(Math.floor(P.d/SEG)).k,cov:P.cov,calls:ren.info.render.calls,tris:ren.info.render.triangles,hq:{...HQS,lite:LITE,fx:!!comp,peds:!!SKP},
   env:{el:+E.el.toFixed(1),day:+E.day.toFixed(2),night:+E.night.toFixed(2),cloud:+E.cloud.toFixed(2),rain:+E.rain.toFixed(2),wet:+E.wet.toFixed(2),code:E.code,live:WX.ok,ovr:OVR,label:wxLabel()},peds:pedActive,waiting:peds.filter(p=>p.mode==="wait"&&p.i<pedActive).length}),
  env:o=>{OVR={};if(o&&o.hour!=null)OVR.hour=+o.hour;if(o&&o.wx&&SIMW[o.wx])OVR.wx=o.wx;envTick(0,true);pedsTick(0);wxT=0;return wxLabel()},hqDbg:k=>{if(k==="noenv")scene.environment=null;if(k==="nofx")comp=null;if(k==="noshadow"){ren.shadowMap.enabled=false;scene.traverse(o=>{if(o.material)o.material.needsUpdate=true})}if(k==="mats"){const r=[];PL.g.traverse(o=>{if(o.isMesh)r.push(o.name+"|"+o.material.type+"|"+(o.material.map?"map":"-")+"|"+o.material.color.getHexString()+"|m"+o.material.metalness+"|r"+o.material.roughness)});return r}return k},cam:m=>{setCam(m||"chase",true);syncCine();camera(0,true);return CAMM},
  seek:fn=>{let ok=false;for(let i=0;i<3000;i++){update(1/60);place();fx(1/60);recenter();pedsTick(1/60);if(fn(P,pt(Math.floor(P.d/SEG)))){ok=true;break}}chunksTick(P.d,true);camera(1/60,true);return ok},
  destroy:()=>{dead=true;try{comp&&comp.dispose();pmg.dispose();envRT&&envRT.dispose();ren.dispose();ren.forceContextLoss()}catch(e){}document.removeEventListener("keydown",onCamKey);document.body.classList.remove("r-cine","r-cine-idle");cv.remove();hud.remove();kCtl.remove();kLb.remove();wrap.classList.remove("cine")}}}
