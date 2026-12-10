/* Garage 3D: NFSU-style night garage showroom for the dashboard's Garage tab (Three.js r170, self-hosted in vendor/, MIT).
   Loaded only when the Garage tab opens and WebGL works. Window shows real Singapore time of day (sun position) and live Open-Meteo weather (rl-env.js).
   Debug/simulation: ?rtime=HH:MM&rwx=clear|cloudy|overcast|fog|drizzle|rain|storm, ?rq=lite|full. No audio, no storage. All textures are generated here (original art).
   Car: assets/redline/camaro_zl1.glb — "2017 Chevrolet Camaro ZL1" by Ddiaz Design (https://sketchfab.com/3d-models/2017-chevrolet-camaro-zl1-c57c5b0ff3e347c5aa40795a23e22187),
   CC BY 4.0 (http://creativecommons.org/licenses/by/4.0/). Modified: optimised; paint, stripes and lamp glow applied in-engine. The credit is shown in the tab UI.
   Floor reflection: planar mirror pass (same maths as three.js examples Reflector, MIT) blended into a rough concrete material. */
import * as T from "./vendor/three-r170.module.min.js";
import {sunPos,moonPhase,parseOvr,WX,fetchWx,wxNow,simMs,wxText} from "./rl-env.js?v=47";
const R=Math.random,rr=(a,b)=>a+R()*(b-a),ri=(a,b)=>Math.floor(rr(a,b+1)),cl=(v,a,b)=>v<a?a:v>b?b:v,lerp=(a,b,t)=>a+(b-a)*t,eio=p=>.5-Math.cos(cl(p,0,1)*Math.PI)/2;
const sm=(a,b,x)=>{const t=cl((x-a)/(b-a),0,1);return t*t*(3-2*t)};
function seeded(s){return()=>{s=(s*16807)%2147483647;return(s-1)/2147483646}}
function cnv(w,h){const c=document.createElement("canvas");c.width=w;c.height=h;return[c,c.getContext("2d")]}
function tex(c,rep,srgb=true){const t=new T.CanvasTexture(c);if(srgb)t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;if(rep)t.repeat.set(rep[0],rep[1]);return t}
function noise(g,w,h,n,a,b,al,rnd=R){for(let i=0;i<n;i++){g.fillStyle=`rgba(${rnd()<.5?a:b},${al*rnd()})`;const s=rnd()*2.2+.6;g.fillRect(rnd()*w,rnd()*h,s,s)}}
function texRad(stops,s=64){const[c,g]=cnv(s,s),gr=g.createRadialGradient(s/2,s/2,0,s/2,s/2,s/2);stops.forEach(([o,col])=>gr.addColorStop(o,col));g.fillStyle=gr;g.fillRect(0,0,s,s);return tex(c)}
/* room size (metres): x ±RX, z ±RZ, ceiling RH */
const RX=8,RZ=7,RH=4.6,BW=2.7,BH=3.0;/* brick tile covers 2.7 m × 3.0 m (12 bricks × 40 courses) */
/* ---------- procedural textures (original art) ---------- */
function texBrick(S){const[c,g]=cnv(S,S),[cb,gb]=cnv(S,S),pu=S/BW,pv=S/BH,rnd=seeded(77);g.fillStyle="#2b2624";g.fillRect(0,0,S,S);gb.fillStyle="#000";gb.fillRect(0,0,S,S);
 const bw=.225*pu,bh=.075*pv,m=Math.max(1,.011*pu);
 for(let r=0;r<40;r++){const off=(r%2)*bw/2;for(let k=-1;k<13;k++){const x=k*bw+off,y=r*bh,h=8+rnd()*12,s=22+rnd()*22,l=15+rnd()*13;
  g.fillStyle=`hsl(${h},${s}%,${l}%)`;g.fillRect(x+m/2,y+m/2,bw-m,bh-m);
  g.fillStyle=`rgba(0,0,0,${rnd()*.25})`;g.fillRect(x+m/2,y+bh*.6,bw-m,bh*.4-m/2);
  if(rnd()<.18){g.fillStyle=`rgba(${rnd()<.5?"90,80,70":"10,8,8"},${rr(.15,.35)})`;g.fillRect(x+rnd()*bw*.6,y+m,rr(4,bw*.4),bh-2*m)}
  const v=110+rnd()*70;gb.fillStyle=`rgb(${v},${v},${v})`;gb.fillRect(x+m*.8,y+m*.8,bw-m*1.6,bh-m*1.6)}}
 noise(g,S,S,S*S/40,"20,16,14","120,105,95",.35,rnd);noise(gb,S,S,S*S/60,"40,40,40","255,255,255",.35,rnd);
 const t=tex(c),tb=tex(cb,null,false);return[t,tb]}
/* knock mortar lines out of painted decals so the paint sits on the bricks */
function mortar(g,w,h,pxm,u0,v0){g.save();g.globalCompositeOperation="destination-out";g.fillStyle="rgba(0,0,0,.6)";const bw=.225,bh=.075,mm=.012;
 for(let vy=Math.floor(v0/bh)*bh;vy<v0+h/pxm+bh;vy+=bh){const yp=h-(vy-v0)*pxm;g.fillRect(0,yp-mm*pxm/2,w,mm*pxm);const row=Math.round(vy/bh),off=(row%2)*bw/2;
  for(let ux=Math.floor((u0-off)/bw)*bw+off;ux<u0+w/pxm+bw;ux+=bw){const xp=(ux-u0)*pxm;g.fillRect(xp-mm*pxm/2,yp-bh*pxm,mm*pxm,bh*pxm)}}g.restore()}
function drips(g,x0,x1,y,col,n,maxL){g.fillStyle=col;for(let i=0;i<n;i++){const x=rr(x0,x1),l=rr(8,maxL),w=rr(1.5,3.5);g.fillRect(x,y-4,w,l);g.beginPath();g.arc(x+w/2,y+l-4,w*.9,0,7);g.fill()}}
function piece(g,txt,x,y,size,font,c1,c2,c3,skew){g.save();g.translate(x,y);g.transform(1,0,skew||-.12,1,0,0);g.font=`${size}px ${font}`;g.textBaseline="alphabetic";g.lineJoin="round";
 /* overspray */g.shadowColor=c2;g.shadowBlur=size*.35;g.lineWidth=size*.32;g.strokeStyle="rgba(10,10,14,.9)";g.strokeText(txt,size*.06,size*.08);g.shadowBlur=0;
 /* 3D extrusion */for(let i=8;i>0;i--){g.fillStyle=i>1?"#0c0c12":"#16161f";g.fillText(txt,i*size*.012,i*size*.012)}
 g.lineWidth=size*.2;g.strokeStyle="#f4f4f6";g.strokeText(txt,0,0);g.lineWidth=size*.1;g.strokeStyle="#0b0b10";g.strokeText(txt,0,0);
 const w=g.measureText(txt).width,gr=g.createLinearGradient(0,-size*.8,0,size*.05);gr.addColorStop(0,c1);gr.addColorStop(.55,c2);gr.addColorStop(1,c3);g.fillStyle=gr;g.fillText(txt,0,0);
 g.globalAlpha=.55;g.fillStyle="#fff";for(let i=0;i<w/size*4;i++){g.beginPath();g.ellipse(rr(0,w),-size*rr(.45,.68),rr(3,size*.07),rr(1,size*.025),-.3,0,7);g.fill()}g.globalAlpha=1;
 drips(g,size*.1,w-size*.1,size*.02,c3,Math.round(w/size*3),size*.5);g.restore();return w}
function tag(g,txt,x,y,size,col,rot){g.save();g.translate(x,y);g.rotate(rot||-.08);g.font=`italic 700 ${size}px "Barlow Condensed",sans-serif`;g.lineWidth=size*.07;g.strokeStyle=col;g.lineCap="round";g.lineJoin="round";g.strokeText(txt,0,0);
 const w=g.measureText(txt).width;g.beginPath();g.moveTo(-size*.1,size*.18);g.bezierCurveTo(w*.3,size*.32,w*.7,size*.05,w+size*.3,size*.22);g.stroke();drips(g,0,w,size*.12,col,3,size*.45);g.restore()}
function decal(W,H,pxm,u0,v0,draw){const[c,g]=cnv(W,H);draw(g,W,H);mortar(g,W,H,pxm,u0,v0);const t=tex(c);t.wrapS=t.wrapT=T.ClampToEdgeWrapping;return t}
function texShutter(){const[c,g]=cnv(512,512);const sl=512/16;for(let i=0;i<16;i++){const y=i*sl,gr=g.createLinearGradient(0,y,0,y+sl);gr.addColorStop(0,"#5a6068");gr.addColorStop(.2,"#8b929b");gr.addColorStop(.55,"#4c525a");gr.addColorStop(.85,"#30343a");gr.addColorStop(1,"#1a1c20");g.fillStyle=gr;g.fillRect(0,y,512,sl)}
 noise(g,512,512,14000,"30,30,30","180,180,180",.25);for(let i=0;i<14;i++){g.fillStyle=`rgba(110,70,40,${rr(.06,.2)})`;g.fillRect(rr(0,512),rr(0,512),rr(2,8),rr(20,160))}
 const[cb,gb]=cnv(16,512);for(let i=0;i<16;i++){const y=i*sl,gr=gb.createLinearGradient(0,y,0,y+sl);gr.addColorStop(0,"#202020");gr.addColorStop(.35,"#e0e0e0");gr.addColorStop(.8,"#606060");gr.addColorStop(1,"#000");gb.fillStyle=gr;gb.fillRect(0,y,16,sl)}
 return[tex(c),tex(cb,null,false)]}
function texFloor(){const S=1024,[c,g]=cnv(S,S),[cb,gb]=cnv(S,S),rnd=seeded(9);g.fillStyle="#55575b";g.fillRect(0,0,S,S);gb.fillStyle="#808080";gb.fillRect(0,0,S,S);
 for(let i=0;i<60;i++){const gr=g.createRadialGradient(0,0,0,0,0,1);const x=rnd()*S,y=rnd()*S,r=rr(40,220),a=rr(.04,.14);g.save();g.translate(x,y);g.scale(r,r*rr(.5,1));gr.addColorStop(0,`rgba(${rnd()<.6?"20,20,22":"120,118,112"},${a})`);gr.addColorStop(1,"rgba(0,0,0,0)");g.fillStyle=gr;g.fillRect(-1,-1,2,2);g.restore()}
 noise(g,S,S,90000,"30,30,32","140,140,140",.3,rnd);noise(gb,S,S,60000,"60,60,60","200,200,200",.5,rnd);
 /* saw-cut joints every 2 m (texture = 4 m) */g.fillStyle="rgba(15,15,17,.85)";gb.fillStyle="#000";[0,S/2].forEach(p=>{g.fillRect(p-2,0,4,S);g.fillRect(0,p-2,S,4);gb.fillRect(p-2,0,4,S);gb.fillRect(0,p-2,S,4)});
 g.strokeStyle="rgba(12,12,14,.6)";gb.strokeStyle="#111";for(let i=0;i<10;i++){let x=rnd()*S,y=rnd()*S;g.lineWidth=gb.lineWidth=rr(1,2.2);g.beginPath();gb.beginPath();g.moveTo(x,y);gb.moveTo(x,y);for(let k=0;k<8;k++){x+=rr(-30,30);y+=rr(-30,30);g.lineTo(x,y);gb.lineTo(x,y)}g.stroke();gb.stroke()}
 /* tyre marks */g.strokeStyle="rgba(8,8,8,.22)";g.lineWidth=26;for(let i=0;i<3;i++){g.beginPath();g.moveTo(rnd()*S,0);g.bezierCurveTo(rnd()*S,S*.3,rnd()*S,S*.6,rnd()*S,S);g.stroke()}
 return[tex(c,[RX*2/4,RZ*2/4]),tex(cb,[RX*2/4,RZ*2/4],false)]}
/* wet mask (whole floor, no repeat): roughness map — dark = wet / mirror-like */
function texWet(){const S=512,[c,g]=cnv(S,S),rnd=seeded(5),X=x=>(x+RX)/(RX*2)*S,Z=z=>(z+RZ)/(RZ*2)*S;g.fillStyle="#b8b8b8";g.fillRect(0,0,S,S);
 const blob=(x,z,r,a)=>{const gr=g.createRadialGradient(X(x),Z(z),0,X(x),Z(z),r/(RX*2)*S);gr.addColorStop(0,`rgba(10,10,10,${a})`);gr.addColorStop(.55,`rgba(10,10,10,${a*.85})`);gr.addColorStop(1,"rgba(10,10,10,0)");g.fillStyle=gr;g.fillRect(0,0,S,S)};
 blob(0,0,4.6,1);blob(0,0,3.2,1);for(let i=0;i<26;i++)blob(rr(-RX,RX),rr(-RZ,RZ),rr(.6,2.4),rr(.5,.95));for(let i=0;i<10;i++)blob(rr(-7.5,-3),rr(-3,2),rr(.5,1.5),.9);
 noise(g,S,S,30000,"0,0,0","255,255,255",.18,rnd);const t=tex(c,null,false);t.wrapS=t.wrapT=T.ClampToEdgeWrapping;return t}
function texNeon(txt,font,w,h,col){const[c,g]=cnv(w,h);g.font=font;g.textAlign="center";g.textBaseline="middle";g.lineJoin="round";g.shadowColor=col;g.shadowBlur=h*.12;g.strokeStyle=col;g.lineWidth=h*.06;g.strokeText(txt,w/2,h/2);g.shadowBlur=h*.04;g.lineWidth=h*.03;g.strokeStyle="#fff";g.strokeText(txt,w/2,h/2);const t=tex(c);t.wrapS=t.wrapT=T.ClampToEdgeWrapping;return t}
function texChest(){const[c,g]=cnv(256,256);g.fillStyle="#8f1410";g.fillRect(0,0,256,256);noise(g,256,256,4000,"60,5,5","200,60,50",.25);
 for(let i=0;i<6;i++){const y=14+i*40;g.fillStyle="rgba(0,0,0,.45)";g.fillRect(8,y+34,240,3);g.fillStyle="#c9ccd2";g.fillRect(90,y+14,76,6);g.fillStyle="rgba(255,255,255,.25)";g.fillRect(90,y+14,76,2)}return tex(c)}
/* ---------- materials with shader hooks (shared with Redline's look) ---------- */
function lampify(mat,U){mat.onBeforeCompile=s=>{s.uniforms.uHL=U.hl;s.uniforms.uTL=U.tl;s.uniforms.uM=U.m;
  s.vertexShader=s.vertexShader.replace("#include <common>","#include <common>\nuniform mat4 uM;varying vec3 vOP;").replace("#include <begin_vertex>","#include <begin_vertex>\nvOP=(uM*vec4(position,1.)).xyz;");
  s.fragmentShader=s.fragmentShader.replace("#include <common>","#include <common>\nuniform float uHL,uTL;varying vec3 vOP;").replace("#include <emissivemap_fragment>",`#include <emissivemap_fragment>
  float lmL=dot(diffuseColor.rgb,vec3(.3,.59,.11));totalEmissiveRadiance+=vec3(1.,.95,.88)*uHL*smoothstep(1.72,1.92,vOP.z)*(.15+smoothstep(.3,.75,lmL)*3.);
  totalEmissiveRadiance+=vec3(1.,.035,.02)*uTL*(1.-smoothstep(-2.12,-1.92,vOP.z))*(.25+lmL*2.5);`)};mat.customProgramCacheKey=()=>"g3lamp"}
function stripify(mat,U){mat.onBeforeCompile=s=>{s.uniforms.uM=U.m;s.uniforms.uSt=U.st;
  s.vertexShader=s.vertexShader.replace("#include <common>","#include <common>\nuniform mat4 uM;varying vec3 vOP;varying vec3 vON;").replace("#include <begin_vertex>","#include <begin_vertex>\nvOP=(uM*vec4(position,1.)).xyz;vON=normalize(mat3(uM)*normal);");
  s.fragmentShader=s.fragmentShader.replace("#include <common>","#include <common>\nuniform float uSt;varying vec3 vOP;varying vec3 vON;float stM(){float sx=abs(vOP.x),aa=fwidth(sx)*1.2+1e-4;return (smoothstep(.055-aa,.055+aa,sx)-smoothstep(.255-aa,.255+aa,sx))*smoothstep(.45,.7,normalize(vON).y)*step(.62,vOP.y)*uSt;}")
   .replace("#include <color_fragment>","#include <color_fragment>\nfloat stK=stM();diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.79,.76),stK);")
   .replace("#include <metalnessmap_fragment>","#include <metalnessmap_fragment>\nmetalnessFactor=mix(metalnessFactor,.02,stK);")
   .replace("#include <roughnessmap_fragment>","#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.4,stK);")};mat.customProgramCacheKey=()=>"g3paint"}
/* soft additive light shaft (cone/box), brighter facing the viewer, fading downward */
function beamMat(color,str){return new T.ShaderMaterial({uniforms:{uC:{value:new T.Color(color)},uS:{value:str}},transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,
 vertexShader:"varying vec3 vN;varying vec3 vV;varying float vY;void main(){vec4 wp=modelMatrix*vec4(position,1.);vN=normalize(mat3(modelMatrix)*normal);vV=cameraPosition-wp.xyz;vY=uv.y;gl_Position=projectionMatrix*viewMatrix*wp;}",
 fragmentShader:"uniform vec3 uC;uniform float uS;varying vec3 vN;varying vec3 vV;varying float vY;void main(){float f=pow(abs(dot(normalize(vN),normalize(vV))),2.2);gl_FragColor=vec4(uC*f*pow(vY,1.4)*uS,1.);}"})}
/* rain on the window glass: static beads + sliding drops with trails */
function glassMat(){return new T.ShaderMaterial({uniforms:{uT:{value:0},uRain:{value:0},uLit:{value:new T.Color(.5,.6,.7)},uA:{value:1.55}},transparent:true,depthWrite:false,
 vertexShader:"varying vec2 vU;void main(){vU=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
 fragmentShader:`uniform float uT,uRain,uA;uniform vec3 uLit;varying vec2 vU;
 float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
 void main(){vec2 uv=vU*vec2(uA,1.)*7.;float a=0.;
  vec2 id=floor(uv*1.7),f=fract(uv*1.7)-.5;float s=h(id);vec2 c=vec2(s-.5,fract(s*13.1)-.5)*.6;float d=length((f-c)*vec2(1.,1.15));a+=smoothstep(.09*s+.03,.0,d)*step(.45,s);
  vec2 uv2=vec2(uv.x*2.2,uv.y);float col=floor(uv2.x);float hc=h(vec2(col,7.));float sp=.25+hc*.5;float y=fract(uv2.y*.18+uT*sp*.12+hc);float fx=fract(uv2.x)-.5+sin(uv2.y*3.+hc*6.)*.08;
  float drop=smoothstep(.18,.0,length(vec2(fx*1.1,(y-.9)*3.)));float trail=smoothstep(.05,.0,abs(fx))*smoothstep(.9,.2,y)*smoothstep(0.,.6,y)*.45;a+=(drop+trail)*step(.35,hc);
  a*=uRain;gl_FragColor=vec4(uLit*(.6+a*2.2),.05+a*.75);}`})}
/* =============================================================== */
export function create(opt){
 const wrap=opt.wrap,RM=!!opt.RM,mobile=Math.min(innerWidth,innerHeight)<700||/iPhone|iPad|Android/.test(navigator.userAgent);
 const LITE=(()=>{try{const q=new URLSearchParams(location.search).get("rq");if(q==="lite")return true;if(q==="full")return false}catch(e){}return mobile})();
 const cv=document.createElement("canvas");cv.className="gr-cv";cv.setAttribute("role","img");cv.setAttribute("aria-label","3D garage: a charcoal Chevrolet Camaro ZL1 with white stripes idling under blue neon. Drag to look around, pinch or scroll to zoom. A window shows the real Singapore sky and weather.");
 let ren;try{ren=new T.WebGLRenderer({canvas:cv,antialias:!mobile,powerPreference:"high-performance",stencil:false});if(!ren.getContext())throw 0}catch(e){return null}
 let dead=false;wrap.insertBefore(cv,wrap.firstChild);cv.addEventListener("webglcontextlost",e=>{e.preventDefault();if(!dead&&opt.onFail)opt.onFail("lost")});
 ren.outputColorSpace=T.SRGBColorSpace;ren.toneMapping=T.ACESFilmicToneMapping;ren.toneMappingExposure=.98;
 let pr=Math.min(devicePixelRatio||1,LITE?1.5:1.75),W_=1,H_=1,rScale=LITE?.42:.6;ren.setPixelRatio(pr);
 const scene=new T.Scene(),FOG=new T.Color(0x070b16);scene.fog=new T.FogExp2(FOG,.028);scene.background=new T.Color(0x020306);
 const cam=new T.PerspectiveCamera(40,1,.1,80);
 const OVR=parseOvr();
 /* ---------- textures ---------- */
 const[brick,brickB]=texBrick(LITE?768:1024),[shut,shutB]=texShutter(),[flo,floB]=texFloor(),wet=texWet();
 const glow=texRad([[0,"rgba(255,255,255,1)"],[.25,"rgba(255,255,255,.45)"],[1,"rgba(255,255,255,0)"]]),under=texRad([[0,"rgba(255,255,255,.9)"],[.5,"rgba(255,255,255,.35)"],[1,"rgba(255,255,255,0)"]],128);
 /* ---------- materials ---------- */
 const M={
  brick:new T.MeshStandardMaterial({map:brick,bumpMap:brickB,bumpScale:2.2,roughness:.86,vertexColors:true,envMapIntensity:.25}),
  conc:new T.MeshStandardMaterial({color:0x3a3c40,roughness:.8,envMapIntensity:.3}),
  steel:new T.MeshStandardMaterial({color:0x2a2e34,roughness:.45,metalness:.8,envMapIntensity:.8}),
  dark:new T.MeshStandardMaterial({color:0x0c0d10,roughness:.9,envMapIntensity:.2}),
  shutter:new T.MeshStandardMaterial({map:shut,bumpMap:shutB,bumpScale:3,roughness:.5,metalness:.55,envMapIntensity:.6}),
  rubber:new T.MeshStandardMaterial({color:0x121214,roughness:.82,envMapIntensity:.35}),
  neonB:new T.MeshBasicMaterial({color:new T.Color(.25,.6,4.2),toneMapped:true,fog:false}),
  neonC:new T.MeshBasicMaterial({color:new T.Color(.5,1.6,4),fog:false}),
  amberL:new T.MeshBasicMaterial({color:new T.Color(4,1.7,.45),fog:false}),
  white:new T.MeshBasicMaterial({color:new T.Color(2.6,2.8,3.2),fog:false})};
 /* floor: rough concrete + planar reflection, stronger where the wet mask is dark */
 const Ufl={tR:{value:null},uTM:{value:new T.Matrix4()},uRS:{value:LITE?.85:1}};
 const floorM=new T.MeshStandardMaterial({map:flo,bumpMap:floB,bumpScale:1.2,roughnessMap:wet,roughness:1,metalness:0,color:0x8a8c90,envMapIntensity:.35});
 floorM.onBeforeCompile=s=>{Object.assign(s.uniforms,Ufl);
  s.vertexShader=s.vertexShader.replace("#include <common>","#include <common>\nuniform mat4 uTM;varying vec4 vRP;").replace("#include <project_vertex>","#include <project_vertex>\nvRP=uTM*(modelMatrix*vec4(transformed,1.));");
  s.fragmentShader=s.fragmentShader.replace("#include <common>","#include <common>\nuniform sampler2D tR;uniform float uRS;varying vec4 vRP;").replace("#include <opaque_fragment>",`
  {vec2 ru=vRP.xy/vRP.w;float rg=roughnessFactor;vec2 dn=(normal.xy-vec2(0.,0.))*0.;float bl=rg*.014+.0012;
   vec3 rc=texture2D(tR,ru).rgb*.32+(texture2D(tR,ru+vec2(bl,0.)).rgb+texture2D(tR,ru-vec2(bl,0.)).rgb+texture2D(tR,ru+vec2(0.,bl*2.5)).rgb+texture2D(tR,ru-vec2(0.,bl*2.5)).rgb)*.17;
   float fr=.3+.7*pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),2.5);float k=uRS*smoothstep(1.,.08,rg)*fr;
   outgoingLight=outgoingLight*mix(.55,1.,rg)*(1.-k*.35)+rc*k;}
  #include <opaque_fragment>`)};floorM.customProgramCacheKey=()=>"g3floor";
 /* ---------- room ---------- */
 const room=new T.Group();scene.add(room);
 const floor=new T.Mesh(new T.PlaneGeometry(RX*2,RZ*2),floorM);floor.rotation.x=-Math.PI/2;room.add(floor);
 const ceil=new T.Mesh(new T.PlaneGeometry(RX*2,RZ*2),M.dark);ceil.rotation.x=Math.PI/2;ceil.position.y=RH;room.add(ceil);
 /* wall with optional rectangular hole; u along wall (m), v up (m); UVs in metres so bricks line up across pieces */
 function wall(len,hole){const g=new T.Group(),parts=[];if(!hole)parts.push([0,len,0,RH]);else{const[u0,u1,v0,v1]=hole;parts.push([0,u0,0,RH],[u1,len,0,RH],[u0,u1,v1,RH]);if(v0>0)parts.push([u0,u1,0,v0])}
  for(const[a,b,c,d]of parts){if(b-a<.01||d-c<.01)continue;const geo=new T.PlaneGeometry(b-a,d-c,Math.max(1,Math.round((b-a)/1.5)),Math.max(1,Math.round((d-c)/.4))),p=geo.attributes.position,uv=geo.attributes.uv,col=new Float32Array(p.count*3);
   for(let i=0;i<p.count;i++){const u=p.getX(i)+(a+b)/2,v=p.getY(i)+(c+d)/2;p.setXYZ(i,u,v,0);uv.setXY(i,u/BW,v/BH);const k=(.42+.58*sm(0,1.5,v))*(1-.45*sm(3.3,RH,v))*(.9+.1*Math.sin(u*1.7));col[i*3]=col[i*3+1]=col[i*3+2]=k}
   geo.setAttribute("color",new T.BufferAttribute(col,3));geo.computeVertexNormals();g.add(new T.Mesh(geo,M.brick))}return g}
 const WIN=[3.9,6.9,1.25,3.15];/* back wall hole: x = -RX+u → -4.1 … -1.1 */
 const back=wall(RX*2,WIN);back.position.set(-RX,0,-RZ);room.add(back);
 const SHU=[4.6,9.8,0,3.4];/* left wall hole: z = RZ-u → 2.4 … -2.8 */
 const left=wall(RZ*2,SHU);left.rotation.y=Math.PI/2;left.position.set(-RX,0,RZ);room.add(left);
 const right=wall(RZ*2);right.rotation.y=-Math.PI/2;right.position.set(RX,0,-RZ);room.add(right);
 const front=wall(RX*2);front.rotation.y=Math.PI;front.position.set(RX,0,RZ);room.add(front);
 const box=(w,h,d,m,x,y,z,p)=>{const o=new T.Mesh(new T.BoxGeometry(w,h,d),m);o.position.set(x,y,z);(p||room).add(o);return o};
 /* skirting + ceiling beams */
 [[RX*2,-RZ+.04,0],[RX*2,RZ-.04,Math.PI]].forEach(([l,z,r])=>{const o=box(l,.14,.08,M.conc,0,.07,z);o.rotation.y=r});
 for(let x=-6;x<=6;x+=4)box(.22,.32,RZ*2,M.steel,x,RH-.16,0);box(RX*2,.26,.18,M.steel,0,RH-.13,-RZ+.6);
 /* graffiti decals (original tags; paint knocked out along mortar lines) */
 const decals=[];function addDecal(t,w,h,parent,u,v,rot){const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshStandardMaterial({map:t,transparent:true,roughness:.7,envMapIntensity:.3,polygonOffset:true,polygonOffsetFactor:-2,depthWrite:false}));m.position.set(u+w/2,v+h/2,.012);parent.add(m);decals.push(m);return m}
 const PX=LITE?110:150;
 const gA=decal(Math.round(3.6*PX),Math.round(1.2*PX),PX,.3,1.55,(g,w,h)=>{const s=h*.62;piece(g,"NITE RUN",w*.04,h*.78,s,'Righteous,"Barlow Condensed",sans-serif',"#7ff3ff","#2f7dff","#b03cff",-.14);tag(g,"wanz",w*.82,h*.32,h*.2,"#f2f2f2",-.1)});
 addDecal(gA,3.6,1.2,back,.3,1.55);
 const gB=decal(Math.round(3.6*PX),Math.round(1.5*PX),PX,1.1,.5,(g,w,h)=>{const s=h*.6;piece(g,"SG65",w*.06,h*.8,s,'Righteous,sans-serif',"#ffffff","#b9c3d1","#5d6b7d",-.1);tag(g,"KRBSD",w*.7,h*.25,h*.17,"#ff9a2e",.06)});
 addDecal(gB,3.6,1.5,left,.8,.5);
 const gC=decal(Math.round(5.6*PX),Math.round(1.9*PX),PX,4,.45,(g,w,h)=>{piece(g,"TORQUE",w*.03,h*.8,h*.64,'Righteous,sans-serif',"#ffe36b","#ff8a1e","#ff2d55",-.12);tag(g,"RDLN 24/7",w*.62,h*.22,h*.16,"#7ff3ff",-.05)});
 addDecal(gC,5.6,1.9,right,4,.45);
 const gD=decal(Math.round(2.4*PX),Math.round(1.1*PX),PX,10.8,.4,(g,w,h)=>{tag(g,"low & slow",w*.05,h*.5,h*.34,"#ff5fd2",-.12);tag(g,"zl1",w*.6,h*.85,h*.3,"#f4f4f4",.04)});
 addDecal(gD,2.4,1.1,left,10.6,.6);
 /* neon sign (script) on the back wall */
 const signM=new T.MeshBasicMaterial({map:texNeon("Garage","400 150px Pacifico,cursive",1024,256,"#3ea2ff"),transparent:true,blending:T.AdditiveBlending,depthWrite:false,color:new T.Color(2.2,2.2,2.6),fog:false});
 const sign=new T.Mesh(new T.PlaneGeometry(2.6,.65),signM);sign.position.set(-6.05,3.35,-RZ+.05);room.add(sign);
 const signM2=new T.MeshBasicMaterial({map:texNeon("OPEN LATE","400 110px Monoton,sans-serif",1024,192,"#ff8a2e"),transparent:true,blending:T.AdditiveBlending,depthWrite:false,color:new T.Color(1.8,1.8,1.8),fog:false});
 const sign2=new T.Mesh(new T.PlaneGeometry(1.9,.36),signM2);sign2.position.set(RX-.05,2.75,1.6);sign2.rotation.y=-Math.PI/2;room.add(sign2);
 /* neon tubes: ceiling pair over the car, wall runs */
 const tube=(len,m,x,y,z,ry,rz)=>{const o=new T.Mesh(new T.CylinderGeometry(.03,.03,len,8),m);o.position.set(x,y,z);o.rotation.set(0,ry||0,rz===undefined?Math.PI/2:rz);room.add(o);return o};
 [-1.7,1.7].forEach(x=>{const t=tube(4.8,M.neonB,x,RH-.42,0,Math.PI/2);box(.16,.06,5,M.steel,x,RH-.36,0)});
 tube(5.2,M.neonC,3.4,3.75,-RZ+.08,0);tube(3.6,M.neonB,-RX+.08,3.8,-.2,Math.PI/2);tube(6,M.neonB,RX-.08,.25,0,Math.PI/2);tube(5,M.neonC,0,.22,RZ-.08,0);
 /* caged amber work lamps */
 const lamp=(x,y,z)=>{const o=new T.Mesh(new T.SphereGeometry(.09,12,8),M.amberL);o.position.set(x,y,z);room.add(o);const cg=new T.Mesh(new T.CylinderGeometry(.13,.13,.24,8,1,true),new T.MeshStandardMaterial({color:0x222,wireframe:true}));cg.position.copy(o.position);room.add(cg)};
 lamp(5.3,2.35,-RZ+.25);lamp(-RX+.25,2.4,-5.6);
 /* window: reveal, steel frame + muntins, outside view, rain glass */
 const wx0=-RX+WIN[0],wx1=-RX+WIN[1],wy0=WIN[2],wy1=WIN[3],wcx=(wx0+wx1)/2,wcy=(wy0+wy1)/2,ww=wx1-wx0,wh=wy1-wy0;
 box(ww+.3,.08,.42,M.conc,wcx,wy0-.04,-RZ-.12);box(ww,.06,.36,M.conc,wcx,wy1+.03,-RZ-.15);box(.06,wh,.36,M.conc,wx0-.03,wcy,-RZ-.15);box(.06,wh,.36,M.conc,wx1+.03,wcy,-RZ-.15);
 [[ww+.08,.07,wcx,wy0],[ww+.08,.07,wcx,wy1],[ww+.08,.05,wcx,wcy]].forEach(([w,h,x,y])=>box(w,h,.07,M.steel,x,y,-RZ-.2));[wx0,wx0+ww/3,wx0+ww*2/3,wx1].forEach(x=>box(.06,wh,.07,M.steel,x,wcy,-RZ-.2));
 const OW=512,OH=320,[oc,og]=cnv(OW,OH),outT=tex(oc);outT.wrapS=outT.wrapT=T.ClampToEdgeWrapping;
 const outM=new T.MeshBasicMaterial({map:outT,fog:false});const outP=new T.Mesh(new T.PlaneGeometry(8,5),outM);outP.position.set(wcx,wcy+.3,-RZ-1.6);room.add(outP);
 const glassM=glassMat();glassM.uniforms.uA.value=ww/wh;const glass=new T.Mesh(new T.PlaneGeometry(ww,wh),glassM);glass.position.set(wcx,wcy,-RZ-.18);glass.renderOrder=3;room.add(glass);
 /* roller shutter (left wall) */
 const sz0=RZ-SHU[0],sz1=RZ-SHU[1],scz=(sz0+sz1)/2,sw=sz0-sz1,sh=SHU[3];
 const shG=new T.PlaneGeometry(sw,sh);shut.repeat.set(1,sh/2.4);shutB.repeat.set(1,sh/2.4);const shM=new T.Mesh(shG,M.shutter);shM.rotation.y=Math.PI/2;shM.position.set(-RX-.1,sh/2+.04,scz);room.add(shM);
 box(.18,sh+.1,.14,M.steel,-RX-.02,sh/2,sz0+.02);box(.18,sh+.1,.14,M.steel,-RX-.02,sh/2,sz1-.02);box(.5,.55,sw+.3,M.steel,-RX+.12,sh+.28,scz);
 const leakM=new T.MeshBasicMaterial({color:0,fog:false});const leak=new T.Mesh(new T.PlaneGeometry(sw-.1,.04),leakM);leak.rotation.y=Math.PI/2;leak.position.set(-RX-.08,.02,scz);room.add(leak);
 const leakF=new T.Mesh(new T.PlaneGeometry(1.2,sw),new T.MeshBasicMaterial({map:texRad([[0,"rgba(255,255,255,.7)"],[1,"rgba(255,255,255,0)"]]),transparent:true,blending:T.AdditiveBlending,depthWrite:false,color:0}));leakF.rotation.x=-Math.PI/2;leakF.position.set(-RX+.35,.008,scz);leakF.scale.set(1,1,1);room.add(leakF);
 /* hazard stripes in front of the shutter */
 {const[c,g]=cnv(64,512);g.fillStyle="#111";g.fillRect(0,0,64,512);g.fillStyle="#e0b12a";for(let y=-64;y<512;y+=48){g.beginPath();g.moveTo(0,y);g.lineTo(64,y+40);g.lineTo(64,y+64);g.lineTo(0,y+24);g.fill()}noise(g,64,512,3000,"0,0,0","90,90,90",.6);
  const hz=new T.Mesh(new T.PlaneGeometry(.22,sw),new T.MeshStandardMaterial({map:tex(c),roughness:.75,polygonOffset:true,polygonOffsetFactor:-1}));hz.rotation.x=-Math.PI/2;hz.position.set(-RX+.5,.004,scz);room.add(hz);decals.push(hz)}
 /* props: tyre stacks, tool chest, bench, drum */
 const tyG=new T.TorusGeometry(.31,.13,10,26);const tyre=(x,y,z)=>{const o=new T.Mesh(tyG,M.rubber);o.rotation.x=Math.PI/2;o.position.set(x,y,z);room.add(o)};
 for(let i=0;i<4;i++)tyre(6.9+rr(-.03,.03),.13+i*.26,-5.9+rr(-.03,.03));for(let i=0;i<3;i++)tyre(6.95,.13+i*.26,-5.05);for(let i=0;i<2;i++)tyre(6.2,.13+i*.26,-6.1);
 const chest=box(1.15,1.05,.55,new T.MeshStandardMaterial({map:texChest(),roughness:.35,metalness:.3,envMapIntensity:.9}),-6.2,.55,-RZ+.32);box(1.15,.05,.55,M.steel,-6.2,1.1,-RZ+.32);
 box(2.6,.07,.75,M.steel,4.6,.92,-RZ+.42);[[3.4,-RZ+.15],[5.8,-RZ+.15],[3.4,-RZ+.72],[5.8,-RZ+.72]].forEach(([x,z])=>box(.06,.9,.06,M.steel,x,.45,z));
 box(.5,.3,.3,new T.MeshStandardMaterial({color:0x1d4fa8,roughness:.4,metalness:.4}),4,1.1,-RZ+.4);box(.3,.18,.24,M.dark,5.2,1.04,-RZ+.4);
 {const d=new T.Mesh(new T.CylinderGeometry(.3,.3,.88,20),new T.MeshStandardMaterial({color:0x1b4e9b,roughness:.45,metalness:.5}));d.position.set(-7.3,.44,5.9);room.add(d);const d2=d.clone();d2.position.set(-6.65,.44,6.2);room.add(d2)}
 /* turntable ring + underglow pool */
 const ring=new T.Mesh(new T.RingGeometry(3.05,3.12,96),new T.MeshBasicMaterial({color:new T.Color(.2,.5,2.2),fog:false}));ring.rotation.x=-Math.PI/2;ring.position.y=.004;room.add(ring);decals.push(ring);
 const ugM=new T.MeshBasicMaterial({map:under,color:new T.Color(.12,.42,1.6),transparent:true,blending:T.AdditiveBlending,depthWrite:false,fog:false});const ug=new T.Mesh(new T.PlaneGeometry(4.2,6.8),ugM);ug.rotation.x=-Math.PI/2;ug.position.y=.01;room.add(ug);decals.push(ug);
 /* haze: light shafts + dust */
 const beams=[];const beam=(rt,rb,h,col,s,x,y,z,seg)=>{const m=beamMat(col,s),o=new T.Mesh(new T.CylinderGeometry(rt,rb,h,seg||24,1,true),m);o.position.set(x,y,z);room.add(o);beams.push(o);return o};
 const keyBeam=beam(.35,2.4,RH-.5,0x7fa8ff,.012,0,(RH-.5)/2,0);
 const winBeam=new T.Mesh(new T.BoxGeometry(ww*.9,wh*.9,5,1,1,1),beamMat(0xcfe0ff,.03));winBeam.geometry.translate(0,0,2.5);
 {const p=winBeam.geometry.attributes.position,uv=winBeam.geometry.attributes.uv;for(let i=0;i<p.count;i++){const z=p.getZ(i);p.setY(i,p.getY(i)*(1+z*.18)-z*.55);p.setX(i,p.getX(i)*(1+z*.1));uv.setY(i,1-z/5)}winBeam.geometry.computeVertexNormals()}
 winBeam.position.set(wcx,wcy,-RZ-.1);room.add(winBeam);beams.push(winBeam);
 const DN=LITE?140:320,dP=new Float32Array(DN*3),dS=[];for(let i=0;i<DN;i++){dS.push([rr(-4,3),rr(.2,4),rr(-6.5,3),rr(0,7)]);}
 const dG=new T.BufferGeometry();dG.setAttribute("position",new T.BufferAttribute(dP,3));const dust=new T.Points(dG,new T.PointsMaterial({map:glow,color:0x9ab8ff,size:.035,transparent:true,opacity:.55,depthWrite:false,blending:T.AdditiveBlending,fog:true}));dust.frustumCulled=false;room.add(dust);
 /* ---------- lights ---------- */
 const hemi=new T.HemisphereLight(0x3a4a78,0x0a0a10,.45);scene.add(hemi);
 const key=new T.SpotLight(0xdbe6ff,62,0,.62,.75,2);key.position.set(0,RH-.3,.3);key.target.position.set(0,0,0);scene.add(key,key.target);
 const blues=[];(LITE?[[0,3.9,0]]:[[-1.7,3.9,0],[1.7,3.9,0]]).forEach(([x,y,z])=>{const l=new T.PointLight(0x2f6bff,LITE?34:22,0,2);l.position.set(x,y,z);scene.add(l);blues.push(l)});
 const ugL=new T.PointLight(0x2a7dff,7,0,2);ugL.position.set(0,.16,0);scene.add(ugL);
 const amb1=new T.PointLight(0xff8a2a,9,0,2);amb1.position.set(5.3,2.2,-RZ+.6);scene.add(amb1);
 let amb2=null;if(!LITE){amb2=new T.PointLight(0xff9a3a,7,0,2);amb2.position.set(-RX+.6,2.3,-5.5);scene.add(amb2)}
 const winL=new T.SpotLight(0xcfe0ff,30,0,.75,.85,1.6);winL.position.set(wcx,wcy+.4,-RZ-1.2);winL.target.position.set(wcx+1.2,0,-2);scene.add(winL,winL.target);
 /* ---------- environment for car reflections (rebaked as the window/sky changes) ---------- */
 const envS=new T.Scene();envS.add(new T.Mesh(new T.BoxGeometry(RX*2,RH*2,RZ*2),new T.MeshBasicMaterial({color:0x07080c,side:T.BackSide})));
 const eK=new T.MeshBasicMaterial({color:new T.Color(2.4,2.5,2.9)}),eB=new T.MeshBasicMaterial({color:new T.Color(.3,.8,5)}),eA=new T.MeshBasicMaterial({color:new T.Color(4,1.6,.35)}),eW=new T.MeshBasicMaterial({color:0x8899aa}),eF=new T.MeshBasicMaterial({color:0x0b0c10});
 const eb=(m,w,h,d,x,y,z)=>{const o=new T.Mesh(new T.BoxGeometry(w,h,d),m);o.position.set(x,y,z);envS.add(o)};
 eb(eK,3.2,.05,2.2,0,RH-.4,0);eb(eB,.12,.12,5,-1.7,RH-.4,0);eb(eB,.12,.12,5,1.7,RH-.4,0);eb(eB,5,.1,.1,3.4,3.7,-RZ+.2);eb(eB,.1,.1,6,RX-.2,.3,0);eb(eA,.4,.4,.4,5.3,2.3,-RZ+.3);eb(eA,.4,.4,.4,-RX+.3,2.4,-5.6);
 eb(eW,ww,wh,.1,wcx,wcy,-RZ+.1);eb(eF,RX*2,.05,RZ*2,0,0,0);
 const pmg=new T.PMREMGenerator(ren);let envRT=null,envT=-1e9,envC=new T.Color(-1,0,0);
 function envBake(force){const now=performance.now();if(!force&&now-envT<(LITE?2e4:5e3))return;eW.color.copy(E.win).multiplyScalar(1.6);if(!force&&Math.abs(eW.color.r-envC.r)+Math.abs(eW.color.g-envC.g)+Math.abs(eW.color.b-envC.b)<.03)return;
  envT=now;envC.copy(eW.color);const rt=pmg.fromScene(envS,.03);scene.environment=rt.texture;if(envRT)envRT.dispose();envRT=rt}
 /* ---------- outside (window view): sky, sun/moon/stars, clouds, HDB skyline, lamp, rain, lightning ---------- */
 const hx=h=>new T.Color(h),PAL={day:["#3d78c8","#7eaee0","#cbd9e4"].map(hx),gold:["#33508f","#d4906a","#ffc58c"].map(hx),night:["#02050c","#0a1428","#1c2a44"].map(hx),oDay:["#7a848f","#9aa3ab","#b6bbbf"].map(hx),oNight:["#07090d","#10151c","#1e232b"].map(hx)};
 const E={el:30,az:0,day:1,night:0,gold:0,cloud:0,rain:0,fog:0,storm:false,flash:0,flashT:4,bolt:null,moon:.5,sky:[0,1,2].map(()=>new T.Color()),win:new T.Color(.5,.6,.7),redraw:0,rainT:0};
 const srnd=seeded(4242),stars=[];for(let i=0;i<90;i++)stars.push([srnd()*OW,srnd()*OH*.6,srnd()*1.2+.3,srnd()]);
 const blocks=[];{let x=-20;while(x<OW+20){const w=30+srnd()*70,h=70+srnd()*120,far=srnd()<.4;blocks.push({x,w,h:far?h*.7:h,far,win:Array.from({length:60},()=>srnd())});x+=w+srnd()*14}}
 const clouds=[];for(let i=0;i<14;i++)clouds.push([srnd()*OW*1.4-OW*.2,srnd()*OH*.45,40+srnd()*90,18+srnd()*26,srnd()]);
 const cA=new T.Color(),cB=new T.Color(),css=c=>"#"+c.getHexString(T.SRGBColorSpace);
 function drawOutside(dt){const d=E.day,n=E.night,cc=E.cloud;const g=og;
  const gr=g.createLinearGradient(0,0,0,OH*.78);const sky=E.sky;gr.addColorStop(0,css(sky[0]));gr.addColorStop(.6,css(sky[1]));gr.addColorStop(1,css(sky[2]));g.fillStyle=gr;g.fillRect(0,0,OW,OH);
  /* stars + moon */const sv=n*(1-cl(cc*1.2,0,1));if(sv>.02){for(const[x,y,s,t]of stars){g.globalAlpha=sv*(.4+.6*t);g.fillStyle="#e8efff";g.fillRect(x,y,s,s)}g.globalAlpha=1}
  const mv=n*(1-cl(cc*1.05,0,1));if(mv>.02){const mx=OW*.72,my=OH*.2,mr=14;g.globalAlpha=mv;const mg=g.createRadialGradient(mx,my,0,mx,my,mr*4);mg.addColorStop(0,"rgba(220,230,255,.35)");mg.addColorStop(1,"rgba(220,230,255,0)");g.fillStyle=mg;g.fillRect(mx-mr*4,my-mr*4,mr*8,mr*8);
   g.fillStyle="#f2f4ff";g.beginPath();g.arc(mx,my,mr,0,7);g.fill();const ph=E.moon,ill=1-Math.abs(ph-.5)*2;g.fillStyle=css(sky[0]);g.beginPath();g.ellipse(mx+(ph<.5?-1:1)*mr*2*ill,my,mr*1.02,mr*1.02,0,0,7);if(ill<.97)g.fill();g.globalAlpha=1}
  /* sun glow (window faces roughly west-south-west; low sun shows as a disc, high sun as top glow) */
  const su=sm(-3,3,E.el)*(1-cl(cc*1.1,0,1));if(su>.02){const low=E.el<28,sx=OW*(.22+.5*cl((Math.sin(E.az)+1)/2,0,1)),sy=low?OH*(.62-E.el/28*.62):-20,col=E.gold>.2?"255,170,90":"255,246,220";
   const sg=g.createRadialGradient(sx,sy,0,sx,sy,low?120:220);sg.addColorStop(0,`rgba(${col},${.95*su})`);sg.addColorStop(.12,`rgba(${col},${.6*su})`);sg.addColorStop(1,`rgba(${col},0)`);g.fillStyle=sg;g.fillRect(0,0,OW,OH)}
  /* clouds */const nc=Math.round(clouds.length*cl(cc*1.2,0,1));const ct=cA.copy(sky[1]).lerp(cB.setRGB(.92,.93,.95),d*.7).lerp(cB.setRGB(.25,.27,.3),E.storm?.6:cc>.85?.25:0);const cs=css(ct);
  for(let i=0;i<nc;i++){const[x,y,w,h,s]=clouds[i];const xx=((x+E.rainT*2*(1+s))%(OW*1.4))-OW*.2;g.globalAlpha=lerp(.35,.85,cc)*(.6+.4*s);g.fillStyle=cs;for(let k=0;k<5;k++){g.beginPath();g.ellipse(xx+k*w*.22,y+Math.sin(k*1.7+s*5)*h*.25,w*.32,h*(.6+.3*Math.sin(k+s*9)),0,0,7);g.fill()}}
  if(cc>.85){g.globalAlpha=(cc-.85)*4*.6;g.fillStyle=cs;g.fillRect(0,0,OW,OH*.55)}g.globalAlpha=1;
  /* lightning bolt */if(E.flash>.5&&E.bolt){g.strokeStyle="rgba(235,240,255,.95)";g.lineWidth=2.5;g.shadowColor="#bcd0ff";g.shadowBlur=14;g.beginPath();E.bolt.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.stroke();g.shadowBlur=0}
  /* HDB skyline */const base=OH*.86,haze=cA.copy(sky[2]);for(const b of blocks){const bc=b.far?cB.copy(haze).lerp(cA.setRGB(.05,.06,.08),.35+.4*n):cB.setRGB(.2,.22,.25).lerp(cA.setRGB(.035,.04,.05),n).lerp(haze,.25*d);g.fillStyle=css(bc);g.fillRect(b.x,base-b.h,b.w,b.h+40);
   const rows=Math.floor(b.h/9),cols=Math.max(2,Math.floor(b.w/9));let k=0;for(let r=0;r<rows;r++){/* corridor lines */if(d>.3){g.fillStyle=`rgba(255,255,255,${.06*d})`;g.fillRect(b.x,base-b.h+r*9+6,b.w,1)}
    for(let c=0;c<cols;c++){const v=b.win[(k++)%60];if(n>.2&&v<.38*(1-.3*(r%3===0)) ){g.fillStyle=v<.12?`rgba(200,225,255,${.75*n})`:`rgba(255,${200+Math.round(v*100)},140,${.8*n})`;g.fillRect(b.x+c*9+3,base-b.h+r*9+2,4,4)}}}}
  /* rain tree + street lamp in the foreground */g.fillStyle=css(cB.setRGB(.06,.1,.07).lerp(cA.setRGB(.01,.015,.015),n));for(let k=0;k<7;k++){g.beginPath();g.ellipse(40+k*26,OH*.62+Math.sin(k*2.1)*14,48,30,0,0,7);g.fill()}g.fillRect(96,OH*.62,10,OH);
  g.fillStyle="#0d0f12";g.fillRect(OW*.86,OH*.3,5,OH);g.fillRect(OW*.86-28,OH*.3,34,4);const lo=n>.3||cc*E.rain>.5;if(lo){const lx=OW*.86-26,ly=OH*.31+4,lg=g.createRadialGradient(lx,ly,0,lx,ly,90);lg.addColorStop(0,"rgba(255,190,110,.95)");lg.addColorStop(.1,"rgba(255,160,70,.55)");lg.addColorStop(1,"rgba(255,140,50,0)");g.fillStyle=lg;g.fillRect(lx-90,ly-90,180,240)}
  g.fillStyle=css(cB.setRGB(.12,.12,.13).lerp(cA.setRGB(.03,.03,.035),n));g.fillRect(0,OH*.9,OW,OH*.1);if(E.rain>.1&&lo){g.fillStyle="rgba(255,160,80,.25)";g.fillRect(OW*.6,OH*.9,OW*.4,OH*.1)}
  /* fog / haze */if(E.fog>.02||E.rain>.02){g.fillStyle=`rgba(${Math.round(sky[2].r*255)},${Math.round(sky[2].g*255)},${Math.round(sky[2].b*255)},${Math.min(.75,E.fog*.6+E.rain*.25)})`;g.fillRect(0,0,OW,OH)}
  /* falling rain */if(E.rain>.02){g.strokeStyle=`rgba(200,215,235,${.25+.3*E.rain})`;g.lineWidth=1;g.beginPath();const nn=Math.round(160*E.rain);for(let i=0;i<nn;i++){const x=R()*OW,y=R()*OH;g.moveTo(x,y);g.lineTo(x-4,y+18)}g.stroke()}
  outT.needsUpdate=true}
 function envTick(dt,snap){const ms=simMs(OVR),sp=sunPos(ms),w=wxNow(OVR),k=snap?1:Math.min(1,dt*.6);E.el=sp.el;E.az=sp.az;E.storm=w.storm;E.moon=moonPhase(ms);
  E.day+=(sm(-7,9,sp.el)-E.day)*k;E.night+=((1-sm(-9,1,sp.el))-E.night)*k;E.gold+=(Math.exp(-Math.pow((sp.el-2.5)/6.5,2))*(1-w.cloud*.75)-E.gold)*k;
  E.cloud+=(w.cloud-E.cloud)*k;E.rain+=(w.rain-E.rain)*k;E.fog+=((w.fog?1:0)-E.fog)*k;E.rainT+=dt;
  if(E.storm&&!RM){E.flashT-=dt;if(E.flashT<=0){E.flash=1;E.flashT=rr(4,11);let x=rr(OW*.2,OW*.8),y=0;E.bolt=[[x,y]];while(y<OH*.6){x+=rr(-22,22);y+=rr(12,30);E.bolt.push([x,y])}E.redraw=0}}
  const pf=E.flash;E.flash=Math.max(0,E.flash-dt*3.2);if(pf>.5&&E.flash<=.5)E.redraw=0;
  const ce=Math.min(1,E.cloud*.95);for(let i=0;i<3;i++){cA.copy(PAL.night[i]).lerp(PAL.day[i],E.day).lerp(PAL.gold[i],E.gold*.8);cB.copy(PAL.oNight[i]).lerp(PAL.oDay[i],E.day);E.sky[i].copy(cA).lerp(cB,ce)}
  E.redraw-=dt;if(E.redraw<=0||snap){drawOutside(dt);E.redraw=E.rain>.05?(LITE?.2:.12):1}
  /* outside brightness + light spill */
  const fl=E.flash,dayL=E.day*(1-.55*E.cloud),lampOn=Math.max(E.night,E.cloud*E.rain*.6);
  outM.color.setScalar(lerp(.9,1.55,dayL)+fl*2.5);
  E.win.copy(E.sky[1]).lerp(cA.setRGB(1,.62,.3),lampOn*.55).multiplyScalar(lerp(.35,1.1,dayL)+fl*1.5);
  winL.color.set(0xd6e4ff).lerp(cA.set(0xffb070),E.gold*.7).lerp(cB.set(0xff9a3c),lampOn*(1-E.day)).lerp(cA.set(0xdfe6ff),cl(fl*1.5,0,1));winL.intensity=lerp(9,46,dayL)+fl*220;
  winBeam.material.uniforms.uC.value.copy(winL.color);winBeam.material.uniforms.uS.value=lerp(.018,.06,dayL)*(1+E.fog*.8+E.rain*.4)+fl*.2;
  leakM.color.copy(winL.color).multiplyScalar(lerp(.6,2.2,dayL)+fl*3);leakF.material.color.copy(winL.color).multiplyScalar((lerp(.12,.4,dayL)+fl)*(1+E.rain*.3));
  hemi.intensity=.42+.25*dayL+fl*1.4;glassM.uniforms.uRain.value=cl(E.rain*1.3,0,1);glassM.uniforms.uLit.value.copy(E.win).multiplyScalar(.6).addScalar(.08);
  Ufl.uRS.value=(LITE?.85:1)*(1+E.rain*.12);scene.fog.density=.026+.012*E.fog+.006*E.rain;key.intensity=62;
  if(bloomP){bloomP.strength=.5+fl*.5}}
 /* ---------- planar floor reflection ---------- */
 const rRT=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,samples:0});Ufl.tR.value=rRT.texture;const rCam=new T.PerspectiveCamera();const _p=new T.Vector3(),_t=new T.Vector3(),_m=new T.Matrix4(),_pl=new T.Plane(),_c4=new T.Vector4(),_q4=new T.Vector4();let rFrame=0;
 function reflect(){const cp=_p.setFromMatrixPosition(cam.matrixWorld);if(cp.y<.02)return;_m.extractRotation(cam.matrixWorld);_t.set(0,0,-1).applyMatrix4(_m).add(cp);
  rCam.position.set(cp.x,-cp.y,cp.z);rCam.up.set(0,1,0).applyMatrix4(_m);rCam.up.y*=-1;rCam.lookAt(_t.x,-_t.y,_t.z);rCam.far=cam.far;rCam.updateMatrixWorld();rCam.projectionMatrix.copy(cam.projectionMatrix);
  Ufl.uTM.value.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1).multiply(rCam.projectionMatrix).multiply(rCam.matrixWorldInverse);
  _pl.set(new T.Vector3(0,1,0),0).applyMatrix4(rCam.matrixWorldInverse);_c4.set(_pl.normal.x,_pl.normal.y,_pl.normal.z,_pl.constant);const P=rCam.projectionMatrix.elements;
  _q4.set((Math.sign(_c4.x)+P[8])/P[0],(Math.sign(_c4.y)+P[9])/P[5],-1,(1+P[10])/P[14]);_c4.multiplyScalar(2/_c4.dot(_q4));P[2]=_c4.x;P[6]=_c4.y;P[10]=_c4.z+1;P[14]=_c4.w;
  floor.visible=false;decals.forEach(d=>d.visible=false);const fd=scene.fog.density;scene.fog.density=fd*1.6;ren.setRenderTarget(rRT);ren.clear();ren.render(scene,rCam);ren.setRenderTarget(null);scene.fog.density=fd;floor.visible=true;decals.forEach(d=>d.visible=true)}
 /* ---------- post FX (bloom + vignette) ---------- */
 let comp=null,bloomP=null;
 const VIG={uniforms:{tDiffuse:{value:null},uV:{value:LITE?.9:1}},vertexShader:"varying vec2 vU;void main(){vU=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
  fragmentShader:"uniform sampler2D tDiffuse;uniform float uV;varying vec2 vU;void main(){vec4 c=texture2D(tDiffuse,vU);vec2 d=vU-.5;float v=1.-dot(d,d)*1.25*uV;c.rgb*=v*vec3(.96,1.,1.07);gl_FragColor=c;}"};
 /* tame single-pixel HDR glints (clearcoat speculars) before bloom so they don't bloom into blocks */
 const CLAMP={uniforms:{tDiffuse:{value:null}},vertexShader:VIG.vertexShader,fragmentShader:"uniform sampler2D tDiffuse;varying vec2 vU;void main(){vec4 c=texture2D(tDiffuse,vU);float l=max(max(c.r,c.g),c.b);c.rgb*=min(1.,3.2/max(l,1e-4));gl_FragColor=c;}"};
 function setupFX(A){const sz=ren.getDrawingBufferSize(new T.Vector2());const rt=new T.WebGLRenderTarget(Math.max(1,sz.x),Math.max(1,sz.y),{type:T.HalfFloatType,samples:LITE?0:4});
  comp=new A.EffectComposer(ren,rt);comp.addPass(new A.RenderPass(scene,cam));comp.addPass(new A.ShaderPass(CLAMP));bloomP=new A.UnrealBloomPass(new T.Vector2(256,256),.5,.45,.9);if(LITE){const ss=bloomP.setSize.bind(bloomP);bloomP.setSize=(w,h)=>ss(Math.max(1,w*.5),Math.max(1,h*.5))}
  comp.addPass(bloomP);comp.addPass(new A.ShaderPass(VIG));comp.addPass(new A.OutputPass());comp.setPixelRatio(pr);comp.setSize(W_,H_)}
 /* ---------- car (GLB) ---------- */
 const CAR={g:null,body:null,U:null,t:0,rev:0,revT:rr(14,24),fl:[],hlg:[]};
 function bakeShadow(obj,w,l){const rs=new T.WebGLRenderTarget(128,256),oc=new T.OrthographicCamera(-w/2,w/2,l/2,-l/2,.1,10),sc2=new T.Scene();oc.position.set(0,5,0);oc.up.set(0,0,-1);oc.lookAt(0,0,0);
  const par=obj.parent;sc2.add(obj);sc2.overrideMaterial=new T.MeshBasicMaterial({color:0xffffff});sc2.background=new T.Color(0);
  const tm=ren.toneMapping;ren.toneMapping=T.NoToneMapping;ren.setRenderTarget(rs);ren.render(sc2,oc);ren.setRenderTarget(null);ren.toneMapping=tm;if(par)par.add(obj);
  const px=new Uint8Array(128*256*4);ren.readRenderTargetPixels(rs,0,0,128,256,px);rs.dispose();sc2.overrideMaterial.dispose();
  const a=new Float32Array(128*256);for(let i=0;i<a.length;i++)a[i]=px[i*4]/255;
  const blur=(src,r)=>{const W=128,H=256,t=new Float32Array(W*H),o=new Float32Array(W*H);for(let y=0;y<H;y++)for(let x=0;x<W;x++){let s=0,n=0;for(let k=-r;k<=r;k++){const xx=x+k;if(xx>=0&&xx<W){s+=src[y*W+xx];n++}}t[y*W+x]=s/n}
   for(let y=0;y<H;y++)for(let x=0;x<W;x++){let s=0,n=0;for(let k=-r;k<=r;k++){const yy=y+k;if(yy>=0&&yy<H){s+=t[yy*W+x];n++}}o[y*W+x]=s/n}return o};
  const b1=blur(blur(a,4),4),b2=blur(a,1),d=new Uint8Array(128*256*4);for(let i=0;i<a.length;i++)d[i*4+3]=Math.round(255*Math.min(1,b1[i]*.75+b2[i]*.35));
  const tx=new T.DataTexture(d,128,256);tx.needsUpdate=true;const m=new T.Mesh(new T.PlaneGeometry(w,l),new T.MeshBasicMaterial({map:tx,color:0,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}));
  m.rotation.x=-Math.PI/2;m.position.y=.012;m.renderOrder=1;return m}
 function useCar(g){const root=g.scene,G=new T.Group(),body=new T.Group();G.add(body);root.updateMatrixWorld(true);
  const paint=new T.MeshPhysicalMaterial({color:0x24282e,metalness:.62,roughness:.3,clearcoat:1,clearcoatRoughness:.03,envMapIntensity:1.3});
  const glassC=new T.MeshPhysicalMaterial({color:0x090b0e,metalness:0,roughness:.02,transparent:true,opacity:.7,envMapIntensity:1.8,depthWrite:false});
  const red=new T.MeshPhysicalMaterial({color:0x7a0606,roughness:.06,transparent:true,opacity:.8,emissive:0xff1408,emissiveIntensity:.6,clearcoat:1,clearcoatRoughness:.02,depthWrite:false});
  const amber=new T.MeshPhysicalMaterial({color:0x9a4a00,roughness:.06,transparent:true,opacity:.75,emissive:0xff7a10,emissiveIntensity:.25,clearcoat:1,depthWrite:false});
  const calR=new T.MeshStandardMaterial({color:0xb4121b,metalness:.35,roughness:.32});
  const U={hl:{value:1.5},tl:{value:.9},m:{value:new T.Matrix4()}},Us={m:{value:new T.Matrix4()},st:{value:1}};stripify(paint,Us);
  const v=new T.Vector3(),hlB=[new T.Box3(),new T.Box3()];let nM=0;
  root.traverse(o=>{if(!o.isMesh)return;nM++;const n=(o.material&&o.material.name)||"";
   if(/Paint/.test(n)){o.material=paint;Us.m.value.copy(o.matrixWorld)}else if(/Window/.test(n)){o.material=glassC;o.renderOrder=2}else if(/RED_GLASS/.test(n)){o.material=red;o.renderOrder=2}else if(/ORANGE_GLASS/.test(n)){o.material=amber;o.renderOrder=2}
   else if(/Light_Material/.test(n)){const m=o.material.clone();U.m.value.copy(o.matrixWorld);lampify(m,U);o.material=m;const p=o.geometry.attributes.position;for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld);if(v.z>1.85&&v.y>.5)hlB[v.x>0?1:0].expandByPoint(v)}}
   else if(/CaliperLFSG2/.test(n))o.material=calR;
   if(o.material.transmission)o.material.transmission=0;if(o.material.envMapIntensity!==undefined&&o.material!==paint&&o.material!==glassC)o.material.envMapIntensity=Math.max(o.material.envMapIntensity,1.1)});
  if(nM<10)throw new Error("model incomplete");
  /* front wheels turned for the showroom pose */
  for(const[k,front]of[["LF",1],["RF",1],["LR",0],["RR",0]]){const w=root.getObjectByName("wheel_"+k);if(!w)continue;const s=new T.Group();s.position.copy(w.position);w.position.set(0,0,0);s.add(w);
   for(const c of["2","4","5"]){const m=root.getObjectByName("caliper_"+k+"_"+c);if(m){m.position.set(0,0,0);s.add(m)}}if(front)s.rotation.y=.32;G.add(s)}
  body.add(root);const shM=bakeShadow(G,2.9,5.9);G.add(shM);
  const hlg=[];hlB.forEach((b,i)=>{const c=b.isEmpty()?new T.Vector3(i?.7:-.7,.68,2.05):b.getCenter(new T.Vector3());const sp=new T.Sprite(new T.SpriteMaterial({map:glow,color:0xeaf2ff,blending:T.AdditiveBlending,depthWrite:false,transparent:true,opacity:.42}));sp.scale.set(.5,.26,1);sp.position.set(c.x,c.y,c.z+.1);body.add(sp);hlg.push(sp)});
  /* blue exhaust pops on the occasional rev */
  const fl=[],fm=new T.SpriteMaterial({map:glow,color:0x4aa8ff,blending:T.AdditiveBlending,depthWrite:false,transparent:true,opacity:0});[-.53,-.41,.41,.53].forEach(x=>{const s=new T.Sprite(fm);s.scale.set(.35,.35,1);s.position.set(x,.32,-2.45);body.add(s);fl.push(s)});
  if(!LITE){const hs=new T.SpotLight(0xeef3ff,26,0,.5,.6,2);hs.position.set(0,.72,2.2);hs.target.position.set(0,0,9);G.add(hs,hs.target)}
  Object.assign(CAR,{g:G,body,U,red,fm,hlg});scene.add(G);envBake(true)}
 function carTick(dt){if(!CAR.g)return;CAR.t+=dt;const t=CAR.t;CAR.revT-=dt;if(CAR.revT<=0&&!RM){CAR.rev=1;CAR.revT=rr(16,30)}CAR.rev=Math.max(0,CAR.rev-dt*1.3);
  const rv=CAR.rev>0?Math.sin((1-CAR.rev)*Math.PI):0,amp=(RM?.3:1)*(1+rv*4);
  CAR.body.position.y=(Math.sin(t*2*Math.PI*23)*.0007+Math.sin(t*2*Math.PI*7.3)*.0006)*amp;CAR.body.rotation.z=(Math.sin(t*2*Math.PI*11.7)*.0007)*amp-rv*.006;CAR.body.rotation.x=-rv*.004;
  CAR.fm.opacity=CAR.rev>.55?(CAR.rev-.55)*2*(.6+.4*Math.sin(t*60)):0;CAR.hlg.forEach(s=>s.material.opacity=.4+.04*Math.sin(t*3))}
 /* ---------- orbit camera: drag / pinch / wheel; snaps back to the hero angle on release ---------- */
 const TGT=new T.Vector3(0,.62,0),S={th:.78,ph:1.43,r:6},G_={th:.78,ph:1.43,r:6},HERO={th:.78,ph:1.43,r:6};
 let act=false,ret=null,wheelT=0,tSway=0;const ptrs=new Map();let pinch0=0;
 function heroFit(){const asp=W_/H_,port=asp<.8;cam.fov=port?56:asp<1.2?50:40;cam.updateProjectionMatrix();const vf=cam.fov*Math.PI/360,hf=Math.atan(Math.tan(vf)*asp);
  HERO.th=port?.62:.78;HERO.ph=port?1.38:1.43;HERO.r=Math.min(rMax(HERO.th,HERO.ph),Math.max((port?2.35:3.25)/Math.tan(hf),1.8/Math.tan(vf),5.4))}
 function rMax(th,ph){const dx=Math.sin(ph)*Math.sin(th),dy=Math.cos(ph),dz=Math.sin(ph)*Math.cos(th);let t=1e9;const m=.45;
  if(Math.abs(dx)>1e-4)t=Math.min(t,((dx>0?RX:-RX)-Math.sign(dx)*m-TGT.x)/dx);if(Math.abs(dz)>1e-4)t=Math.min(t,((dz>0?RZ:-RZ)-Math.sign(dz)*m-TGT.z)/dz);if(dy>1e-4)t=Math.min(t,(RH-.35-TGT.y)/dy);if(dy<-1e-4)t=Math.min(t,(.12-TGT.y)/dy);return Math.min(t,9.5)}
 function clampG(){G_.ph=cl(G_.ph,.32,1.53);G_.r=cl(G_.r,3,rMax(G_.th,G_.ph))}
 function setUI(a){if(opt.onUI)opt.onUI(a)}
 function begin(){if(!act){act=true;ret=null;G_.th=S.th;G_.ph=S.ph;G_.r=S.r;setUI(false)}}
 function release(){if(!act)return;act=false;let dth=((HERO.th+Math.sin(tSway*.2)*.05-S.th)%(Math.PI*2)+Math.PI*3)%(Math.PI*2)-Math.PI;ret={t0:performance.now(),th:S.th,ph:S.ph,r:S.r,dth};setUI(true)}
 const stop=e=>e.stopPropagation();["touchstart","touchmove","touchend"].forEach(ev=>cv.addEventListener(ev,stop,{passive:true}));
 cv.addEventListener("pointerdown",e=>{e.stopPropagation();try{cv.setPointerCapture(e.pointerId)}catch(_){}ptrs.set(e.pointerId,[e.clientX,e.clientY]);if(ptrs.size===2){const[a,b]=[...ptrs.values()];pinch0=Math.hypot(a[0]-b[0],a[1]-b[1])}begin()});
 cv.addEventListener("pointermove",e=>{const p=ptrs.get(e.pointerId);if(!p)return;const dx=e.clientX-p[0],dy=e.clientY-p[1];p[0]=e.clientX;p[1]=e.clientY;
  if(ptrs.size>=2){const[a,b]=[...ptrs.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(pinch0>0){G_.r*=pinch0/d}pinch0=d}else{const k=Math.PI*1.6/Math.max(320,Math.min(W_,900));G_.th-=dx*k;G_.ph-=dy*k*.8}clampG()});
 const up=e=>{ptrs.delete(e.pointerId);pinch0=0;if(ptrs.size===1){}if(!ptrs.size&&!wheelT)release()};["pointerup","pointercancel","lostpointercapture"].forEach(ev=>cv.addEventListener(ev,e=>{if(ptrs.has(e.pointerId))up(e)}));
 cv.addEventListener("wheel",e=>{e.preventDefault();e.stopPropagation();begin();G_.r*=Math.exp(cl(e.deltaY,-120,120)*.0014);clampG();clearTimeout(wheelT);wheelT=setTimeout(()=>{wheelT=0;if(!ptrs.size)release()},600)},{passive:false});
 cv.addEventListener("contextmenu",e=>e.preventDefault());
 function camTick(dt){tSway+=dt;const sw=RM?0:Math.sin(tSway*.2)*.05;
  if(act){const k=1-Math.exp(-dt*12);S.th+=(G_.th-S.th)*k;S.ph+=(G_.ph-S.ph)*k;S.r+=(G_.r-S.r)*k}
  else if(ret){/* wall-clock so the ~1 s glide holds even on slow frames */const p=(performance.now()-ret.t0)/1000,e=eio(p);S.th=ret.th+ret.dth*e;S.ph=lerp(ret.ph,HERO.ph,e);S.r=lerp(ret.r,HERO.r,e);if(p>=1)ret=null}
  else{S.th=HERO.th+sw;S.ph=HERO.ph;S.r=HERO.r}
  const sp=Math.sin(S.ph);cam.position.set(TGT.x+S.r*sp*Math.sin(S.th),TGT.y+S.r*Math.cos(S.ph),TGT.z+S.r*sp*Math.cos(S.th));cam.lookAt(TGT);cam.updateMatrixWorld()}
 /* ---------- loop ---------- */
 let wxT=0,slow=0,lbl="";const _ft=[];
 function frame(dt){if(dead)return;wxT-=dt;if(wxT<=0){wxT=30;if(!OVR.wx&&performance.now()-WX.t>6e5)fetchWx()}
  envTick(dt,false);carTick(dt);camTick(dt);envBake(false);
  for(let i=0;i<DN;i++){const s=dS[i];s[3]+=dt;dP[i*3]=s[0]+Math.sin(s[3]*.21+i)*.25;dP[i*3+1]=s[1]+Math.sin(s[3]*.13+i*.7)*.3;dP[i*3+2]=s[2]+Math.cos(s[3]*.17+i)*.25}dG.attributes.position.needsUpdate=true;
  glassM.uniforms.uT.value+=dt*(RM?.3:1);
  if(!LITE||(rFrame++&1)===0)reflect();
  if(comp)comp.render(dt);else ren.render(scene,cam);
  /* adaptive resolution */if(dt>1/24)slow++;else slow=Math.max(0,slow-1);if(slow>75){slow=0;if(pr>1){pr=Math.max(1,pr-.25);resize(W_,H_,true)}else if(rScale>.3){rScale=.3;resize(W_,H_,true)}}}
 function resize(w,h,force){if(!w||!h)return;if(!force&&w===W_&&h===H_)return;W_=w;H_=h;cam.aspect=w/h;heroFit();ren.setPixelRatio(pr);ren.setSize(w,h,false);
  rRT.setSize(Math.max(64,Math.round(w*pr*rScale)),Math.max(64,Math.round(h*pr*rScale)));if(comp){comp.setPixelRatio(pr);comp.setSize(w,h)}if(!act&&!ret){S.th=HERO.th;S.ph=HERO.ph;S.r=HERO.r}}
 /* ---------- loading ---------- */
 const ld=document.createElement("div");ld.className="gr-ld";ld.setAttribute("aria-live","polite");ld.textContent="Rolling the Camaro in…";wrap.appendChild(ld);const ldEnd=()=>{ld.classList.add("done");setTimeout(()=>ld.remove(),700)};
 const ST={car:false,fx:false,err:[]};
 import("./vendor/three-addons-r170.min.js").then(A=>{if(dead)return;try{setupFX(A);ST.fx=true}catch(e){comp=null;ST.err.push("fx");console.warn("garage fx off:",e&&e.message)}
  new A.GLTFLoader().loadAsync("assets/redline/camaro_zl1.glb?v=46",e=>{if(e.total)ld.textContent="Rolling the Camaro in · "+Math.min(99,Math.round(e.loaded/e.total*100))+"%"}).then(g=>{if(dead)return;useCar(g);ST.car=true;ldEnd();if(opt.onReady)opt.onReady()})
   .catch(e=>{ST.err.push("car");console.warn("garage Camaro model off:",e&&e.message);ldEnd();if(!dead&&opt.onFail)opt.onFail("car")})}).catch(e=>{ST.err.push("addons");console.warn("garage addons off:",e&&e.message);ldEnd();if(!dead&&opt.onFail)opt.onFail("addons")});
 envTick(0,true);envBake(true);if(!OVR.wx)fetchWx();
 const label=()=>"OUTSIDE · "+wxText(OVR,E.night>.5);
 return{frame,resize:(w,h)=>resize(w,h),label,
  state:()=>({lite:LITE,pr,rScale,car:ST.car,fx:ST.fx,err:ST.err,act,ret:!!ret,cam:{th:+S.th.toFixed(3),ph:+S.ph.toFixed(3),r:+S.r.toFixed(2)},hero:{...HERO},calls:ren.info.render.calls,tris:ren.info.render.triangles,
   env:{el:+E.el.toFixed(1),day:+E.day.toFixed(2),night:+E.night.toFixed(2),cloud:+E.cloud.toFixed(2),rain:+E.rain.toFixed(2),storm:E.storm,live:WX.ok,label:label()}}),
  cam:o=>{/* debug/tests: hold an orbit pose (UI hidden) or release */if(!o){release();return}begin();if(o.th!=null)G_.th=o.th;if(o.ph!=null)G_.ph=o.ph;if(o.r!=null)G_.r=o.r;clampG();S.th=G_.th;S.ph=G_.ph;S.r=G_.r;camTick(0);return{...G_}},
  env:o=>{for(const k of["hour","wx"])delete OVR[k];if(o&&o.hour!=null)OVR.hour=+o.hour;if(o&&o.wx)OVR.wx=o.wx;envTick(0,true);envBake(true);return label()},
  flash:()=>{E.flashT=0},
  destroy:()=>{dead=true;clearTimeout(wheelT);try{comp&&comp.dispose();rRT.dispose();pmg.dispose();envRT&&envRT.dispose();scene.traverse(o=>{if(o.geometry)o.geometry.dispose()});ren.dispose();ren.forceContextLoss()}catch(e){}cv.remove();ld.remove()}}}
