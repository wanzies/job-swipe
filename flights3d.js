/* Flights 3D: one live flight in WebGL (Three.js r170, self-hosted in vendor/, MIT).
   - Aircraft: assets/flights/*.glb, optimised from Flightradar24's fr24-3d-models (https://github.com/Flightradar24/fr24-3d-models), themselves from FlightGear / FGMEMBERS aircraft, GPL-2.0.
     Changed: glTF 1.0 -> 2.0, re-oriented, merged, WebP textures, quantised. See assets/flights/CREDITS.txt. Landing gear, lights and contrails are added in-engine.
   - Ground imagery tiles: Sentinel-2 cloudless 2023 by EOX IT Services GmbH (https://s2maps.eu, CC BY-NC-SA 4.0, contains modified Copernicus Sentinel data 2023);
     night lights: NASA Black Marble 2016 via NASA GIBS. Loaded as images (img-src https:), nothing cached by the service worker.
   - Weather, ground elevation and local time at the aircraft: Open-Meteo, every 10 min or 80 km.
   - Sky/sun/moon/stars from the real sun and moon position at the aircraft. No storage.
   - Airports (flights-ap.js): real runway ends from OurAirports (public domain, assets/flights/airports.json); terminal, gates, jet bridges,
     tower, vehicles and lights are generic procedural geometry. Parked or finished flights show "At gate" with garage-style orbit controls.
   - Route map: orthographic globe drawn on a 2D canvas from Natural Earth 1:110m land (public domain, assets/flights/land110.json, same origin), night side from the real sun.
   - Phones get a compact telemetry strip; the HUD button shows the full PFD. Its choice is kept in one NEW key "dash-flights-hud-v1" ("1"/"0"). */
import * as T from "./vendor/three-r170.module.min.js";
const D2R=Math.PI/180,FT=.3048,KT=.514444,RE=6371008.8,cl=(v,a,b)=>v<a?a:v>b?b:v,lerp=(a,b,t)=>a+(b-a)*t,sm=(a,b,x)=>{const t=cl((x-a)/(b-a),0,1);return t*t*(3-2*t)},Q=new URLSearchParams(location.search);
const MODELS={a380:["A388"],b744:["B744","B74S"],b748:["B748"],b773:["B773","B77W"],b772:["B772","B77L"],a359:["A359"],b789:["B789"],b788:["B788"],a346:["A346"],a333:["A333"],b738:["B738"],a320:["A320"]};
const CLOSE={A35K:"a359",B78X:"b789",B77F:"b772",B763:"a333",B764:"a333",B762:"a333",A343:"a346",A345:"a346",A342:"a346",A332:"a333",A339:"a333",A338:"a333",A306:"a333",A310:"a333",B38M:"b738",B39M:"b738",B739:"b738",B737:"b738",B736:"b738",B752:"b738",B753:"b738",A20N:"a320",A21N:"a320",A321:"a320",A319:"a320",A19N:"a320",A318:"a320",B742:"b744",B743:"b744",MD11:"a333",A3ST:"a333"};
const LEN={A388:72.7,B748:76.3,B744:70.7,A35K:73.8,A359:66.8,B77W:73.9,B773:73.9,B77L:63.7,B772:63.7,B789:62.8,B78X:68.3,B788:56.7,A346:75.4,A343:63.7,A333:63.7,A332:58.8,A339:63.7,A338:58.8,B738:39.5,B38M:39.5,B39M:42.2,B739:42.1,A320:37.6,A20N:37.6,A321:44.5,A21N:44.5,A319:33.8};
const QUAD=/^(A38|B74|A34)/,CAMS=[["chase","Chase"],["cockpit","Cockpit"],["wing","Wingtip"],["tower","Tower"],["flyby","Flyby"],["orbit","Orbit"]],CAMS_G=[["gate","Gate"],["cockpit","Cockpit"],["wing","Wingtip"],["tower","Tower"],["apron","Ramp"]];
/* tail colours by airline (ICAO), used to tint the fin of the generic house-livery models */
const LIV={SIA:0x14275e,QFA:0xd2001f,QTR:0x5c0632,UAE:0xc8102e,AIC:0xd52b1e,ANZ:0x16181c,CPA:0x006564,UAL:0x0b2a5b,AAL:0x9ea7b0,DAL:0x0b2c63,BAW:0x1c3f8c,DLH:0x0a1d4d,KAL:0x4f9bd9,ETD:0xb69a64,ANA:0x13448f,AAR:0x6c5a9a,JAL:0xd3101a,AFR:0x0b2a6b,KLM:0x00a1de,THT:0x1aa0c4,EVA:0x0d6b3c,CAL:0xc3253f,CES:0x1b3f8f,GTI:0x0e2a5c,CKS:0xc81e2a,CLX:0x2a4a8f,UPS:0x3d2416,FDX:0x4d148c,THY:0xc8102e,ACA:0x16181c,SAA:0x0b6b3a,ETH:0x0f8a3c,VIR:0xd20f26,SVA:0x1a6c4a,MAS:0x0b2a6f,THA:0x5a2a82,GIA:0x00a3b4,PAL:0x0b3a8c,VOZ:0xc8102e,ABW:0x1b3f8f,CSN:0x0a6ebd,CCA:0xc8102e,HVN:0x0b6577,TAP:0x0f7a4a,LAN:0x1b0a5c,IBE:0xd7192d,SWR:0xe3001b,AUA:0xe0201b,FIN:0x0b1560,ELY:0x0b2f86,OMA:0x8a6a3a,GFA:0xb3934f,KQA:0xc8102e,EIN:0x007a4d,ICE:0x0b3a6f,JST:0xff5a1f,SCO:0xf6c400};
const hashS=s=>{let h=7;for(const c of String(s||""))h=(h*31+c.charCodeAt(0))>>>0;return h};
const TILE_DAY=(z,x,y)=>`https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2023_3857/default/g/${z}/${y}/${x}.jpg`,TILE_NIGHT=(z,x,y)=>`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/${z}/${y}/${x}.png`;
function pickModel(t,cat){if(t){for(const k in MODELS)if(MODELS[k].includes(t))return{f:k,exact:true};if(CLOSE[t])return{f:CLOSE[t],exact:false}}return{f:/^A5|^A4/.test(cat||"")||!t?"b789":"a320",exact:false,generic:true}}
function moonPos(ms,lat,lon){const n=(ms-946728000000)/864e5,L=(218.316+13.176396*n)*D2R,M=(134.963+13.064993*n)*D2R,F=(93.272+13.22935*n)*D2R,lam=L+6.289*D2R*Math.sin(M),bet=5.128*D2R*Math.sin(F),eps=23.439*D2R;
 const ra=Math.atan2(Math.sin(lam)*Math.cos(eps)-Math.tan(bet)*Math.sin(eps),Math.cos(lam)),dec=Math.asin(Math.sin(bet)*Math.cos(eps)+Math.cos(bet)*Math.sin(eps)*Math.sin(lam)),gmst=(18.697374558+24.06570982441908*n)%24,ha=(gmst*15+lon)*D2R-ra,la=lat*D2R;
 const alt=Math.asin(Math.sin(la)*Math.sin(dec)+Math.cos(la)*Math.cos(dec)*Math.cos(ha)),az=Math.atan2(-Math.sin(ha),Math.tan(dec)*Math.cos(la)-Math.sin(la)*Math.cos(ha));return{alt,az}}
const glowTex=(()=>{let t;return()=>{if(t)return t;const c=document.createElement("canvas");c.width=c.height=64;const g=c.getContext("2d"),r=g.createRadialGradient(32,32,0,32,32,32);r.addColorStop(0,"rgba(255,255,255,1)");r.addColorStop(.18,"rgba(255,255,255,.85)");r.addColorStop(.45,"rgba(255,255,255,.18)");r.addColorStop(1,"rgba(255,255,255,0)");g.fillStyle=r;g.fillRect(0,0,64,64);t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t}})();
/* earth curvature for anything drawn on/near the ground: drop by d²/2R from the camera */
const CURVE=s=>{s.vertexShader=s.vertexShader.replace("#include <project_vertex>",`{vec4 cw=modelMatrix*vec4(transformed,1.);vec2 dd=cw.xz-cameraPosition.xz;transformed.y-=dot(dd,dd)/12742017.6;}
#include <project_vertex>`)};
export function create(wrap,api){
 const mobile=Math.min(innerWidth,innerHeight)<700||/iPhone|iPad|Android/.test(navigator.userAgent),RM=api.RM;
 const LITE=(()=>{const q=Q.get("rq");if(q==="lite")return true;if(q==="full")return false;return mobile})();
 const cv=document.createElement("canvas");cv.className="f3-cv";cv.setAttribute("role","img");
 let ren;try{ren=new T.WebGLRenderer({canvas:cv,antialias:!LITE,powerPreference:"high-performance",stencil:false});if(!ren.getContext())throw 0}catch(e){return null}
 injectCSS();wrap.appendChild(cv);ren.outputColorSpace=T.SRGBColorSpace;ren.toneMapping=T.ACESFilmicToneMapping;ren.toneMappingExposure=1;if(!LITE){ren.shadowMap.enabled=true;ren.shadowMap.type=T.PCFSoftShadowMap}
 let pr=Math.min(devicePixelRatio||1,LITE?1.5:1.75);const prMax=pr;ren.setPixelRatio(pr);
 cv.addEventListener("webglcontextlost",e=>{e.preventDefault();lostMsg()});
 const scene=new T.Scene(),cam=new T.PerspectiveCamera(55,1,.5,2.2e6);scene.add(cam);
 const fog=new T.FogExp2(0x9fb8d6,2e-5);scene.fog=fog;
 const pick=api.pick,route=pick.route&&!pick.route.bad?pick.route:null,mdl=pickModel(pick.type,(api.raw()||{}).cat);
 /* ---------- local frame: azimuthal-equidistant around an anchor that follows the aircraft (floating origin) ---------- */
 let A0=null;const cloudOff=new T.Vector2();
 function enu(lat,lon,o){const p1=A0[0]*D2R,p2=lat*D2R,dl=(lon-A0[1])*D2R,cs=Math.sin(p1)*Math.sin(p2)+Math.cos(p1)*Math.cos(p2)*Math.cos(dl),c=Math.acos(cl(cs,-1,1)),k=c<1e-9?1:c/Math.sin(c);
  const x=RE*k*Math.cos(p2)*Math.sin(dl),y=RE*k*(Math.cos(p1)*Math.sin(p2)-Math.sin(p1)*Math.cos(p2)*Math.cos(dl));(o||(o=[0,0]))[0]=x;o[1]=-y;return o}
 /* ---------- sky ---------- */
 const skyU={sunDir:{value:new T.Vector3(0,1,0)},moonDir:{value:new T.Vector3(0,-1,0)},sunEl:{value:.5},altK:{value:0},hazeC:{value:new T.Color()},night:{value:0},cover:{value:0}};
 const sky=new T.Mesh(new T.SphereGeometry(1,32,16),new T.ShaderMaterial({uniforms:skyU,side:T.BackSide,depthWrite:false,depthTest:false,fog:false,
  vertexShader:`varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=p.xyww;}`,
  fragmentShader:`uniform vec3 sunDir,moonDir;uniform float sunEl,altK,night,cover;uniform vec3 hazeC;varying vec3 vD;
  void main(){vec3 d=normalize(vD);float h=d.y,hp=clamp(h,0.,1.);float dayK=smoothstep(-.2,.1,sunEl);
   vec3 zen=mix(vec3(.10,.30,.71),vec3(.012,.05,.24),altK),hor=mix(vec3(.74,.83,.95),vec3(.48,.65,.91),altK);
   float t=pow(1.-hp,5.)*.88+pow(1.-hp,22.)*.12;vec3 day=mix(zen,hor,t);float sd=max(dot(d,sunDir),0.),ad=max(dot(d,-sunDir),0.);
   day+=vec3(1.,.88,.72)*(pow(sd,9.)*.26+pow(sd,80.)*.5)*(1.-altK*.4);
   day=mix(day,vec3(.78,.81,.85)*(.5+.5*dayK),cover*.6);
   float tw=smoothstep(-.32,-.02,sunEl)*(1.-smoothstep(.02,.3,sunEl));
   vec3 nightc=mix(vec3(.003,.006,.018),vec3(.022,.032,.066),t)*(1.+altK*.2);
   vec3 c=mix(nightc,day,dayK)+tw*(vec3(1.,.40,.14)*pow(sd,4.)*1.15*exp(-hp*4.)+vec3(.9,.45,.3)*t*.5*(.35+.65*sd)+vec3(.45,.27,.45)*pow(ad,2.)*exp(-hp*7.)*.5);
   c+=vec3(1.,.95,.85)*(smoothstep(.99983,.99993,sd)*45.+pow(sd,24.)*.3*dayK)*smoothstep(-.06,.02,sunEl)*(1.-cover*.9);
   float md=max(dot(d,moonDir),0.);c+=vec3(.86,.89,.96)*(smoothstep(.99978,.99988,md)*2.6+pow(md,140.)*.07)*night*(1.-cover*.85)*step(-.02,moonDir.y);
   if(h<0.){c=mix(c,hazeC,clamp(-h*14.,0.,1.));}
   gl_FragColor=vec4(c,1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
  }`}));sky.renderOrder=-20;sky.frustumCulled=false;scene.add(sky);
 const stars=(()=>{const n=LITE?900:1800,p=new Float32Array(n*3),c=new Float32Array(n*3);for(let i=0;i<n;i++){const u=Math.random()*2-1,a=Math.random()*Math.PI*2,r=Math.sqrt(1-u*u);p.set([r*Math.cos(a),Math.abs(u)*.98+.02,r*Math.sin(a)],i*3);const b=.35+Math.random()**3*1.6;c.set([b,b,b*(.9+Math.random()*.2)],i*3)}
  const g=new T.BufferGeometry();g.setAttribute("position",new T.BufferAttribute(p,3));g.setAttribute("color",new T.BufferAttribute(c,3));const m=new T.PointsMaterial({size:LITE?1.6:1.4,sizeAttenuation:false,vertexColors:true,transparent:true,depthWrite:false,depthTest:false,fog:false,toneMapped:false});
  const s=new T.Points(g,m);s.renderOrder=-19;s.frustumCulled=false;scene.add(s);return s})();
 /* ---------- lights ---------- */
 const hemi=new T.HemisphereLight(0xcfe0ff,0x4a4a40,1),sun=new T.DirectionalLight(0xffffff,2.4);scene.add(hemi,sun,sun.target);
 if(!LITE){sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.bias=-.00012;sun.shadow.normalBias=.05;const sc=sun.shadow.camera;sc.near=900;sc.far=2100;sc.updateProjectionMatrix()}
 /* apron flood light on the stand at night */
 const apSpot=new T.SpotLight(0xffe2b8,0,320,.62,.75,0);scene.add(apSpot,apSpot.target);
 /* soft contact shadow under the aircraft on the lite tier (real shadow maps on full) */
 const blob=(()=>{const c=document.createElement("canvas");c.width=c.height=128;const g=c.getContext("2d"),r=g.createRadialGradient(64,64,4,64,64,64);r.addColorStop(0,"rgba(0,0,0,.75)");r.addColorStop(.55,"rgba(0,0,0,.4)");r.addColorStop(1,"rgba(0,0,0,0)");g.fillStyle=r;g.fillRect(0,0,128,128);const t=new T.CanvasTexture(c);
  const m=new T.MeshBasicMaterial({map:t,transparent:true,depthWrite:false,opacity:0,fog:false});m.onBeforeCompile=CURVE;m.customProgramCacheKey=()=>"blob";const me=new T.Mesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),m);me.renderOrder=-7;me.visible=false;scene.add(me);return me})();
 const pmrem=new T.PMREMGenerator(ren);let envRT=null,envAt=-1e9;const envScene=new T.Scene();const envSky=new T.Mesh(sky.geometry,sky.material);envSky.scale.setScalar(100);envScene.add(envSky);
 function bakeEnv(){const old=envRT;envRT=pmrem.fromScene(envScene,0,.1,1000);scene.environment=envRT.texture;old&&old.dispose()}
 /* ---------- ground: three rings of satellite tiles (coarse -> fine), drawn back-to-front without depth ---------- */
 const LV=LITE?[{R:420e3,max:8,n:5},{R:50e3,max:11,n:4},{R:7e3,max:13,n:4}]:[{R:600e3,max:8,n:6},{R:70e3,max:11,n:5},{R:10e3,max:14,n:5}];
 const tiles=new Map(),tl=new T.TextureLoader();tl.setCrossOrigin("anonymous");let groundY=0,nightK=0,loadQ=0;
 const base=new T.Mesh(new T.CircleGeometry(2.4e6,48).rotateX(-Math.PI/2),new T.MeshLambertMaterial({color:0x0d2340}));base.material.onBeforeCompile=CURVE;base.renderOrder=-15;base.material.depthWrite=false;base.material.depthTest=false;scene.add(base);
 const mercY=lat=>{const s=Math.sin(cl(lat,-85.05,85.05)*D2R);return .5-Math.log((1+s)/(1-s))/(4*Math.PI)},latOf=y=>Math.atan(Math.sinh(Math.PI*(1-2*y)))/D2R;
 function tileGeo(z,x,y,g){const N=8,n=2**z,pos=g?g.attributes.position.array:new Float32Array((N+1)*(N+1)*3),uv=new Float32Array((N+1)*(N+1)*2),o=[0,0];
  for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){const fx=(x+i/N)/n,fy=(y+j/N)/n,k=j*(N+1)+i;enu(latOf(fy),fx*360-180,o);pos[k*3]=o[0];pos[k*3+1]=0;pos[k*3+2]=o[1];uv[k*2]=i/N;uv[k*2+1]=1-j/N}
  if(g){g.attributes.position.needsUpdate=true;g.computeBoundingSphere();return g}
  const G=new T.BufferGeometry(),idx=[];for(let j=0;j<N;j++)for(let i=0;i<N;i++){const a=j*(N+1)+i,b=a+1,c=a+N+1,d=c+1;idx.push(a,c,b,b,c,d)}G.setIndex(idx);G.setAttribute("position",new T.BufferAttribute(pos,3));G.setAttribute("uv",new T.BufferAttribute(uv,2));const nr=new Float32Array(pos.length);for(let i=1;i<nr.length;i+=3)nr[i]=1;G.setAttribute("normal",new T.BufferAttribute(nr,3));G.computeBoundingSphere();return G}
 /* tiles: a little more contrast/saturation than the raw mosaic, and sun glint on water */
 const glintU={value:0};
 const TILE_SH=s=>{CURVE(s);s.uniforms.sunW=skyU.sunDir;s.uniforms.glint=glintU;
  s.vertexShader="varying vec3 vTW;\n"+s.vertexShader.replace("#include <worldpos_vertex>","#include <worldpos_vertex>\nvTW=(modelMatrix*vec4(transformed,1.)).xyz;");
  s.fragmentShader="varying vec3 vTW;uniform vec3 sunW;uniform float glint;\n"+s.fragmentShader.replace("#include <map_fragment>","#include <map_fragment>\n{vec3 c=diffuseColor.rgb;float l=dot(c,vec3(.299,.587,.114));diffuseColor.rgb=pow(max(mix(vec3(l),c,1.18),0.),vec3(1.06));}")
   .replace("#include <opaque_fragment>","{float wm=smoothstep(.012,.06,diffuseColor.b-diffuseColor.r)*(1.-smoothstep(.14,.3,dot(diffuseColor.rgb,vec3(.333))));vec3 V=normalize(cameraPosition-vTW),Hh=normalize(V+sunW);float n=sin(vTW.x*.05+vTW.z*.031)*sin(vTW.z*.043-vTW.x*.017);float sp=pow(max(Hh.y+n*.004,0.),800.)*5.+pow(max(Hh.y,0.),50.)*.22;outgoingLight+=vec3(1.,.93,.8)*sp*wm*glint;}\n#include <opaque_fragment>")};
 const nImg=new Map(),il=new T.ImageLoader();il.setCrossOrigin("anonymous");
 /* one request per Black Marble image (many fine tiles share a z8 parent); a failed image is retried once after 20 s, otherwise that tile just has no city lights */
 function nightImg(u,cb,tries=1){let e=nImg.get(u);if(!e){e={img:null,cbs:[],fail:0};nImg.set(u,e);const go=()=>il.load(u,im=>{e.img=im;e.cbs.splice(0).forEach(f=>f(im))},undefined,()=>{if(tries-->0&&!dead)setTimeout(go,2e4);else e.fail=1});go()}if(e.img)cb(e.img);else if(!e.fail)e.cbs.push(cb)}
 function nightTex(z,x,y){const dz=Math.max(0,z-8),pz=z-dz,px=x>>dz,py=y>>dz,t=new T.Texture();nightImg(TILE_NIGHT(pz,px,py),im=>{t.image=im;t.needsUpdate=true});t.colorSpace=T.SRGBColorSpace;if(dz){const r=1/2**dz;t.repeat.set(r,r);t.offset.set((x-(px<<dz))*r,1-(y-(py<<dz)+1)*r)}return t}
  function updTiles(lat,lon,agl){const want=new Set();LV.forEach((L,li)=>{if(li===2&&agl>6000)return;if(li===1&&agl>30000)return;const cs=Math.cos(lat*D2R);let z=Math.round(Math.log2(40075016*cs*1.2/(L.R)));z=cl(z,2,L.max);const n=2**z;
   const dLat=L.R/111320,dLon=Math.min(179,dLat/Math.max(.05,cs)),x0=Math.floor((lon-dLon+180)/360*n),x1=Math.floor((lon+dLon+180)/360*n),y0=Math.floor(mercY(Math.min(85,lat+dLat))*n),y1=Math.floor(mercY(Math.max(-85,lat-dLat))*n);
   for(let x=x0;x<=x1;x++)for(let y=Math.max(0,y0);y<=Math.min(n-1,y1);y++){const xx=((x%n)+n)%n,k=li+":"+z+"/"+xx+"/"+y;want.add(k);if(!tiles.has(k))addTile(k,li,z,xx,y)}});
  for(const[k,t]of tiles)if(!want.has(k))dropTile(k,t)}
 function addTile(k,li,z,x,y){const m=new T.MeshLambertMaterial({color:0xffffff,depthWrite:false,depthTest:false,emissive:0xffd9a0,emissiveIntensity:0});m.onBeforeCompile=TILE_SH;m.customProgramCacheKey=()=>"tile";
  const me=new T.Mesh(tileGeo(z,x,y),m);me.renderOrder=-12+li;me.receiveShadow=!LITE;me.visible=false;me.position.y=groundY;scene.add(me);const t={me,li,z,x,y,n:0};tiles.set(k,t);loadQ++;
  m.map=tl.load(TILE_DAY(z,x,y),()=>{loadQ--;if(tiles.get(k)===t){me.visible=true}},undefined,()=>{loadQ--});m.map.colorSpace=T.SRGBColorSpace;m.map.anisotropy=LITE?1:4;
  if(nightK>.02)setNight(t)}
 function setNight(t){if(t.n)return;t.n=1;t.me.material.emissiveMap=nightTex(t.z,t.x,t.y);t.me.material.needsUpdate=true}
 function dropTile(k,t){scene.remove(t.me);t.me.geometry.dispose();const m=t.me.material;m.map&&m.map.dispose();m.emissiveMap&&m.emissiveMap.dispose();m.dispose();tiles.delete(k)}
 /* ---------- clouds: low / mid / high layers from Open-Meteo cover, procedural noise in world space ---------- */
 const CR=LITE?45e3:80e3;
 const cloudMat=(scale,stretch,lit)=>new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,fog:false,uniforms:{cover:{value:0},dens:{value:.9},off:{value:cloudOff},scale:{value:scale},sunDir:skyU.sunDir,sunC:{value:new T.Color(1,1,1)},ambC:{value:new T.Color(.6,.65,.72)},hazeC:skyU.hazeC,fogD:{value:2e-5},R:{value:CR},time:{value:0},flash:{value:0},under:{value:0}},
  vertexShader:`varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vec2 dd=w.xz-cameraPosition.xz;w.y-=dot(dd,dd)/12742017.6;vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
  fragmentShader:`uniform float cover,dens,scale,R,time,fogD,flash,under;uniform vec2 off;uniform vec3 sunDir,sunC,ambC,hazeC;varying vec3 vW;
  float h2(vec2 p){p=fract(p*vec2(.1031,.103));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
  float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
  float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n2(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return s;}
  void main(){vec2 p=(vW.xz+off)/scale${stretch?"*vec2(1.,3.)":""}+vec2(time*.004,time*.0015);float n=fbm(p);float n2v=fbm(p*3.1+4.);n=n*.75+n2v*.25;
   float c=smoothstep(1.-cover*1.05-.08,1.-cover*1.05+.2,n+.12*cover);float d=length(vW.xz-cameraPosition.xz);c*=1.-smoothstep(R*.55,R,d);if(c<.003)discard;
   float sh=clamp((n-.45)*2.,0.,1.);vec3 col=mix(ambC*.85,sunC*${lit?"1.05":".9"}+ambC*.35,sh*(1.-under*.55))+flash*vec3(.8,.85,1.);vec3 vd=normalize(vW-cameraPosition);col+=sunC*pow(max(dot(vd,sunDir),0.),7.)*(1.-c)*.75;
   float f=1.-exp(-pow(d*fogD,2.));col=mix(col,hazeC,f*.85);gl_FragColor=vec4(col,c*dens);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
  }`});
 const layers=[{h:1300,th:500,sc:2600,cover:0,k:"low"},{h:4800,th:400,sc:5200,cover:0,k:"mid"},{h:9800,th:250,sc:14000,cover:0,k:"high",str:1}].map(L=>{L.m=LITE?[cloudMat(L.sc,L.str,1),cloudMat(L.sc,L.str,0)]:[cloudMat(L.sc,L.str,1),cloudMat(L.sc,L.str,0),cloudMat(L.sc*.85,L.str,1)];L.me=L.m.map((m,i)=>{const me=new T.Mesh(new T.CircleGeometry(CR,LITE?24:40).rotateX(-Math.PI/2),m);me.renderOrder=2+i;me.frustumCulled=false;me.visible=false;scene.add(me);return me});return L});
 /* rain / snow around the camera */
 const rainN=LITE?1200:2600,rainG=new T.BufferGeometry(),rp=new Float32Array(rainN*3);for(let i=0;i<rainN;i++)rp.set([(Math.random()-.5)*160,(Math.random()-.5)*120,(Math.random()-.5)*160],i*3);rainG.setAttribute("position",new T.BufferAttribute(rp,3));
 const rain=new T.Points(rainG,new T.PointsMaterial({color:0xcad8ea,size:.35,transparent:true,opacity:.55,depthWrite:false}));rain.visible=false;rain.frustumCulled=false;scene.add(rain);
 /* ---------- aircraft ---------- */
 const plane=new T.Group();scene.add(plane);const body=new T.Group();plane.add(body);
 let G={len:LEN[pick.type]||60,span:50,noseZ:-30,tailZ:30,tipX:25,tipY:0,tipZ:5,finY:15,belly:-3,top:3,ok:false};
 const gear=new T.Group();plane.add(gear);let gearK=1,gearH=3,wheelR=.6;
 const lightsG=new T.Group();plane.add(lightsG);const L={};
 const spr=(c,s)=>{const m=new T.SpriteMaterial({map:glowTex(),color:c,transparent:true,depthWrite:false,blending:T.AdditiveBlending,sizeAttenuation:true,toneMapped:false,fog:false});const p=new T.Sprite(m);p.scale.setScalar(s*G.len*.9);p.renderOrder=10;lightsG.add(p);return p};
 const trails=new T.Group();plane.add(trails);
 const loadPill=document.createElement("div");loadPill.className="f3-pill";loadPill.textContent="Loading 3D aircraft…";wrap.appendChild(loadPill);
 let dead=false;
 import("./vendor/three-addons-r170.min.js").then(AD=>{if(dead)return;ADD=AD;setupPost();
  new AD.GLTFLoader().load(`assets/flights/${mdl.f}.glb`,g=>{if(dead)return;const o=g.scene;o.traverse(m=>{if(m.isMesh){m.material.envMapIntensity=.9;if(m.material.transparent){m.material.depthWrite=false}m.frustumCulled=false;m.castShadow=m.receiveShadow=!LITE}});
   const sc=pick.type&&LEN[pick.type]&&!mdl.exact?1:1;body.add(o);measure(o);if(!mdl.exact&&LEN[pick.type]){const s=LEN[pick.type]/G.len;o.scale.setScalar(s);measure(o)}upgradeMats(o);buildGear();buildLights();loadPill.remove();G.ok=true},undefined,e=>{loadPill.textContent="Couldn't load the 3D aircraft";console.warn(e)})}).catch(e=>{loadPill.textContent="Couldn't load 3D add-ons"});
 /* materials: metallic paint, bare-metal engine parts, glossy glass; fin tinted in the operator's colour; window strip on plain fuselages, lit at night */
 const tailC=(()=>{const k=(route&&route.airline&&route.airline.icao)||(pick.cs||"").slice(0,3);return LIV[k]!=null?new T.Color(LIV[k]):null})(),matU={cabin:{value:0},logo:{value:0}};
 function upgradeMats(o){o.updateMatrixWorld(true);const inv=new T.Matrix4().copy(body.matrixWorld).invert(),Rf=Math.max(1.6,(G.top-G.belly)/2),yc=(G.top+G.belly)/2;G.R=Rf;G.yc=yc;
  o.traverse(m=>{if(!m.isMesh)return;const src=m.material;if(!src||!src.isMeshStandardMaterial)return;const mt=src.clone();m.material=mt;const nm=(mt.name||"").toLowerCase(),lum=mt.color.r*.3+mt.color.g*.59+mt.color.b*.11;
   if(/chrome|casing|metal|engine|fan|inlet|bypass|spinner|cone/.test(nm)){mt.metalness=.8;mt.roughness=Math.min(mt.roughness,.34)}
   else if(mt.transparent||/glass|window|transparent/.test(nm)){mt.metalness=.55;mt.roughness=.06;mt.envMapIntensity=1.6}
   else if(lum>.5||mt.map){mt.metalness=.3;mt.roughness=cl(mt.roughness*.85,.2,.38);mt.envMapIntensity=1.05}
   if(mt.transparent)return;
   const uB={value:new T.Matrix4().multiplyMatrices(inv,m.matrixWorld)},uWin={value:mt.map?0:1},uTail={value:tailC||new T.Color(1,1,1)},uTailOn={value:tailC?1:0},uF={value:new T.Vector4(yc,Rf,G.noseZ,G.tailZ)},uF2={value:new T.Vector4(G.top,G.len,0,0)};
   mt.onBeforeCompile=sh=>{Object.assign(sh.uniforms,{uB,uWin,uTail,uTailOn,uF,uF2,uCab:matU.cabin,uLogo:matU.logo});
    sh.vertexShader="uniform mat4 uB;varying vec3 vBP;\n"+sh.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\nvBP=(uB*vec4(transformed,1.)).xyz;");
    sh.fragmentShader="uniform vec3 uTail;uniform float uTailOn,uWin,uCab,uLogo;uniform vec4 uF,uF2;varying vec3 vBP;\n"+sh.fragmentShader.replace("#include <map_fragment>",`#include <map_fragment>
     float fin=step(uF2.x+uF.y*.22,vBP.y)*step(abs(vBP.x),uF.y*.8)*step(uF.w-uF2.y*.3,vBP.z)*uTailOn;
     diffuseColor.rgb=mix(diffuseColor.rgb,uTail*mix(.78,1.1,smoothstep(uF2.x,uF2.x+uF2.y*.2,vBP.y)),fin);
     float yb=vBP.y-uF.x,pz=fract(vBP.z/.53);
     float win=uWin*step(uF.y*.1,yb)*step(yb,uF.y*.27)*smoothstep(uF.y*.6,uF.y*.85,abs(vBP.x))*step(uF.z+uF2.y*.12,vBP.z)*step(vBP.z,uF.w-uF2.y*.24)*step(.1,pz)*step(pz,.5);
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.035,.045,.06),win);`).replace("#include <emissivemap_fragment>","#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(1.,.78,.5)*win*uCab*.9+diffuseColor.rgb*fin*uLogo*.45;")};
   mt.customProgramCacheKey=()=>"ac"+(mt.map?1:0);mt.needsUpdate=true})}
 let ADD=null,comp=null,bloom=null,bChk=0,bBad=0;
 /* bloom: on by default on the full tier (?fpost=0 turns it off, ?fpost=1 forces it on lite). A sanitising pass first drops NaN/Inf pixels
    (a few model normals are degenerate), which the blur otherwise spreads into a black frame. A pixel check switches it off if the output is still black. */
 function setupPost(){const fp=Q.get("fpost");if(fp==="0"||(LITE&&fp!=="1")||!ADD)return;try{comp=new ADD.EffectComposer(ren);comp.addPass(new ADD.RenderPass(scene,cam));
  comp.addPass(new ADD.ShaderPass({uniforms:{tDiffuse:{value:null}},vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`uniform sampler2D tDiffuse;varying vec2 vUv;void main(){vec4 c=texture2D(tDiffuse,vUv);if(any(isnan(c))||any(isinf(c)))c=vec4(0.,0.,0.,1.);gl_FragColor=vec4(clamp(c.rgb,0.,48.),1.);}`}));
  bloom=new ADD.UnrealBloomPass(new T.Vector2(256,256),.3,.45,.9);comp.addPass(bloom);comp.addPass(new ADD.OutputPass());size()}catch(e){console.warn("bloom off:",e&&e.message);comp=null;bloom=null}}
 function checkBloom(){try{const gl=ren.getContext(),b=new Uint8Array(4),w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;let s=0;for(const[x,y]of[[.5,.92],[.2,.8],[.8,.8],[.5,.5],[.3,.3]]){gl.readPixels(w*x|0,h*y|0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,b);s+=b[0]+b[1]+b[2]}
  if(s<8&&nightK<.5){if(++bBad>=2){comp=null;bloom=null;console.info("Flights: bloom output was black, switched it off")}}else bBad=0}catch(e){}}
 function measure(o){o.updateMatrixWorld(true);const v=new T.Vector3(),inv=new T.Matrix4().copy(o.parent.matrixWorld).invert(),mm=new T.Matrix4();let nz=1e9,tz=-1e9,tx=0,ty=0,tzz=0,fy=-1e9,bel=1e9,top=-1e9,mx=-1e9,minx=1e9;
  o.traverse(m=>{if(!m.isMesh)return;mm.multiplyMatrices(inv,m.matrixWorld);const p=m.geometry.attributes.position;for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i).applyMatrix4(mm);if(v.z<nz)nz=v.z;if(v.z>tz)tz=v.z;if(v.x>tx){tx=v.x;ty=v.y;tzz=v.z}if(v.y>fy)fy=v.y;if(Math.abs(v.x)<1.2&&Math.abs(v.z)<10){if(v.y<bel)bel=v.y;if(v.y>top)top=v.y}}});
  G.noseZ=nz;G.tailZ=tz;G.len=tz-nz;G.tipX=tx;G.tipY=ty;G.tipZ=tzz;G.finY=fy;G.belly=bel<1e8?bel:-G.len*.05;G.top=top>-1e8?top:G.len*.05;G.span=tx*2}
 function buildGear(){gear.clear();const f=G.len/70;gearH=Math.max(1.5,G.len*.045);wheelR=Math.max(.36,G.len*.0095);const mt=new T.MeshStandardMaterial({color:0x9aa3ad,roughness:.45,metalness:.6}),mw=new T.MeshStandardMaterial({color:0x141414,roughness:.85});
  const leg=(x,z,nw,rows)=>{const g=new T.Group();g.position.set(x,G.belly+.2,z);const s=new T.Mesh(new T.CylinderGeometry(.14*f+.08,.14*f+.08,gearH,8),mt);s.position.y=-gearH/2;g.add(s);
   const wg=new T.CylinderGeometry(wheelR,wheelR,wheelR*.75,14).rotateZ(Math.PI/2);for(let r=0;r<rows;r++)for(let w=0;w<nw;w++){const wm=new T.Mesh(wg,mw);wm.position.set((w-(nw-1)/2)*wheelR*1.05,-gearH,(r-(rows-1)/2)*wheelR*2.3);g.add(wm)}gear.add(g);return g};
  const big=G.len>50,q=QUAD.test(pick.type||"");leg(0,G.noseZ+G.len*.11,2,1);const mz=(G.noseZ+G.tailZ)/2+G.len*.06,mx=Math.max(2.5,G.span*.085);leg(-mx,mz,2,big?(q?2:3):1);leg(mx,mz,2,big?(q?2:3):1);
  if(q){leg(-mx*.45,mz+G.len*.04,2,2);leg(mx*.45,mz+G.len*.04,2,2)}}
 function buildLights(){lightsG.clear();L.red=spr(new T.Color(3,.15,.1),.03);L.red.position.set(-G.tipX-.35,G.tipY+.15,G.tipZ);L.grn=spr(new T.Color(.1,3,.4),.03);L.grn.position.set(G.tipX+.35,G.tipY+.15,G.tipZ);L.tail=spr(new T.Color(2.4,2.4,2.4),.03);L.tail.position.set(0,G.top*.6,G.tailZ-.3);
  L.sl=spr(new T.Color(5,5,5.5),.07);L.sl.position.copy(L.red.position);L.sr=spr(new T.Color(5,5,5.5),.07);L.sr.position.copy(L.grn.position);L.st=spr(new T.Color(5,5,5.5),.06);L.st.position.copy(L.tail.position);
  L.bt=spr(new T.Color(4,.25,.1),.045);L.bt.position.set(0,G.top+.3,(G.noseZ+G.tailZ)/2);L.bb=spr(new T.Color(4,.25,.1),.045);L.bb.position.set(0,G.belly-.2,(G.noseZ+G.tailZ)/2+3);
  L.ll=spr(new T.Color(6,6,5.5),.09);L.ll.position.set(-G.span*.12,G.belly+.8,(G.noseZ+G.tailZ)/2-G.len*.06);L.lr=spr(new T.Color(6,6,5.5),.09);L.lr.position.set(G.span*.12,G.belly+.8,L.ll.position.z);L.tx=spr(new T.Color(5,5,4.5),.06);L.tx.position.set(0,G.belly-gearH*.5,G.noseZ+G.len*.1);
  /* landing-light beams (visible in haze at night) */
  const bm=new T.MeshBasicMaterial({color:0xfff6e0,transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,fog:false});const bg=new T.ConeGeometry(18,260,20,1,true).translate(0,-130,0).rotateX(-Math.PI/2+.06);L.beam=new T.Mesh(bg,bm);L.beam.position.set(0,G.belly+.6,G.noseZ+G.len*.25);lightsG.add(L.beam);
  /* contrails */
  trails.clear();const n=QUAD.test(pick.type||"")?4:2,xs=n===4?[-.33,-.18,.18,.33]:[-.18,.18],c=document.createElement("canvas");c.width=8;c.height=128;const g=c.getContext("2d"),gr=g.createLinearGradient(0,0,0,128);gr.addColorStop(0,"rgba(255,255,255,0)");gr.addColorStop(.05,"rgba(255,255,255,.75)");gr.addColorStop(.4,"rgba(255,255,255,.4)");gr.addColorStop(1,"rgba(255,255,255,0)");g.fillStyle=gr;g.fillRect(0,0,8,128);
  const tt=new T.CanvasTexture(c),tm=new T.MeshBasicMaterial({map:tt,transparent:true,opacity:0,depthWrite:false,side:T.DoubleSide,fog:true});const tg=new T.PlaneGeometry(2.6,G.len*9,1,1).rotateX(-Math.PI/2).translate(0,0,G.len*4.5);
  for(const x of xs){for(const r of[0,Math.PI/2]){const me=new T.Mesh(tg,tm);me.rotation.z=r;const h=new T.Group();h.add(me);h.position.set(x*G.span,G.belly+G.len*.03,G.tipZ*.25+G.len*.12);trails.add(h)}}L.trail=tm}
 /* ---------- route line, flown track, airports ---------- */
 const routeMat=new T.LineBasicMaterial({color:0xff4fd8,transparent:true,opacity:.9,depthTest:false,fog:false}),trackMat=new T.LineBasicMaterial({color:0x3ee0ff,transparent:true,opacity:.95,fog:false});routeMat.onBeforeCompile=CURVE;trackMat.onBeforeCompile=CURVE;
 let routeLine=null,trackLine=null,trackN=-1,aps=[];const routePts=route?api.geo.gc([route.o.lat,route.o.lon],[route.d.lat,route.d.lon],Math.max(60,Math.round(api.geo.dist(route.o.lat,route.o.lon,route.d.lat,route.d.lon)/15e3))):[];
 function apMarker(ap,lbl){const c=document.createElement("canvas");c.width=256;c.height=96;const g=c.getContext("2d");g.font="700 54px 'JetBrains Mono',monospace";g.textAlign="center";g.fillStyle="rgba(4,10,20,.7)";g.beginPath();g.roundRect?g.roundRect(28,8,200,70,16):g.rect(28,8,200,70);g.fill();g.fillStyle="#ff9df0";g.fillText(lbl,128,62);
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;const s=new T.Sprite(new T.SpriteMaterial({map:t,sizeAttenuation:false,depthTest:false,transparent:true,fog:false,toneMapped:false}));s.scale.set(.12,.045,1);s.center.set(.5,0);s.renderOrder=12;const d=spr(new T.Color(3,.6,2.6),.03);lightsG.remove(d);d.material.sizeAttenuation=false;d.scale.setScalar(.03);
  const gp=new T.Group();gp.add(s,d);scene.add(gp);return{gp,ap}}
 if(route){aps=[apMarker(route.o,route.o.iata||route.o.icao),apMarker(route.d,route.d.iata||route.d.icao)]}
 function rebuildGeo(){if(routeLine){scene.remove(routeLine);routeLine.geometry.dispose();routeLine=null}if(routePts.length){const a=[],o=[0,0];for(const p of routePts){if(api.geo.dist(A0[0],A0[1],p[0],p[1])>7e5)continue;enu(p[0],p[1],o);a.push(o[0],groundY+30,o[1])}
   if(a.length>5){const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(a,3));routeLine=new T.Line(g,routeMat);routeLine.renderOrder=-5;routeLine.frustumCulled=false;scene.add(routeLine)}}
  trackN=-1;for(const t of tiles.values())tileGeo(t.z,t.x,t.y,t.me.geometry);const o=[0,0];for(const m of aps){enu(m.ap.lat,m.ap.lon,o);m.gp.position.set(o[0],(m.ap.elev||0)+20,o[1])}if(APT){enu(APT.lat,APT.lon,o);APT.root.position.x=o[0];APT.root.position.z=o[1]}}
 function updTrack(){const tr=api.track();if(trackLine){scene.remove(trackLine);trackLine.geometry.dispose();trackLine=null}if(!tr.length||!S.init)return;const a=[],o=[0,0],fw=[Math.sin(S.h*D2R),-Math.cos(S.h*D2R)];let nn=tr.length;
  /* the feed position runs slightly ahead of the smoothed aircraft: drop track points ahead of its tail, then end the line at the tail */
  while(nn>0){enu(tr[nn-1][0],tr[nn-1][1],o);if((o[0]-S.x)*fw[0]+(o[1]-S.z)*fw[1]>-G.len*.5)nn--;else break}
  for(let i=0;i<nn;i++){const p=tr[i];enu(p[0],p[1],o);a.push(o[0],Math.max(groundY+5,p[2]*FT+gOff()),o[1])}a.push(S.x-fw[0]*G.len*.5,S.y,S.z-fw[1]*G.len*.5);if(a.length<6)return;
  const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(a,3));trackLine=new T.Line(g,trackMat);trackLine.frustumCulled=false;scene.add(trackLine)}
 /* ---------- weather (Open-Meteo at the aircraft) ---------- */
 const WX={ok:false,code:0,low:0,mid:0,high:0,cover:0,precip:0,temp:15,wind:0,gust:0,vis:24e3,elev:0,pmsl:1013.25,off:null,at:0,lat:null,lon:null},DWX={off:null,temp:null,code:null};
 async function getWx(lat,lon){WX.at=performance.now();WX.lat=lat;WX.lon=lon;try{const u=`https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}&current=temperature_2m,weather_code,cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,precipitation,wind_speed_10m,wind_gusts_10m,visibility,pressure_msl&timezone=auto`;
  const r=await fetch(u,{cache:"no-store",credentials:"omit"});if(!r.ok)throw 0;const j=await r.json(),c=j.current||{};Object.assign(WX,{ok:true,code:c.weather_code|0,low:(c.cloud_cover_low||0)/100,mid:(c.cloud_cover_mid||0)/100,high:(c.cloud_cover_high||0)/100,cover:(c.cloud_cover||0)/100,precip:c.precipitation||0,temp:c.temperature_2m??15,wind:c.wind_speed_10m||0,gust:c.wind_gusts_10m||0,vis:c.visibility??24e3,elev:j.elevation||0,pmsl:c.pressure_msl||1013.25,off:j.utc_offset_seconds??null,tz:j.timezone_abbreviation||""})}catch(e){}}
 if(route)fetch(`https://api.open-meteo.com/v1/forecast?latitude=${route.d.lat.toFixed(3)}&longitude=${route.d.lon.toFixed(3)}&current=temperature_2m,weather_code&timezone=auto`,{cache:"no-store",credentials:"omit"}).then(r=>r.ok?r.json():null).then(j=>{if(j){DWX.off=j.utc_offset_seconds;DWX.tz=j.timezone_abbreviation;DWX.temp=j.current&&j.current.temperature_2m;DWX.code=j.current&&j.current.weather_code}}).catch(()=>{});
 /* ---------- UI: back, title, PFD, info, camera menu, letterbox ---------- */
 const ui=document.createElement("div");ui.className="f3-ui";wrap.appendChild(ui);
 const exact=mdl.exact?"":(mdl.generic?`model: generic ${mdl.f.toUpperCase()}`:`model: closest type ${mdl.f.toUpperCase().replace(/^A(\d)/,"A$1").replace("B","B")}`);
 ui.innerHTML=` <div class="f3-ttl"><div class="f3-cs"></div><div class="f3-sub"></div><div class="f3-chip"></div></div>
 <div class="f3-age"></div>
 <div class="f3-info"></div>
 <svg class="f3-pfd" viewBox="0 0 320 236" aria-label="Primary flight display" role="img">
  <defs><clipPath id="f3clA"><rect x="78" y="22" width="164" height="156" rx="10"/></clipPath><clipPath id="f3clS"><rect x="14" y="22" width="56" height="156"/></clipPath><clipPath id="f3clL"><rect x="250" y="22" width="56" height="156"/></clipPath><clipPath id="f3clH"><rect x="78" y="196" width="164" height="34"/></clipPath>
  <linearGradient id="f3sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d4fb8"/><stop offset="1" stop-color="#3c8be8"/></linearGradient><linearGradient id="f3gnd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8a5a2e"/><stop offset="1" stop-color="#4d3017"/></linearGradient></defs>
  <rect x="0" y="0" width="320" height="236" rx="14" fill="rgba(2,6,12,.72)"/>
  <g clip-path="url(#f3clA)"><g class="f3-att"><rect x="-400" y="-800" width="800" height="800" fill="url(#f3sky)"/><rect x="-400" y="0" width="800" height="800" fill="url(#f3gnd)"/><line x1="-400" y1="0" x2="400" y2="0" stroke="#fff" stroke-width="1.5"/><g class="f3-lad"></g></g>
   <g transform="translate(160,100)"><path d="M-58 0h30l6 8M58 0h-30l-6 8" stroke="#ffd23a" stroke-width="4" fill="none" stroke-linejoin="round"/><rect x="-3" y="-3" width="6" height="6" fill="#ffd23a" stroke="#000" stroke-width="1"/><g class="f3-fpv"><circle r="5" fill="none" stroke="#38e07b" stroke-width="2"/><path d="M-12 0h7M5 0h7M0-5v-6" stroke="#38e07b" stroke-width="2"/></g></g>
   <g transform="translate(160,100)"><path d="M0-72l-5-9h10z" fill="#fff" class="f3-rptr"/><g stroke="#fff" stroke-width="1.5" fill="none"><path d="M-63-36A72 72 0 0 1 63-36"/>${[-60,-45,-30,-20,-10,0,10,20,30,45,60].map(a=>`<line x1="0" y1="-72" x2="0" y2="${Math.abs(a)%30?-77:-81}" transform="rotate(${a})"/>`).join("")}</g></g>
  </g>
  <rect x="14" y="22" width="56" height="156" fill="rgba(60,70,90,.55)"/><g clip-path="url(#f3clS)"><g class="f3-spd"></g></g><path d="M70 100l-8-6v12z" fill="#ffd23a"/><rect x="16" y="88" width="46" height="24" fill="#000" stroke="#fff" stroke-width="1.2"/><text class="f3-spdv" x="58" y="106" text-anchor="end" fill="#fff" font-size="17">0</text><rect x="16" y="113" width="46" height="13" fill="#000"/><text class="f3-spdk" x="39" y="123.5" text-anchor="middle" fill="#3ee0ff" font-size="10">IAS</text>
  <rect x="250" y="22" width="56" height="156" fill="rgba(60,70,90,.55)"/><g clip-path="url(#f3clL)"><g class="f3-alt"></g></g><path d="M250 100l8-6v12z" fill="#ffd23a"/><rect x="256" y="88" width="56" height="24" fill="#000" stroke="#fff" stroke-width="1.2"/><text class="f3-altv" x="308" y="106" text-anchor="end" fill="#fff" font-size="16">0</text>
  <text class="f3-sel" x="278" y="16" text-anchor="middle" fill="#3ee0ff" font-size="12"></text>
  <g transform="translate(313,100)"><rect x="-5" y="-62" width="10" height="124" fill="rgba(60,70,90,.4)"/><path d="M-5 0h10" stroke="#fff"/><line class="f3-vsn" x1="0" y1="0" x2="0" y2="0" stroke="#38e07b" stroke-width="4"/></g><text class="f3-vsv" x="306" y="194" text-anchor="end" fill="#38e07b" font-size="11"></text>
  <rect x="78" y="196" width="164" height="34" fill="rgba(60,70,90,.55)"/><g clip-path="url(#f3clH)"><g class="f3-hdg"></g></g><path d="M160 196l-6-6h12z" fill="#ffd23a"/><rect x="142" y="178" width="36" height="17" fill="#000" stroke="#fff" stroke-width="1"/><text class="f3-hdgv" x="160" y="191" text-anchor="middle" fill="#fff" font-size="12">000</text>
  <text class="f3-gs" x="14" y="16" fill="#cfe3f5" font-size="11"></text><text class="f3-mach" x="14" y="194" fill="#fff" font-size="12"></text><text class="f3-fma" x="160" y="16" text-anchor="middle" fill="#38e07b" font-size="11"></text>
  <text class="f3-cfg" x="14" y="212" fill="#3ee0ff" font-size="10.5"></text><text class="f3-cfg2" x="14" y="226" fill="#3ee0ff" font-size="10.5"></text><text class="f3-oat" x="306" y="212" text-anchor="end" fill="#cfe3f5" font-size="10.5"></text><text class="f3-wnd" x="306" y="226" text-anchor="end" fill="#cfe3f5" font-size="10.5"></text>
 </svg>
 <div class="f3-strip"><svg class="f3-mini" viewBox="-30 -30 60 60" aria-hidden="true"><defs><clipPath id="f3clM"><circle r="27"/></clipPath></defs><g clip-path="url(#f3clM)"><g class="f3-matt"><rect x="-90" y="-180" width="180" height="180" fill="#2c7be0"/><rect x="-90" y="0" width="180" height="180" fill="#7a4e26"/><path d="M-90 0H90" stroke="#fff" stroke-width="1.2"/><path d="M-7-8H7M-12-16H12M-7 8H7M-12 16H12" stroke="rgba(255,255,255,.8)" stroke-width="1"/></g></g><circle r="27" fill="none" stroke="rgba(255,255,255,.45)" stroke-width="1.5"/><path d="M-17 0h9l3 4M17 0h-9l-3 4" stroke="#ffd23a" stroke-width="2.6" fill="none" stroke-linejoin="round"/><circle r="1.6" fill="#ffd23a"/></svg>
  <div class="f3-chips"><div><span class="f3-cSk">IAS</span><b class="f3-cS">0</b></div><div><span>ALT FT</span><b class="f3-cA">0</b></div><div><span>V/S</span><b class="f3-cV">0</b></div><div><span>HDG</span><b class="f3-cH">000</b></div></div>
  <button class="f3-hudb" type="button" aria-pressed="false" aria-label="Show full flight display">HUD</button></div>
 <div class="f3-map" role="button" tabindex="0" aria-expanded="false" aria-label="Route map, tap to expand"><canvas></canvas><div class="f3-mapb"><b class="f3-mo"></b><i class="f3-mbar"><u></u></i><b class="f3-md"></b></div><div class="f3-mapx"></div></div>
 <div class="f3-cred" role="button" tabindex="0" aria-label="Credits, tap to expand">Imagery: Sentinel-2 cloudless 2023 by EOX (CC BY-NC-SA 4.0), NASA Black Marble · Aircraft model: Flightradar24 / FlightGear, GPL-2.0 · Map: Natural Earth (public domain) · Weather: Open-Meteo · ADS-B: adsb.lol · Airports: OurAirports (public domain), layout illustrative</div>`;
 const q=s=>ui.querySelector(s),E={chip:q(".f3-chip"),cs:q(".f3-cs"),sub:q(".f3-sub"),age:q(".f3-age"),info:q(".f3-info"),att:q(".f3-att"),lad:q(".f3-lad"),rptr:q(".f3-rptr"),fpv:q(".f3-fpv"),spd:q(".f3-spd"),spdv:q(".f3-spdv"),spdk:q(".f3-spdk"),alt:q(".f3-alt"),altv:q(".f3-altv"),sel:q(".f3-sel"),vsn:q(".f3-vsn"),vsv:q(".f3-vsv"),hdg:q(".f3-hdg"),hdgv:q(".f3-hdgv"),gs:q(".f3-gs"),mach:q(".f3-mach"),fma:q(".f3-fma"),cfg:q(".f3-cfg"),cfg2:q(".f3-cfg2"),oat:q(".f3-oat"),wnd:q(".f3-wnd")};
 const backB=document.createElement("button");backB.className="fl-back f3-back";backB.type="button";backB.textContent="‹ Flights";backB.onclick=()=>api.back();wrap.appendChild(backB);
 {let h="";for(let p=-90;p<=90;p+=2.5){if(!p)continue;const y=-p*4,w=p%10===0?44:p%5===0?24:12;h+=`<line x1="${-w/2}" y1="${y}" x2="${w/2}" y2="${y}" stroke="#fff" stroke-width="${p%10?1:1.6}"/>`;if(p%10===0)h+=`<text x="${-w/2-4}" y="${y+4}" text-anchor="end" fill="#fff" font-size="10">${Math.abs(p)}</text><text x="${w/2+4}" y="${y+4}" fill="#fff" font-size="10">${Math.abs(p)}</text>`}E.lad.innerHTML=h}
 const kCtl=document.createElement("div");kCtl.className="f3-cam";wrap.appendChild(kCtl);let CL=CAMS,kBtn=null,kBtns=[];
 function buildMenu(list){CL=list;kCtl.innerHTML=`<button class="f3-cb" type="button" aria-expanded="false" aria-label="Camera angle: ${list[0][1]}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-2.5h6L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.6"/></svg><em>${list[0][1]}</em></button><div class="f3-cm" role="menu">${list.map((c,i)=>`<button type="button" role="menuitemradio" data-c="${c[0]}" aria-pressed="${!i}"><kbd>${i+1}</kbd>${c[1]}</button>`).join("")}</div>`;
  kBtn=kCtl.querySelector(".f3-cb");kBtns=[...kCtl.querySelectorAll(".f3-cm button")];kBtn.onclick=e=>{e.stopPropagation();wakeUI();setMenu(!kOpen)};kBtns.forEach(b=>b.onclick=e=>{e.stopPropagation();setCam(b.dataset.c);setMenu(false)})}
 buildMenu(CAMS);
 /* ---------- compact HUD strip (phones; HUD button shows the full PFD) + live route map ---------- */
 const E2={matt:q(".f3-matt"),cS:q(".f3-cS"),cSk:q(".f3-cSk"),cA:q(".f3-cA"),cV:q(".f3-cV"),cH:q(".f3-cH"),hudB:q(".f3-hudb"),cred:q(".f3-cred")};
 let full=false,mapEta="";try{full=localStorage.getItem("dash-flights-hud-v1")==="1"}catch(_){}/* NEW key, only this view reads or writes it */
 wrap.classList.toggle("f3-full",full);E2.hudB.setAttribute("aria-pressed",String(full));
 E2.hudB.onclick=e=>{e.stopPropagation();wakeUI();full=!full;wrap.classList.toggle("f3-full",full);E2.hudB.setAttribute("aria-pressed",String(full));E2.hudB.setAttribute("aria-label",full?"Show compact flight display":"Show full flight display");try{localStorage.setItem("dash-flights-hud-v1",full?"1":"0")}catch(_){}size()};
 E2.cred.onclick=e=>{e.stopPropagation();E2.cred.classList.toggle("open")};
 const mapEl=q(".f3-map"),mapCv=mapEl.querySelector("canvas"),mctx=mapCv.getContext("2d"),MO=q(".f3-mo"),MD=q(".f3-md"),MB=q(".f3-mbar u"),MX=q(".f3-mapx");
 let mapBig=false,mapAt=0,mapFit=null,nightCv=null,nightAt=0,land=null;
 fetch("assets/flights/land110.json?v=50",{credentials:"omit"}).then(r=>r.ok?r.json():null).then(j=>{if(!j||dead)return;land=j.map(r=>{const o=new Float32Array(r.length);let x=r[0],y=r[1];o[0]=x/10;o[1]=y/10;for(let i=2;i<r.length;i+=2){x+=r[i];y+=r[i+1];o[i]=x/10;o[i+1]=y/10}return o});mapAt=0}).catch(()=>{});
 const toggleMap=e=>{e&&e.stopPropagation();wakeUI();mapBig=!mapBig;wrap.classList.toggle("f3-mapbig",mapBig);mapEl.setAttribute("aria-expanded",String(mapBig));mapEl.setAttribute("aria-label",mapBig?"Route map, tap to shrink":"Route map, tap to expand");mapAt=0;mapFit=null;setTimeout(()=>{mapAt=0;mapFit=null},380)};
 mapEl.addEventListener("click",toggleMap);mapEl.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();toggleMap(e)}});
 /* orthographic globe centred on the route midpoint, zoomed to fit the route */
 function oP(lat,lon,c){const p=lat*D2R,l=(lon-c.lon)*D2R,cp=Math.cos(p);return[cp*Math.sin(l),c.cp*Math.sin(p)-c.sp*cp*Math.cos(l),c.sp*Math.sin(p)+c.cp*cp*Math.cos(l)]}
 function fitMap(w,h,f){let la0=f.lat,lo0=f.lon,pts=[[f.lat,f.lon]];
  if(route){const p1=route.o.lat*D2R,p2=route.d.lat*D2R,l1=route.o.lon*D2R,dl=(route.d.lon-route.o.lon)*D2R,bx=Math.cos(p2)*Math.cos(dl),by=Math.cos(p2)*Math.sin(dl);la0=Math.atan2(Math.sin(p1)+Math.sin(p2),Math.hypot(Math.cos(p1)+bx,by))/D2R;lo0=(l1+Math.atan2(by,Math.cos(p1)+bx))/D2R;pts=pts.concat(routePts)}
  else for(const b of[0,90,180,270])pts.push(api.geo.dest(f.lat,f.lon,b,9e5));
  const c={lat:la0,lon:lo0,cp:Math.cos(la0*D2R),sp:Math.sin(la0*D2R)};let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;for(const p of pts){const v=oP(p[0],p[1],c);x0=Math.min(x0,v[0]);x1=Math.max(x1,v[0]);y0=Math.min(y0,v[1]);y1=Math.max(y1,v[1])}
  const pad=mapBig?30:12,S0=Math.min((w-pad*2)/Math.max(.004,x1-x0),(h-pad*2)/Math.max(.004,y1-y0)),sc=Math.max(Math.min(w,h)*.42,S0);return{c,sc,cx:w/2-(x0+x1)/2*sc,cy:h/2+(y0+y1)/2*sc}}
 function drawMap(f,now){if(now-mapAt<(mapBig?400:1000))return;mapAt=now;const dpr=Math.min(2,devicePixelRatio||1),w=mapCv.clientWidth,h=mapCv.clientHeight;if(!w||!h)return;
  if(mapCv.width!==Math.round(w*dpr)||mapCv.height!==Math.round(h*dpr)){mapCv.width=Math.round(w*dpr);mapCv.height=Math.round(h*dpr);mapFit=null}
  if(!mapFit||!route){mapFit=fitMap(w,h,f);nightAt=0}const M=mapFit,c=M.c,P=(la,lo)=>{const v=oP(la,lo,c);return[M.cx+v[0]*M.sc,M.cy-v[1]*M.sc,v[2]]},g=mctx,big=mapBig||w>220;
  g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,w,h);const gx=M.cx,gy=M.cy,R=M.sc;
  const og=g.createRadialGradient(gx-R*.35,gy-R*.35,R*.05,gx,gy,R);og.addColorStop(0,"#0f3656");og.addColorStop(1,"#05121f");g.fillStyle=og;g.beginPath();g.arc(gx,gy,R,0,7);g.fill();
  g.save();g.beginPath();g.arc(gx,gy,R,0,7);g.clip();
  const pathLL=(arr,close)=>{let pen=false;for(const q2 of arr){const p=P(q2[0],q2[1]);if(p[2]<0){pen=false;continue}pen?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]);pen=true}};
  g.strokeStyle="rgba(120,180,230,.13)";g.lineWidth=.7;g.beginPath();for(let la=-75;la<=75;la+=15){const a=[];for(let lo=-180;lo<=180;lo+=4)a.push([la,lo]);pathLL(a)}for(let lo=-180;lo<180;lo+=15){const a=[];for(let la=-88;la<=88;la+=4)a.push([la,lo]);pathLL(a)}g.stroke();
  if(land){g.fillStyle="#22423d";g.strokeStyle="rgba(150,230,205,.42)";g.lineWidth=.6;g.beginPath();const tmp=[];for(const r of land){let vis=false;tmp.length=0;for(let i=0;i<r.length;i+=2){const v=oP(r[i+1],r[i],c);let x=v[0],y=v[1];if(v[2]<0){const k=1/(Math.hypot(x,y)||1);x*=k;y*=k}else vis=true;tmp.push(M.cx+x*M.sc,M.cy-y*M.sc)}
    if(!vis)continue;g.moveTo(tmp[0],tmp[1]);for(let i=2;i<tmp.length;i+=2)g.lineTo(tmp[i],tmp[i+1]);g.closePath()}g.fill();g.stroke()}
  /* night side from the real sun position */
  if(!nightCv||now-nightAt>6e4){nightAt=now;const st=5,nw=Math.ceil(w/st),nh=Math.ceil(h/st);nightCv=nightCv||document.createElement("canvas");nightCv.width=nw;nightCv.height=nh;const ng=nightCv.getContext("2d"),id=ng.createImageData(nw,nh),D=new Date(),doy=(D-Date.UTC(D.getUTCFullYear(),0,0))/864e5,dec=-23.44*D2R*Math.cos(2*Math.PI/365*(doy+10)),lss=-(D.getUTCHours()+D.getUTCMinutes()/60-12)*15*D2R;
   for(let j=0;j<nh;j++)for(let i=0;i<nw;i++){const x=(i*st+st/2-M.cx)/M.sc,y=-(j*st+st/2-M.cy)/M.sc,rho=Math.hypot(x,y);if(rho>=1||rho<1e-9)continue;const cc=Math.asin(rho),s2=Math.sin(cc),c2=Math.cos(cc),la=Math.asin(c2*c.sp+y*s2*c.cp/rho),lo=c.lon*D2R+Math.atan2(x*s2,rho*c2*c.cp-y*s2*c.sp);
    const cz=Math.sin(la)*Math.sin(dec)+Math.cos(la)*Math.cos(dec)*Math.cos(lo-lss),a=sm(.06,-.14,cz)*.6,k=(j*nw+i)*4;id.data[k]=1;id.data[k+1]=3;id.data[k+2]=12;id.data[k+3]=a*255|0}ng.putImageData(id,0,0)}
  g.imageSmoothingEnabled=true;g.drawImage(nightCv,0,0,nightCv.width*5,nightCv.height*5);
  let prog=0,dTot=0,dGo=0;
  if(route){dTot=api.geo.dist(route.o.lat,route.o.lon,route.d.lat,route.d.lon);dGo=api.geo.dist(f.lat,f.lon,route.d.lat,route.d.lon);prog=cl(1-dGo/Math.max(1,dTot),0,1);if(gMode&&APT)prog=api.geo.dist(APT.lat,APT.lon,route.d.lat,route.d.lon)<40e3?1:0;
   const here=gMode&&APT?[APT.lat,APT.lon]:[f.lat,f.lon],done=prog<=0?[]:api.geo.gc([route.o.lat,route.o.lon],here,48),rest=prog>=1?[]:api.geo.gc(here,[route.d.lat,route.d.lon],48);
   g.setLineDash([3.5,3.5]);g.strokeStyle="rgba(255,150,235,.9)";g.lineWidth=big?1.8:1.3;g.beginPath();pathLL(rest);g.stroke();g.setLineDash([]);
   g.shadowColor="rgba(62,224,255,.85)";g.shadowBlur=6;g.strokeStyle="#3ee0ff";g.lineWidth=big?2.6:2;g.beginPath();pathLL(done);g.stroke();g.shadowBlur=0;
   for(const[ap,isD]of[[route.o,0],[route.d,1]]){const p=P(ap.lat,ap.lon);if(p[2]<0)continue;g.fillStyle=isD?"#ff9df0":"#3ee0ff";g.beginPath();g.arc(p[0],p[1],big?4:2.6,0,7);g.fill();g.strokeStyle="#041018";g.lineWidth=1.2;g.stroke();
    if(big){const t=ap.iata||ap.icao||"",rt=p[0]>w*.72;g.font=`700 ${mapBig?12:10.5}px "JetBrains Mono",monospace`;g.textAlign=rt?"right":"left";g.textBaseline="middle";const tx=p[0]+(rt?-7:7),ty=p[1]-8;g.lineWidth=3;g.strokeStyle="rgba(2,8,16,.9)";g.strokeText(t,tx,ty);g.fillStyle="#eaf6ff";g.fillText(t,tx,ty)}}}
  {const pl=P(f.lat,f.lon);if(pl[2]>=0){const hd=f.hdg??f.trk??0,ah=api.geo.dest(f.lat,f.lon,hd,6e4),pa=P(ah[0],ah[1]),ang=Math.atan2(pa[0]-pl[0],-(pa[1]-pl[1]));g.save();g.translate(pl[0],pl[1]);g.rotate(ang);const z=mapBig?1.3:big?1.05:.82;g.scale(z,z);
   g.beginPath();g.moveTo(0,-9);g.lineTo(1.6,-5);g.lineTo(1.6,-2);g.lineTo(9,2.5);g.lineTo(9,4.5);g.lineTo(1.6,2.5);g.lineTo(1.2,6.5);g.lineTo(3.6,8.4);g.lineTo(3.6,9.6);g.lineTo(0,8.8);g.lineTo(-3.6,9.6);g.lineTo(-3.6,8.4);g.lineTo(-1.2,6.5);g.lineTo(-1.6,2.5);g.lineTo(-9,4.5);g.lineTo(-9,2.5);g.lineTo(-1.6,-2);g.lineTo(-1.6,-5);g.closePath();
   g.shadowColor="rgba(255,210,58,.95)";g.shadowBlur=8;g.fillStyle="#ffd23a";g.fill();g.shadowBlur=0;g.lineWidth=1;g.strokeStyle="#1a1200";g.stroke();g.restore()}}
  g.restore();g.strokeStyle="rgba(62,224,255,.28)";g.lineWidth=1.2;g.beginPath();g.arc(gx,gy,R,0,7);g.stroke();
  if(route){MO.textContent=route.o.iata||route.o.icao||"";MD.textContent=route.d.iata||route.d.icao||"";MB.style.width=(prog*100).toFixed(1)+"%";
   MX.textContent=`${Math.round(Math.max(0,dTot-dGo)/1852).toLocaleString("en-US")} nm flown · ${Math.round(dGo/1852).toLocaleString("en-US")} nm to go${mapEta?" · ETA "+mapEta:""}`}
  else{MO.textContent="Route";MD.textContent="unknown";MB.style.width="0";MX.textContent="Route not published for this flight"}}
 /* sun lens flare (additive sprites along the sun-to-centre line) */
 const flare=(()=>{const c=document.createElement("canvas");c.width=c.height=64;const g=c.getContext("2d"),r=g.createRadialGradient(32,32,16,32,32,31);r.addColorStop(0,"rgba(255,255,255,0)");r.addColorStop(.7,"rgba(255,255,255,.55)");r.addColorStop(1,"rgba(255,255,255,0)");g.fillStyle=r;g.fillRect(0,0,64,64);const ring=new T.CanvasTexture(c);ring.colorSpace=T.SRGBColorSpace;
  return[[0,glowTex(),.22,[1,.95,.82]],[.38,ring,.05,[.55,.8,1]],[.64,glowTex(),.022,[1,.7,.4]],[1.18,ring,.09,[.5,1,.7]],[1.52,glowTex(),.045,[.7,.6,1]]].map(([t,tx,sz,cc])=>{const m=new T.SpriteMaterial({map:tx,color:new T.Color(cc[0],cc[1],cc[2]),transparent:true,depthTest:false,depthWrite:false,blending:T.AdditiveBlending,sizeAttenuation:false,fog:false,toneMapped:false,opacity:0});const sp=new T.Sprite(m);sp.renderOrder=30;sp.frustumCulled=false;sp.visible=false;sp.userData={t,sz};scene.add(sp);return sp})})();
 const fV=new T.Vector3();
 function updFlare(dayK,cover){fV.copy(skyU.sunDir.value).multiplyScalar(1e4).add(cam.position).project(cam);const vis=fV.z<1&&Math.abs(fV.x)<1.15&&Math.abs(fV.y)<1.15&&skyU.sunDir.value.y>-.02;const a=vis?sm(1.15,.55,Math.max(Math.abs(fV.x),Math.abs(fV.y)))*dayK*(1-cover*.95)*(inCloud()>.3?0:1):0;
  for(const sp of flare){sp.visible=a>.01;if(!sp.visible)continue;const t=sp.userData.t;tmpV.set(fV.x*(1-t),fV.y*(1-t),.5).unproject(cam);sp.position.copy(tmpV);sp.scale.setScalar(sp.userData.sz);sp.material.opacity=a*(t?.5:.7)}}
 const kLb=document.createElement("div");kLb.className="f3-lb";kLb.innerHTML="<i></i><i></i>";wrap.appendChild(kLb);
 const kHint=document.createElement("div");kHint.className="f3-hint";kHint.textContent="Drag to walk around the aircraft · pinch or scroll to zoom";wrap.appendChild(kHint);let hintT=0;
 let CAM="chase",kOpen=false,lastAct=performance.now(),kIdle=false;
 function setMenu(o){kOpen=o;kCtl.classList.toggle("open",o);kBtn.setAttribute("aria-expanded",String(o))}
 function syncCine(){const c=CAM!==CL[0][0];wrap.classList.toggle("cine",c);document.body.classList.toggle("f-cine",c);kBtns.forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.c===CAM)));const n=(CL.find(c=>c[0]===CAM)||CL[0])[1];kBtn.querySelector("em").textContent=n;kBtn.setAttribute("aria-label","Camera angle: "+n)}
 function wakeUI(){lastAct=performance.now();if(kIdle){kIdle=false;kCtl.classList.remove("ghost");backB.classList.remove("ghost");document.body.classList.remove("f-cine-idle")}}
 function idleTick(){const d0=CL[0][0],id=CAM!==d0&&!kOpen&&performance.now()-lastAct>2500;if(id!==kIdle){kIdle=id;kCtl.classList.toggle("ghost",id);backB.classList.toggle("ghost",id);document.body.classList.toggle("f-cine-idle",id)}if(kOpen&&CAM!==d0&&performance.now()-lastAct>4500)setMenu(false)}
 let camFrom=null,camBlend=1;function setCam(c){if(c===CAM)return;camFrom={p:cam.position.clone(),q:cam.quaternion.clone(),fov:cam.fov};camBlend=0;CAM=c;spot=null;if(c==="gate"){GS.init=false;gAct=false;gRet=null;wrap.classList.remove("gorb")}syncCine();wakeUI()}
 function onKey(e){if(!wrap.isConnected||document.body.dataset.tab!=="flights"||e.target.closest&&e.target.closest("input,textarea,select"))return;const k=e.key.toLowerCase();if(k==="c"){const i=CL.findIndex(c=>c[0]===CAM);setCam(CL[(i+1)%CL.length][0]);e.preventDefault()}else if(/^[1-6]$/.test(k)&&CL[+k-1]){setCam(CL[+k-1][0]);e.preventDefault()}}
 /* gate mode: garage-style orbit. Drag orbits (UI fades over 0.3 s), pinch/scroll zooms, release glides back to the hero view in 1 s and the UI returns */
 let gMode=false,gAct=false,gRet=null,gWheelT=0;const GO={th:0,ph:1.27,r:80},GS={th:0,ph:1.27,r:80,init:false},gTg=new T.Vector3();
 function gHero(){/* rear three-quarter from the apron (right side, away from the terminal, so the docked jet bridge and terminal frame the shot) */const a=128*D2R,ya=-S.h*D2R,x=Math.sin(a),z=-Math.cos(a);return{th:Math.atan2(x*Math.cos(ya)+z*Math.sin(ya),-x*Math.sin(ya)+z*Math.cos(ya)),ph:1.22,r:(G.len*1.02+18)*(wrap.clientHeight>wrap.clientWidth*1.15?1.3:1)}}
 function gBegin(){kHint.classList.remove("on");if(gAct)return;gAct=true;gRet=null;GO.th=GS.th;GO.ph=GS.ph;GO.r=GS.r;wrap.classList.add("gorb")}
 function gRelease(){if(!gAct)return;gAct=false;const H=gHero(),dth=((H.th-GS.th)%(2*Math.PI)+3*Math.PI)%(2*Math.PI)-Math.PI;gRet={t0:performance.now(),th:GS.th,ph:GS.ph,r:GS.r,dth};wrap.classList.remove("gorb")}
 function gClamp(){GO.ph=cl(GO.ph,.32,1.5);GO.r=cl(GO.r,G.len*.42,G.len*2.6+30)}
 function setGateMode(on){if(on===gMode)return;gMode=on;wrap.classList.toggle("f3-atgate",on);if(kOpen)setMenu(false);buildMenu(on?CAMS_G:CAMS);camFrom={p:cam.position.clone(),q:cam.quaternion.clone(),fov:cam.fov};camBlend=0;CAM=on?"gate":"chase";spot=null;GS.init=false;gAct=false;gRet=null;wrap.classList.remove("gorb");syncCine();
  size();if(on){kHint.classList.add("on");clearTimeout(hintT);hintT=setTimeout(()=>kHint.classList.remove("on"),5000)}else kHint.classList.remove("on")}
 document.addEventListener("keydown",onKey);
 /* drag to orbit (chase/orbit), wheel/pinch to zoom; relaxes back after 5 s. In gate mode the garage-style orbit above takes over. */
 let oy=0,op=0,zf=1,lastDrag=-1e9;const ptrs=new Map();let pinch0=0,zf0=1;
 cv.addEventListener("pointerdown",e=>{wakeUI();if(kOpen)setMenu(false);ptrs.set(e.pointerId,[e.clientX,e.clientY]);try{cv.setPointerCapture(e.pointerId)}catch(_){}if(ptrs.size===2){const[a,b]=[...ptrs.values()];pinch0=Math.hypot(a[0]-b[0],a[1]-b[1]);zf0=zf}if(CAM==="gate")gBegin()});
 cv.addEventListener("pointermove",e=>{const p=ptrs.get(e.pointerId);if(!p)return;
  if(CAM==="gate"){const dx=e.clientX-p[0],dy=e.clientY-p[1];p[0]=e.clientX;p[1]=e.clientY;if(ptrs.size>=2){const[a,b]=[...ptrs.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(pinch0>0)GO.r*=pinch0/d;pinch0=d}else{const k=Math.PI*1.6/Math.max(320,Math.min(wrap.clientWidth,900));GO.th-=dx*k;GO.ph-=dy*k*.8}gClamp();return}
  if(ptrs.size===2){p[0]=e.clientX;p[1]=e.clientY;const[a,b]=[...ptrs.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(pinch0>10)zf=cl(zf0*pinch0/d,.35,4);lastDrag=performance.now();return}
  const dx=e.clientX-p[0],dy=e.clientY-p[1];p[0]=e.clientX;p[1]=e.clientY;if(CAM==="chase"||CAM==="orbit"){oy-=dx*.006;op=cl(op+dy*.004,-.35,1.25);lastDrag=performance.now()}});
 const up=e=>{if(!ptrs.has(e.pointerId))return;ptrs.delete(e.pointerId);pinch0=0;if(!ptrs.size&&!gWheelT)gRelease()};["pointerup","pointercancel","lostpointercapture"].forEach(ev=>cv.addEventListener(ev,up));
 cv.addEventListener("wheel",e=>{e.preventDefault();wakeUI();if(CAM==="gate"){gBegin();GO.r*=Math.exp(cl(e.deltaY,-120,120)*.0014);gClamp();clearTimeout(gWheelT);gWheelT=setTimeout(()=>{gWheelT=0;if(!ptrs.size)gRelease()},600);return}zf=cl(zf*Math.exp(e.deltaY*.0012),.35,4);lastDrag=performance.now()},{passive:false});
 cv.addEventListener("contextmenu",e=>e.preventDefault());
 /* ---------- airports (flights-ap.js + assets/flights/airports.json, loaded only near an airport) ---------- */
 let APT=null,APD=null,aptNear=false,aptLoading=false,aptFail=false,aptKey="";
 function aptTick(f,agl){const near=f.ground||agl<2500;let best=null;
  if(route)for(const a of[route.o,route.d]){const d=api.geo.dist(f.lat,f.lon,a.lat,a.lon);if(d<35e3&&(!best||d<best.d))best={d,a}}
  if(!APD){if(!aptLoading&&!aptFail&&(best||near)){aptLoading=true;Promise.all([fetch("assets/flights/airports.json?v=50",{credentials:"omit"}).then(r=>{if(!r.ok)throw new Error("HTTP "+r.status);return r.json()}),import("./flights-ap.js?v=50a")]).then(([db,m])=>{APD={db,m}}).catch(e=>{aptFail=true;console.warn("airports off:",e&&e.message)})}return}
  let ap=null;if(best){const a=best.a,e=a.icao&&APD.db[a.icao];if(e)ap={icao:a.icao,iata:a.iata||e[0],name:a.name,lat:e[1],lon:e[2],elev:e[3],rw:e[4]}}
  else if(near){let bd=8e3,bk=null;for(const k in APD.db){const e=APD.db[k];if(Math.abs(e[1]-f.lat)>.12)continue;const d=api.geo.dist(f.lat,f.lon,e[1],e[2]);if(d<bd){bd=d;bk=k}}if(bk){const e=APD.db[bk];ap={icao:bk,iata:e[0],name:e[0]||bk,lat:e[1],lon:e[2],elev:e[3],rw:e[4]}}}
  if(ap&&!(ap.rw&&ap.rw.length))ap=null;const key=ap?ap.icao:"";
  if(key!==aptKey){if(APT){clearGate();APT.dispose();APT=null}aptKey=key;if(ap){try{APT=APD.m.buildAirport(T,ap,{LITE,glow:glowTex()});Object.assign(APT,{lat:ap.lat,lon:ap.lon,name:ap.name,iata:ap.iata,icao:ap.icao});scene.add(APT.root);const o=[0,0];enu(ap.lat,ap.lon,o);APT.root.position.set(o[0],groundY,o[1])}catch(e){console.warn("airport build:",e);APT=null}}}
  aptNear=!!APT&&api.geo.dist(f.lat,f.lon,APT.lat,APT.lon)<40e3}
 /* ground states on the airport: at gate (parked, or the flight has ended), scripted pushback / taxi in the debug sims */
 let gst=null,gGate=null,gT0=0,gRoute=null,gS=0,gVeh=[],gTug=null,ovSt=null,ovGs=null,gParked=false;
 let gStat=null;
 /* neighbouring stands: parked copies of the same model (shared geometry, no extra download) with their jet bridges docked */
 function buildStatics(){gStat=[];const src=body.children[0];if(!src||!APT)return;const nG=APT.gates.length,ix=gGate.i,cand=[ix+1,ix-1,ix+2,ix-2].filter(i=>i>=0&&i<nG).slice(0,LITE?2:3);
  for(const i of cand){const gt=APT.gates[i],grp=new T.Group(),b=src.clone();grp.add(b);const gc=gear.clone();gc.visible=true;gc.children.forEach(g=>{g.rotation.x=0;g.scale.y=1});grp.add(gc);
   const hr=gt.hdg*D2R;grp.position.set(gt.nose[0]+Math.sin(hr)*G.noseZ,gOff(),gt.nose[1]-Math.cos(hr)*G.noseZ);grp.rotation.y=-hr;APT.root.add(grp);gStat.push({grp,gt});
   const d=new T.Vector3(-((G.R||3)+2.2),(G.yc||0)-(G.R||3)*.15+gOff(),G.noseZ+G.len*.115).applyAxisAngle(up0,-hr);gt.b.aim(grp.position.x+d.x,d.y,grp.position.z+d.z,-hr)}}
 function clearGate(){if(gStat){for(const o of gStat){o.grp.removeFromParent();o.gt.b.park()}gStat=null}for(const v of gVeh)v.removeFromParent();gVeh=[];if(gTug){gTug.removeFromParent();gTug=null}if(gGate&&gGate.b)gGate.b.park();gGate=null;gst=null;gParked=false}
 function pickGate(){const n=APT.gates.length;return APT.gates[n<=2?0:1+hashS(pick.hex)%(n-2)]}
 function placeAt(nx,nz,h){const r=APT.root.position,hr=h*D2R;S.x=r.x+nx+Math.sin(hr)*G.noseZ;S.z=r.z+nz-Math.cos(hr)*G.noseZ;S.h=(h+720)%360;S.y=groundY+gOff();S.pitch=0;S.roll=0;S.gam=0}
 function bodyToAp(x,y,z){const th=-S.h*D2R,c=Math.cos(th),sn=Math.sin(th),r=APT.root.position;return[S.x+x*c+z*sn-r.x,S.y+y-groundY,S.z-x*sn+z*c-r.z]}
 function standVehicles(on){if(!on){for(const v of gVeh)v.removeFromParent();gVeh=[];return}if(gVeh.length)return;const yw=-S.h*D2R,Rr=(G.R||3)+1,mid=(G.noseZ+G.tailZ)/2;
  const add=(k,x,z,dy)=>{const p=bodyToAp(x,0,z);gVeh.push(APT.veh(k,p[0],p[2],yw+dy))};
  add("belt",Rr+2.4,G.tailZ-G.len*.33,-Math.PI/2+.15);for(let i=0;i<3;i++)add("cart",Rr+10,G.tailZ-G.len*.33+4+i*3.4,.05*i);
  add("cater",Rr+3.4,G.noseZ+G.len*.34,-Math.PI/2);add("fuel",G.span*.24,mid+G.len*.06,0);add("gpu",-3.4,G.noseZ+G.len*.07,0);add("belt",Rr+2.4,G.noseZ+G.len*.2,-Math.PI/2+.1);add("tug",6,G.noseZ-10,.3)}
 function atStand(on){if(!gGate)return;if(on){const d=bodyToAp(-((G.R||3)+2.2),(G.yc||0)-(G.R||3)*.15,G.noseZ+G.len*.115);gGate.b.aim(d[0],d[1],d[2],-S.h*D2R)}else gGate.b.park();standVehicles(on)}
 function tug(on){if(!on){if(gTug){gTug.removeFromParent();gTug=null}return}if(!gTug)gTug=APT.veh("push",0,0,0);const p=bodyToAp(0,0,G.noseZ+G.len*.11-5.5);gTug.position.set(p[0],0,p[2]);gTug.rotation.y=-S.h*D2R+Math.PI}
 function gModeOf(f,raw){if(!APT||!aptNear||!G.ok||!raw)return null;const age=(Date.now()-raw.t)/1e3;return raw.push?"push":raw.simtaxi?"staxi":((f.ground&&f.gs<1.5)||(age>600&&(raw.ground||(raw.alt||0)<5000)))?"gate":null}
 function groundOverride(f,raw,now,dt){ovSt=null;ovGs=null;gParked=false;
  if(!APT||!aptNear||!G.ok||!raw){if(gst)clearGate();if(gMode)setGateMode(false);return}
  const mode=gModeOf(f,raw);
  if(!mode){if(gst)clearGate();if(gMode)setGateMode(false);return}
  if(!gGate)gGate=pickGate();if(!gStat)buildStatics();if(gst!==mode){gst=mode;gT0=now;gS=0;gRoute=APT.routeFor(gGate)}
  const gt=gGate,t=(now-gT0)/1e3;
  if(mode==="gate"){placeAt(gt.nose[0],gt.nose[1],gt.hdg);atStand(true);if(gTug)tug(false);gParked=true;setGateMode(true);return}
  if(gMode)setGateMode(false);
  if(mode==="staxi"){const A=gRoute.arr,v=gS>A.L-60?2:gS>A.L-200?4.5:8.5;gS=Math.min(A.L,gS+v*dt);const p=A.at(gS);placeAt(p.x,p.z,p.h);atStand(false);ovSt="Taxiing to gate";ovGs=v/KT;if(gS>=A.L){raw.simtaxi=0;raw.gs=0}return}
  const B=gRoute.back,Fw=gRoute.fwd,PV=2.2,tP=7,tB=tP+B.L/PV,tE=tB+8;
  if(t<tP){placeAt(gt.nose[0],gt.nose[1],gt.hdg);atStand(t<3.5);gParked=t<3.5;ovSt=t<3.5?"Boarding complete":"Pushback approved";ovGs=0;tug(t>1.5)}
  else if(t<tB){const p=B.at((t-tP)*PV);placeAt(p.x,p.z,p.h+180);atStand(false);ovSt="Pushback";ovGs=PV/KT;tug(true)}
  else if(t<tE){const p=B.at(B.L);placeAt(p.x,p.z,p.h+180);atStand(false);ovSt="Engine start";ovGs=0;tug(t<tB+3)}
  else{const tt=t-tE,s=tt<12?.35*tt*tt:50.4+(tt-12)*8.4;if(s>=Fw.L){gT0=now;return}const p=Fw.at(s);placeAt(p.x,p.z,p.h);atStand(false);ovSt="Taxiing to runway";ovGs=Math.min(8.4,.7*tt)/KT;tug(false)}}
 /* ---------- state + loop ---------- */
 const S={x:0,z:0,y:1e4,h:0,roll:0,pitch:0,init:false,agl:1e4},tmpV=new T.Vector3(),tmpQ=new T.Quaternion(),eul=new T.Euler(0,0,0,"YXZ"),o2=[0,0];
 let gInit=false,spot=null,raf=0,lastT=0,t0=performance.now(),uiT=0,tileT=0,lastFixT=0,flash=0,flashT=3,shakeK=0,fpsA=16,fpsN=0,prT=0,envT=0,simTime=null;
 function gOff(){return-(G.belly-gearH-wheelR)}
 function trueAlt(f){if(f.ground||f.alt==null)return null;let a=f.alt;if(a<18000&&WX.ok)a+=(WX.pmsl-1013.25)*27.3;return a*FT}
 function groundElev(f){if(APT&&api.geo.dist(f.lat,f.lon,APT.lat,APT.lon)<30e3)return APT.elev;if(route){for(const ap of[route.o,route.d])if(api.geo.dist(f.lat,f.lon,ap.lat,ap.lon)<30e3)return ap.elev||0}return WX.ok&&WX.lat!=null&&api.geo.dist(f.lat,f.lon,WX.lat,WX.lon)<60e3?Math.max(0,WX.elev):(WX.ok?Math.max(0,WX.elev):0)}
 function step(now){const dt=Math.min(.1,Math.max(0,(now-(lastT||now))/1e3));lastT=now;let f=api.get();if(!f){render();return}
  if(!A0){A0=[f.lat,f.lon];rebuildGeo()}
  enu(f.lat,f.lon,o2);if(Math.hypot(o2[0],o2[1])>25e3){const nA=[f.lat,f.lon],old=A0;A0=nA;const d=[0,0];{const t=A0;A0=old;enu(nA[0],nA[1],d);A0=t}cloudOff.x+=d[0];cloudOff.y+=d[1];S.x-=d[0];S.z-=d[1];cam.position.x-=d[0];cam.position.z-=d[1];if(camFrom){camFrom.p.x-=d[0];camFrom.p.z-=d[1]}if(spot){spot.x-=d[0];spot.z-=d[1]}rebuildGeo();enu(f.lat,f.lon,o2)}
  if(!WX.at||performance.now()-WX.at>6e5||(WX.lat!=null&&api.geo.dist(f.lat,f.lon,WX.lat,WX.lon)>80e3))getWx(f.lat,f.lon);
  const ge=groundElev(f);groundY=S.init?lerp(groundY,ge,1-Math.exp(-dt/3)):ge;if(gModeOf(f,api.raw())&&!f.ground)f={...f,ground:true,alt:null,vs:0,gs:0};
  const ta=trueAlt(f);let y=ta==null?groundY+gOff():Math.max(groundY+gOff(),ta+gOff()*sm(400,0,ta-groundY)+(ta-groundY<400?0:0));if(ta!=null&&ta-groundY<400)y=Math.max(groundY+gOff(),ta+gOff()*(1-sm(0,400,ta-groundY)));
  const k=1-Math.exp(-dt/.9),jump=Math.hypot(o2[0]-S.x,o2[1]-S.z)>4e3||!S.init;
  if(jump){S.x=o2[0];S.z=o2[1];S.y=y;S.h=f.hdg??f.trk}else{S.x=lerp(S.x,o2[0],k);S.z=lerp(S.z,o2[1],k);S.y=lerp(S.y,y,k)}
  const hd=f.hdg!=null&&!f.est?f.hdg:f.trk;let dh=((hd-S.h+540)%360)-180;S.h=(S.h+dh*(jump?1:k)+360)%360;
  const V=Math.max(30,(f.tas||f.gs||150)*KT);let roll=f.roll!=null&&!f.est?f.roll:(f.trkRate!=null&&!f.est?Math.atan(V*f.trkRate*D2R/9.81)/D2R:0);if(f.ground)roll=0;roll=cl(roll,-35,35);S.roll=lerp(S.roll,roll,1-Math.exp(-dt/1.2));
  const agl=ta==null?0:Math.max(0,ta-groundY);S.agl=agl;const gam=f.ground?0:Math.asin(cl((f.vs||0)*FT/60/V,-.3,.3))/D2R,aoa=f.ground?0:(agl<3000?4.5:2.4);S.pitch=lerp(S.pitch,gam+aoa,1-Math.exp(-dt/1.5));S.gam=gam;S.init=true;S.f=f;groundOverride(f,api.raw(),now,dt);
  /* turbulence */
  const storm=WX.code>=95?1:WX.code>=80?.5:0,lowWind=agl<1500?cl((WX.gust-25)/50,0,1):0,inC=inCloud();shakeK=lerp(shakeK,RM?0:cl(storm*.8+lowWind*.6+inC*.5,0,1),dt);
  const tt=now/1e3,sh=shakeK*(f.ground?.1:1);
  plane.position.set(S.x,S.y+Math.sin(tt*2.7)*.25*sh,S.z);eul.set((S.pitch+Math.sin(tt*3.1+1)*1.2*sh)*D2R,-S.h*D2R,(-S.roll+Math.sin(tt*2.3)*2*sh)*D2R);plane.quaternion.setFromEuler(eul);
  /* gear: down on the ground, below 2,500 ft AGL descending, or within 1,000 ft after take-off */
  const gWant=f.ground||(agl<760&&(f.vs||0)<=150)||(agl<300)?1:0;if(!gInit){gearK=gWant;gInit=true}gearK=lerp(gearK,gWant,1-Math.exp(-dt/2.5));gear.visible=gearK>.03;gear.children.forEach(g=>{g.rotation.x=(1-gearK)*1.45*(g.position.z<G.noseZ+G.len*.2?-1:1);g.scale.y=.25+.75*gearK});
  /* sky, sun */
  const sp=api.sunPos(Date.now(),f.lat,f.lon),se=sp.alt;skyU.sunEl.value=Math.sin(se);skyU.sunDir.value.set(Math.cos(se)*Math.sin(sp.az),Math.sin(se),-Math.cos(se)*Math.cos(sp.az)).normalize();
  const mp=moonPos(Date.now(),f.lat,f.lon);skyU.moonDir.value.set(Math.cos(mp.alt)*Math.sin(mp.az),Math.sin(mp.alt),-Math.cos(mp.alt)*Math.cos(mp.az));{const cb=cam.position.y-groundY;skyU.cover.value=WX.ok?(cb<layers[0].h?Math.max(WX.low,WX.mid*.8):cb<layers[1].h?WX.mid*.7:0):0}
  const altK=cl(S.y/12000,0,1);skyU.altK.value=altK;const dayK=sm(-.2,.12,Math.sin(se));nightK=1-sm(-.18,-.02,Math.sin(se));skyU.night.value=nightK;
  sun.position.copy(skyU.sunDir.value).multiplyScalar(1500).add(plane.position);sun.target.position.copy(plane.position);const warm=sm(-.02,.35,Math.sin(se));
  sun.color.setRGB(1,lerp(.55,.97,warm),lerp(.32,.92,warm));sun.intensity=2.6*sm(-.06,.08,Math.sin(se))*(1-WX.cover*.45*(S.y<1500+groundY?1:0));
  hemi.intensity=.5+.62*dayK;hemi.color.setRGB(lerp(.32,.8,dayK),lerp(.38,.88,dayK),lerp(.6,1,dayK));hemi.groundColor.setRGB(lerp(.04,.35,dayK),lerp(.04,.33,dayK),lerp(.06,.3,dayK));
  stars.material.opacity=nightK*(1-WX.cover*.8*(S.y<9000?1:.2));stars.visible=nightK>.02;stars.material.size=(LITE?1.8:1.6)*ren.getPixelRatio();if(trackLine)trackLine.visible=CAM!=="cockpit"&&!(APT&&aptNear&&f.ground);
  const hz=new T.Color().setRGB(lerp(.015,lerp(.66,.55,altK),dayK),lerp(.02,lerp(.75,.68,altK),dayK),lerp(.04,lerp(.86,.86,altK),dayK));const twi=sm(-.3,-.02,Math.sin(se))*(1-sm(.02,.3,Math.sin(se)));hz.lerp(new T.Color(.85,.5,.35),twi*.35);
  const visM=Math.max(1500,WX.vis||24e3),fd0=lerp(1/(visM*1.6),1/2.6e5,altK);let fd=fd0,fc=hz;if(inC>.3){fd=lerp(fd,1/350,inC);fc=hz.clone().lerp(new T.Color(.75,.77,.8).multiplyScalar(.15+.85*dayK),inC)}
  fog.density=fd;fog.color.copy(fc);skyU.hazeC.value.copy(fc);
  /* ground */
  for(const t of tiles.values()){t.me.position.y=groundY;if(nightK>.02)setNight(t);t.me.material.emissiveIntensity=nightK*1.6}base.position.y=groundY-1;base.material.color.setRGB(.03+.05*dayK,.08+.1*dayK,.14+.16*dayK);
  if(now-tileT>500){tileT=now;updTiles(f.lat,f.lon,agl);updTrack();aptTick(f,agl)}
  const onApt=APT&&aptNear&&(f.ground||agl<120);if(routeLine)routeLine.visible=!onApt;for(const m of aps)m.gp.visible=!onApt;
  if(APT){APT.root.position.y=groundY;APT.update(dt,{night:nightK,pr:ren.getPixelRatio(),lowVis:(WX.vis||24e3)<3000,wet:WX.precip>.1||(WX.code>=51&&WX.code<70)||WX.code>=80})}
  /* night flood light on the stand, warm apron ambient */
  if(onApt&&nightK>.05){apSpot.intensity=nightK*(gParked?3.2:2.2);const ow=APT.out;apSpot.position.set(plane.position.x+ow[0]*60,groundY+32,plane.position.z+ow[1]*60);apSpot.target.position.copy(plane.position);hemi.intensity+=nightK*.28;hemi.color.lerp(new T.Color(1,.82,.6),nightK*.35)}else apSpot.intensity=0;
  /* shadows: shadow map around the aircraft on full, a soft blob on lite */
  if(!LITE){const sOn=Math.sin(se)>.03;if(sun.castShadow!==sOn)sun.castShadow=sOn;if(sOn){const Rs=(f.ground||agl<400)?G.len*1.3:G.len*.75,sc=sun.shadow.camera;if(Math.abs(sc.right-Rs)>.5){sc.left=-Rs;sc.right=Rs;sc.top=Rs;sc.bottom=-Rs;sc.updateProjectionMatrix()}}}
  else{const bk=dayK*(1-sm(0,160,agl))*(1-WX.cover*.6);blob.visible=G.ok&&bk>.02&&(f.ground||agl<160);if(blob.visible){const sd=skyU.sunDir.value,hh=Math.max(0,S.y-groundY),k2=Math.min(3,hh/Math.max(.25,sd.y));blob.position.set(plane.position.x-sd.x*k2,groundY+.05,plane.position.z-sd.z*k2);blob.rotation.y=-S.h*D2R;blob.scale.set(G.span*.8,1,G.len*.95);blob.material.opacity=.55*bk}}
  glintU.value=dayK*(1-WX.cover*.75)*sm(-.02,.12,Math.sin(se));
  /* clouds */
  const cy=groundY;layers.forEach((Ly,i)=>{Ly.cover=WX.ok?[WX.low,WX.mid,WX.high][i]:0;const on=Ly.cover>.04;const hb=cy+Ly.h;Ly.me.forEach((me,j)=>{me.visible=on;me.position.set(cam.position.x,hb+Ly.th*[0,1,.5][j],cam.position.z);const u=me.material.uniforms;u.cover.value=Ly.cover;u.time.value=tt;u.fogD.value=fd0;
   u.sunC.value.setRGB(lerp(.08,1,dayK)*sun.color.r+.02,lerp(.08,1,dayK)*sun.color.g+.02,lerp(.1,1,dayK)*sun.color.b+.03);u.ambC.value.copy(hemi.color).multiplyScalar(lerp(.12,.7,dayK)*(WX.precip>.5&&i===0?.6:1));u.flash.value=flash;u.under.value=cam.position.y<hb?1:0;u.dens.value=(i===2?.55:.92)*(j===2?.5:1)})});
  if(WX.code>=95&&!RM){flashT-=dt;if(flashT<0){flash=1;flashT=2+Math.random()*7}}flash=Math.max(0,flash-dt*4);hemi.intensity+=flash*2+nightK*.1*sm(-.05,.2,Math.sin(mp.alt))*(1-WX.cover);
  const rainOn=WX.precip>.05&&cam.position.y<cy+layers[0].h+200;rain.visible=rainOn;if(rainOn){rain.position.copy(cam.position);const p=rainG.attributes.position.array,fall=(WX.temp<0?3:22)*dt;for(let i=1;i<p.length;i+=3){p[i]-=fall;if(p[i]<-60)p[i]+=120}rainG.attributes.position.needsUpdate=true;rain.material.size=WX.temp<0?.5:.3;rain.material.opacity=cl(.25+WX.precip*.15,0,.7)}
  /* aircraft lights */
  if(G.ok){const ph=tt%1.2,str=!f.ground||f.gs>40?((ph<.06||(ph>.16&&ph<.22))?1:0):0,bec=(tt%1)<.12?1:0,night=.35+nightK*.65,ll=(agl<3050||(f.ground&&f.gs>30))?1:0;
   L.red.material.opacity=L.grn.material.opacity=L.tail.material.opacity=night;L.sl.visible=L.sr.visible=L.st.visible=!!str;L.bt.visible=L.bb.visible=!!bec&&!gParked;matU.cabin.value=nightK*.95;matU.logo.value=nightK*(f.ground||agl<3000?1:.6);L.ll.visible=L.lr.visible=!!ll;L.ll.material.opacity=L.lr.material.opacity=.35+.65*nightK;L.sl.material.opacity=L.sr.material.opacity=L.st.material.opacity=.5+.5*nightK;L.tx.visible=f.ground&&gearK>.5&&!gParked&&ovSt!=="Pushback";L.beam.material.opacity=ll*nightK*.07*(f.ground?.4:1);
   const ct=(f.oat!=null?f.oat<-38:true)&&ta!=null&&ta>8000&&!f.ground;L.trail.opacity=lerp(L.trail.opacity,ct?.5*(.4+.6*dayK):0,dt*.5);trails.visible=L.trail.opacity>.01}
  updCam(dt,f,now);updFlare(dayK,skyU.cover.value);
  if(now-uiT>80){uiT=now;updUI(f)}if(!wrap.classList.contains("cine")&&!wrap.classList.contains("gorb"))drawMap(f,now);
  idleTick();render();
  if(now-envT>45e3||envAt<0){envT=now;envAt=1;bakeEnv()}
  /* adaptive resolution */
  fpsA=lerp(fpsA,dt*1e3,.05);if(++fpsN>90&&now-prT>2500){prT=now;if(fpsA>40&&pr>.75){pr=Math.max(.75,pr-.25);ren.setPixelRatio(pr);size()}else if(fpsA<22&&pr<prMax){pr=Math.min(prMax,pr+.25);ren.setPixelRatio(pr);size()}}}
 function inCloud(){const y=cam.position.y;let m=0;layers.forEach(Ly=>{const hb=groundY+Ly.h;if(Ly.cover>.5&&y>hb-30&&y<hb+Ly.th+30)m=Math.max(m,(Ly.cover-.5)*2)});return m}
 function render(){if(comp&&bloom){bloom.strength=lerp(.16,.5,nightK);comp.render();if(bChk<600&&++bChk%60===0)checkBloom()}else ren.render(scene,cam)}
 /* ---------- cameras ---------- */
 const cTgt=new T.Vector3(),cPos=new T.Vector3(),yawQ=new T.Quaternion(),up0=new T.Vector3(0,1,0);let orbA=0;
 function updCam(dt,f,now){const P=plane.position,len=G.len,idle=now-lastDrag>5000;if(idle){oy=lerp(oy,0,dt*.6);op=lerp(op,0,dt*.6);zf=lerp(zf,1,dt*.6)}
  yawQ.setFromAxisAngle(up0,-S.h*D2R);let fov=55,near=.5;cam.up.set(0,1,0);
  if(CAM==="chase"){const back=(len*1.25+14)*zf,upH=len*.26*zf;tmpV.set(0,0,back);tmpV.applyAxisAngle(new T.Vector3(1,0,0),-(.2+op));tmpV.y+=upH*.3;tmpV.applyAxisAngle(up0,oy);tmpV.applyQuaternion(yawQ);cPos.copy(P).add(tmpV);if(cPos.y<groundY+3)cPos.y=groundY+3;cTgt.copy(P).add(tmpV.set(0,len*.03,-len*.12).applyQuaternion(yawQ));fov=50}
  else if(CAM==="cockpit"){cPos.set(0,G.top+Math.max(1.2,len*.02),G.noseZ+len*.16).applyQuaternion(plane.quaternion).add(P);cTgt.set(0,G.top-4,G.noseZ-220).applyQuaternion(plane.quaternion).add(P);cam.up.set(0,1,0).applyQuaternion(plane.quaternion);fov=62;near=.15}
  else if(CAM==="wing"){cPos.set(-G.tipX*.96,G.tipY+2.2,G.tipZ+5).applyQuaternion(plane.quaternion).add(P);cTgt.set(-G.tipX*.15,G.top*.2,G.noseZ*.55).applyQuaternion(plane.quaternion).add(P);cam.up.set(0,1,0).applyQuaternion(plane.quaternion);fov=58;near=.3}
  else if(CAM==="orbit"){orbA+=dt*.12;const r=(len*1.15+10)*zf;cPos.set(Math.sin(orbA+oy)*r,len*.18+Math.sin(orbA*.7)*len*.08+op*len*.4,Math.cos(orbA+oy)*r).add(P);if(cPos.y<groundY+2)cPos.y=groundY+2;cTgt.copy(P);fov=46}
  else if(CAM==="gate"){const H=gHero();if(!GS.init){GS.th=H.th;GS.ph=H.ph;GS.r=H.r;GS.init=true}
   if(gAct){const k=1-Math.exp(-dt*12);GS.th+=(GO.th-GS.th)*k;GS.ph+=(GO.ph-GS.ph)*k;GS.r+=(GO.r-GS.r)*k}
   else if(gRet){/* wall-clock so the 1 s glide holds on slow frames */const p=Math.min(1,(performance.now()-gRet.t0)/1e3),e=p<.5?4*p*p*p:1-Math.pow(-2*p+2,3)/2;GS.th=gRet.th+gRet.dth*e;GS.ph=lerp(gRet.ph,H.ph,e);GS.r=lerp(gRet.r,H.r,e);if(p>=1)gRet=null}
   else{GS.th=H.th+(RM?0:Math.sin(now/1e3*.2)*.05);GS.ph=H.ph;GS.r=H.r}
   gTg.set(0,(G.top+G.belly)/2+.5,G.noseZ*.12).applyQuaternion(plane.quaternion).add(P);const sp=Math.sin(GS.ph);cPos.set(gTg.x+GS.r*sp*Math.sin(GS.th),gTg.y+GS.r*Math.cos(GS.ph),gTg.z+GS.r*sp*Math.cos(GS.th));if(cPos.y<groundY+1.3)cPos.y=groundY+1.3;
   /* never inside the terminal: rise over its roof when the orbit swings that way */if(APT&&APT.ouOf){const ou=APT.ouOf(cPos.x-APT.root.position.x,cPos.z-APT.root.position.z),kk=sm(14,-2,ou);if(kk>0)cPos.y=Math.max(cPos.y,lerp(cPos.y,groundY+APT.TH+10,kk))}
   cTgt.copy(gTg);fov=46;near=.3}
  else if(CAM==="apron"){if(!spot)spot=rampSpot();cPos.copy(spot);cTgt.copy(P);cTgt.y+=G.len*.03;const d=cPos.distanceTo(P);fov=cl(2*Math.atan(len*.72/d)/D2R,25,75);near=.3}
  else if(CAM==="tower"||CAM==="flyby"){const need=!spot||(CAM==="flyby"&&spot.passed());if(need)spot=CAM==="tower"?towerSpot(f):flybySpot(f);cPos.copy(spot);cTgt.copy(P);const d=cPos.distanceTo(P);fov=CAM==="tower"?cl(2*Math.atan(len*1.6/d)/D2R,1.2,50):cl(2*Math.atan(len*1.9/d)/D2R,8,60);near=Math.max(.5,d*.01)}
  if(camBlend<1){camBlend=Math.min(1,camBlend+dt/.9);const e=camBlend*camBlend*(3-2*camBlend);cam.position.lerpVectors(camFrom.p,cPos,e);cam.lookAt(cTgt);tmpQ.copy(cam.quaternion);cam.quaternion.copy(camFrom.q).slerp(tmpQ,e);cam.fov=lerp(camFrom.fov,fov,e)}
  else{cam.position.copy(cPos);cam.lookAt(cTgt);cam.fov=fov}
  if(shakeK>.02&&CAM!=="tower"){cam.position.x+=Math.sin(now*.017)*shakeK*.25;cam.position.y+=Math.sin(now*.023+2)*shakeK*.3}
  if(cam.near!==near){cam.near=near;cam.updateProjectionMatrix()}else cam.updateProjectionMatrix();sky.position.copy(cam.position);sky.scale.setScalar(1);stars.position.copy(cam.position);stars.scale.setScalar(1e5)}
 function rampSpot(){const fw=new T.Vector3(0,0,-1).applyQuaternion(yawQ),rt=new T.Vector3(1,0,0).applyQuaternion(yawQ),v=plane.position.clone().addScaledVector(fw,G.len*.62).addScaledVector(rt,G.len*.7);v.y=groundY+1.7;v.passed=()=>false;return v}
 function towerSpot(f){const o=[0,0];let best=null;if(APT&&aptNear){const v=APT.towerPos.clone().add(APT.root.position);v.passed=()=>false;return v}if(route)for(const ap of[route.o,route.d]){const d=api.geo.dist(f.lat,f.lon,ap.lat,ap.lon);if(d<30e3&&(!best||d<best.d))best={ap,d}}
  if(best){enu(best.ap.lat,best.ap.lon,o);const v=new T.Vector3(o[0],(best.ap.elev||0)+48,o[1]);v.passed=()=>false;return v}
  /* no airport nearby: a spotter on the ground ahead of the aircraft, off to one side */
  const fw=new T.Vector3(0,0,-1).applyQuaternion(yawQ),rt=new T.Vector3(1,0,0).applyQuaternion(yawQ),ahead=Math.min(9e3,Math.max(1500,S.agl*.6));const v=plane.position.clone().addScaledVector(fw,ahead).addScaledVector(rt,ahead*.45);v.y=groundY+2;
  v.passed=()=>false;return v}
 function flybySpot(f){const fw=new T.Vector3(0,0,-1).applyQuaternion(yawQ),rt=new T.Vector3(1,0,0).applyQuaternion(yawQ),V=Math.max(40,(f.gs||200)*KT),ahead=G.len*3+V*4.5,side=(Math.random()<.5?-1:1)*G.len*.9;
  const v=plane.position.clone().addScaledVector(fw,ahead).addScaledVector(rt,side);v.y=Math.max(groundY+2,v.y+(Math.random()-.4)*G.len*.35);const fw0=fw.clone();v.passed=()=>tmpV.copy(plane.position).sub(v).dot(fw0)>G.len*4.5;return v}
 /* ---------- instruments ---------- */
 const tape=(v,step,lab,px,cx,anchor,fmt)=>{let h="";const r=Math.ceil(78/px*step/step)+1,b=Math.round(v/step)*step;for(let i=-r;i<=r;i++){const s=b+i*step;if(s<0&&lab!=="hdg")continue;const y=100-(s-v)/step*px;const big=Math.round(s/lab)*lab===s;h+=`<line x1="${anchor==="end"?cx-8:cx}" y1="${y}" x2="${anchor==="end"?cx:cx+(big?10:6)}" y2="${y}" stroke="#fff" stroke-width="1.2"/>`;if(big)h+=`<text x="${anchor==="end"?cx-11:cx+13}" y="${y+4}" text-anchor="${anchor==="end"?"end":"start"}" fill="#fff" font-size="11">${fmt?fmt(s):s}</text>`}return h};
 function fmtT(ms,off){if(off==null)return"--:--";const d=new Date(ms+off*1e3);return String(d.getUTCHours()).padStart(2,"0")+":"+String(d.getUTCMinutes()).padStart(2,"0")}
 function updUI(f){let st=api.stage(f,route);const raw=api.raw(),fs=api.feedState();if(ovSt)st={k:"ov",t:ovSt};else if(gMode)st={k:"gate",t:"At gate"};if(ovGs!=null)f={...f,gs:Math.abs(ovGs)};
  {const ch=gMode?"AT GATE"+(APT&&APT.iata?" · "+APT.iata:""):ovSt?ovSt.toUpperCase():"";E.chip.textContent=ch;E.chip.classList.toggle("on",!!ch)}
  E.cs.textContent=(route&&route.iata||pick.cs)+"  ·  "+(api.airline||"");E.sub.textContent=`${route?(route.o.iata||route.o.icao)+" → "+(route.d.iata||route.d.icao)+" · ":""}${api.typeName(pick.type)}${exact?" ("+exact.replace(/^model: (closest type|generic) /,"shown as ")+")":""}${pick.reg?" · "+pick.reg:""}`;
  const age=f.age||0;E.age.className="f3-age"+(f.est?" est":"");E.age.textContent=api.sim?"SIMULATED":f.est?`ESTIMATED · last fix ${age<90?Math.round(age)+" s":Math.round(age/60)+" min"} ago`:`LIVE · ${Math.round(age)} s`;
  const spd=f.ias??(f.tas?f.tas*.7:f.gs),alt=f.ground?(groundY/FT):(f.alt||0),hdg=f.hdg??f.trk;
  E.att.setAttribute("transform",`translate(160,100) rotate(${-S.roll.toFixed(1)}) translate(0,${(S.pitch*4).toFixed(1)})`);E.rptr.setAttribute("transform",`rotate(${-S.roll.toFixed(1)})`);E.fpv.setAttribute("transform",`translate(0,${((S.pitch-(S.gam||0))*4).toFixed(1)})`);
  E.spd.innerHTML=tape(spd,10,20,13,62,"end");E.spdv.textContent=Math.round(spd);E.spdk.textContent=f.ias!=null?"IAS":"GS";E.alt.innerHTML=tape(alt,100,500,13,252,"start",s=>s>=1e3?(s/1e3).toFixed(s%1e3?1:0)+"k":s);E.altv.textContent=Math.round(alt/10)*10;
  E.sel.textContent=raw&&raw.mcp?String(raw.mcp):"";const vs=f.ground?0:(f.vs||0),vy=cl(-vs/6000*58,-58,58);E.vsn.setAttribute("y2",vy.toFixed(1));E.vsv.textContent=Math.abs(vs)>=100?(vs>0?"+":"")+Math.round(vs/50)*50:"";
  let hh="";const hb=Math.round(hdg/5)*5;for(let i=-20;i<=20;i++){const s=hb+i*5,x=160+(s-hdg)*3.2;if(x<70||x>250)continue;const big=s%10===0;hh+=`<line x1="${x}" y1="196" x2="${x}" y2="${big?204:200}" stroke="#fff"/>`;if(s%30===0)hh+=`<text x="${x}" y="218" text-anchor="middle" fill="#fff" font-size="11">${String(((s%360)+360)%360/10|0).padStart(2,"0")}</text>`}
  const tx=160+(((f.trk-hdg+540)%360)-180)*3.2;hh+=`<path d="M${tx} 197l4 5-4 5-4-5z" fill="none" stroke="#ff4fd8" stroke-width="1.5"/>`;E.hdg.innerHTML=hh;E.hdgv.textContent=String(Math.round(hdg)%360).padStart(3,"0");
  E2.cS.textContent=Math.round(spd);E2.cSk.textContent=f.ias!=null?"IAS KT":"GS KT";E2.cA.textContent=(Math.round(alt/10)*10).toLocaleString("en-US");E2.cV.textContent=Math.abs(vs)>=50?(vs>0?"+":"−")+Math.abs(Math.round(vs/10)*10).toLocaleString("en-US"):"0";E2.cH.textContent=String(Math.round(hdg)%360).padStart(3,"0")+"°";E2.matt.setAttribute("transform",`rotate(${(-S.roll).toFixed(1)}) translate(0,${(S.pitch*1.6).toFixed(1)})`);
  E.gs.textContent=`GS ${Math.round(f.gs)}  TAS ${f.tas!=null?Math.round(f.tas):"--"}`;E.mach.textContent=f.mach!=null?"M ."+String(Math.round(f.mach*1000)).padStart(3,"0").slice(0,3):"";
  E.fma.textContent=st.t.toUpperCase();E.cfg.textContent=`GEAR ${gearK>.5?"DN":"UP"}${!f.ground&&S.agl<2400?"  FLAPS "+(S.agl<600?"FULL":"2"):""}`;E.oat.textContent=f.oat!=null?`OAT ${f.oat}°C`:"";E.wnd.textContent=f.ws!=null&&f.wd!=null?`WIND ${String(Math.round(f.wd)).padStart(3,"0")}/${Math.round(f.ws)}`:"";E.cfg2.textContent=f.ground?"":`AGL ${Math.round(S.agl/FT).toLocaleString("en-US")} ft`;
  const ws=f.ws!=null?f.ws:null,wd=f.wd;let dist="",eta="";if(route){const d=api.geo.dist(f.lat,f.lon,route.d.lat,route.d.lon);dist=Math.round(d/1852).toLocaleString("en-US")+" nm";if(!f.ground&&f.gs>80){const tm=Date.now()+d/(f.gs*KT)*1e3*1.04+(d>200e3?6e5:0);eta=DWX.off===28800?`${fmtT(tm,28800)} SGT`:`${fmtT(tm,DWX.off)} ${DWX.tz||"local"} · ${fmtT(tm,28800)} SGT`}}
  mapEta=eta;const lt=WX.off!=null?fmtT(Date.now(),WX.off)+" "+(WX.tz||""):"";const wxd=WX.ok?wxText(WX.code)+(WX.cover>.05?` · ${Math.round(WX.cover*100)}% cloud`:""):"Weather loading";
  E.info.innerHTML=`${APT&&aptNear&&f.ground?`<div><span>Airport</span><b>${esc(apName())}</b></div>`:""}<div><span>Stage</span><b>${esc(st.t)}</b></div>${gMode?`<div><span>Stand</span><b>illustrative</b></div>`:""}${route?`<div><span>To go</span><b>${dist}</b></div><div><span>ETA</span><b>${eta||"—"}</b></div>`:`<div><span>Route</span><b>unknown</b></div>`}
  <div class="f3-x"><span>OAT</span><b>${f.oat!=null?f.oat+"°C":"—"}</b></div><div class="f3-x"><span>Wind</span><b>${ws!=null?`<i class="f3-wind" style="transform:rotate(${((wd-hdg+180)%360+360)%360}deg)">↑</i> ${Math.round(wd)}° / ${Math.round(ws)} kt`:"—"}</b></div>
  <div class="f3-x"><span>Local</span><b>${lt||"—"}</b></div><div><span>Weather</span><b>${esc(wxd)}</b></div>${f.sq?`<div class="f3-sq"><span>Squawk</span><b>${esc(f.sq)}</b></div>`:""}${fs.err?`<div class="warn">${fs.err==="busy"?"Live feed busy, position estimated":"Live feed unreachable, position estimated"}</div>`:""}`}
 function apName(){const n=String(APT.name||"").replace(/ International| Airport|\(.*\)/g,"").trim();return(APT.iata?APT.iata+" · ":"")+(n||APT.icao)}
function wxText(c){return c>=95?"Thunderstorm":c>=80?"Showers":c>=71?"Snow":c>=61?"Rain":c>=51?"Drizzle":c>=45?"Fog":c>=3?"Overcast":c>=2?"Partly cloudy":c>=1?"Mostly clear":"Clear"}
 function esc(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
 function lostMsg(){const m=document.createElement("div");m.className="f3-pill";m.textContent="The 3D view was paused by the browser. Go back and open the flight again.";wrap.appendChild(m)}
 function size(){const w=wrap.clientWidth||1,h=wrap.clientHeight||1;ren.setSize(w,h,false);cam.aspect=w/h;if(h>w*1.15)cam.setViewOffset(w,h,0,Math.round(h*(gMode?.02:full?.15:.05)),w,h);else cam.clearViewOffset();cam.updateProjectionMatrix();if(comp){comp.setPixelRatio(pr);comp.setSize(w,h)}}
 const ro=new ResizeObserver(size);ro.observe(wrap);size();
 function frame(t){if(dead)return;raf=requestAnimationFrame(frame);if(document.visibilityState!=="visible")return;step(t)}
 raf=requestAnimationFrame(frame);syncCine();
 return{wake(){if(!raf&&!dead)raf=requestAnimationFrame(frame)},
  destroy(){dead=true;nImg.clear();clearTimeout(hintT);try{if(APT){clearGate();APT.dispose();APT=null}}catch(e){}kHint.remove();cancelAnimationFrame(raf);raf=0;ro.disconnect();document.removeEventListener("keydown",onKey);document.body.classList.remove("f-cine","f-cine-idle");
   for(const[k,t]of[...tiles])dropTile(k,t);scene.traverse(o=>{if(o.geometry)o.geometry.dispose();const m=o.material;if(m){(Array.isArray(m)?m:[m]).forEach(m=>{for(const k in m){const v=m[k];if(v&&v.isTexture)v.dispose()}m.dispose()})}});
   try{envRT&&envRT.dispose();pmrem.dispose();comp&&comp.dispose&&comp.dispose();ren.dispose();ren.forceContextLoss()}catch(e){}cv.remove();ui.remove();backB.remove();kCtl.remove();kLb.remove();loadPill.remove();wrap.classList.remove("cine")},
  _dbg:{apt:()=>APT,gate:()=>gMode,gst:()=>gst,comp:()=>!!comp,S,G,WX,tm:tiles,nightK:()=>nightK,cam:c=>c?setCam(c):CAM,tiles:()=>tiles.size,loadQ:()=>loadQ,ren}}}
function injectCSS(){if(document.getElementById("f3Css"))return;const s=document.createElement("style");s.id="f3Css";s.textContent=`
.f3-cv{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none}
.f3-ui{position:absolute;inset:0;pointer-events:none;background:linear-gradient(rgba(0,0,0,.42),rgba(0,0,0,0) 150px);font-family:Inter,system-ui,sans-serif;color:#e8f2fc;transition:opacity .6s ease}
.f3-ui>*{pointer-events:auto}
.f3-back{position:absolute;left:max(10px,env(safe-area-inset-left,0px));top:10px;z-index:5;transition:opacity .5s ease}.f3-back.ghost{opacity:.18}
.f3-ttl{position:absolute;left:max(10px,env(safe-area-inset-left,0px));top:58px;max-width:min(62vw,520px);pointer-events:none;text-shadow:0 1px 3px rgba(0,0,0,.85)}
.f3-cs{font:700 20px/1.1 "Barlow Condensed",Inter,sans-serif;letter-spacing:.04em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.f3-sub{font:500 12px/1.4 Inter,sans-serif;color:#c4d6e8}
.f3-age{position:absolute;right:max(10px,env(safe-area-inset-right,0px));top:14px;font:700 10.5px "JetBrains Mono",monospace;letter-spacing:.1em;padding:5px 9px;border-radius:7px;background:#38e07b;color:#04140a;pointer-events:none}
.f3-age.est{background:#ffb020;color:#241500}
.f3-info{position:absolute;right:max(10px,env(safe-area-inset-right,0px));top:46px;width:min(300px,46vw);padding:10px 12px;border-radius:14px;background:rgba(2,6,12,.66);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);font:500 12px/1.35 "JetBrains Mono",monospace;pointer-events:none}
.f3-info div{display:flex;justify-content:space-between;gap:10px;padding:2px 0}.f3-info span{color:#8fa6bd}.f3-info b{font-weight:600;text-align:right;color:#f0f7ff}.f3-info .warn{color:#ffb020}
.f3-wind{display:inline-block;font-style:normal;color:#3ee0ff}
.f3-pfd{position:absolute;left:50%;bottom:calc(12px + env(safe-area-inset-bottom,0px));width:min(420px,94vw);transform:translateX(-50%);font-family:"JetBrains Mono",ui-monospace,monospace;pointer-events:none;filter:drop-shadow(0 4px 14px rgba(0,0,0,.5))}
@media (min-width:900px){.f3-pfd{left:max(16px,env(safe-area-inset-left,0px));transform:none;width:400px;bottom:16px}}
.f3-cred{position:absolute;right:max(8px,env(safe-area-inset-right,0px));bottom:calc(4px + env(safe-area-inset-bottom,0px));max-width:56vw;font-size:9px;line-height:1.3;color:rgba(230,240,250,.6);text-align:right;pointer-events:none;text-shadow:0 1px 2px #000}
@media (max-width:600px){.f3-cred{max-width:96vw;font-size:8px;bottom:calc(1px + env(safe-area-inset-bottom,0px))}.f3-pfd{width:min(330px,88vw);bottom:calc(16px + env(safe-area-inset-bottom,0px))}.f3-sq,.f3-x{display:none!important}}
@media (max-width:600px){.f3-info{top:auto;bottom:calc(22px + min(330px,88vw)*.7375 + env(safe-area-inset-bottom,0px));right:auto;left:50%;transform:translateX(-50%);width:min(330px,88vw);display:grid;grid-template-columns:1fr 1fr;column-gap:12px;font-size:11px;padding:8px 10px}.f3-info div{min-width:0}.f3-info b{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.f3-ttl{top:56px;max-width:70vw}}
.f3-pill{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);padding:10px 16px;border-radius:20px;background:rgba(2,6,12,.78);color:#cfeeff;font:600 13px Inter,sans-serif;z-index:4}
.f3-cam{position:absolute;right:max(10px,env(safe-area-inset-right,0px));top:62%;transform:translateY(-50%);display:flex;flex-direction:column;align-items:flex-end;gap:8px;z-index:5;transition:opacity .5s ease}
@media (max-width:600px){.f3-cam{top:38%}}
.f3-cam.ghost{opacity:.18}.f3-cam.ghost:hover,.f3-cam.ghost:focus-within{opacity:1}
.f3-cb{min-height:44px;display:flex;align-items:center;gap:8px;padding:0 12px;border-radius:22px;border:1.5px solid rgba(255,255,255,.25);background:rgba(4,10,20,.75);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);color:#eaf6ff;font:600 13px Inter,sans-serif;cursor:pointer;box-shadow:0 3px 10px rgba(0,0,0,.4)}
.f3-cb svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.8}.f3-cb em{font-style:normal}
.f3-cam.open .f3-cb{background:#3ee0ff;color:#04121c;border-color:#3ee0ff}
.f3-cb:focus-visible,.f3-cm button:focus-visible,.f3-back:focus-visible{outline:2px solid #ffd23a;outline-offset:2px}
.f3-cm{display:flex;flex-direction:column;gap:6px;opacity:0;visibility:hidden;transform:translateY(-6px);transition:opacity .2s ease,transform .2s ease,visibility 0s linear .2s}
.f3-cam.open .f3-cm{opacity:1;visibility:visible;transform:none;transition:opacity .2s ease,transform .2s ease}
.f3-cm button{min-height:44px;min-width:128px;display:flex;align-items:center;gap:10px;padding:0 14px 0 10px;border-radius:22px;border:1.5px solid rgba(255,255,255,.22);background:rgba(4,10,20,.8);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);color:#e9f4fc;font:600 14px Inter,sans-serif;cursor:pointer;text-align:left}
.f3-cm kbd{font:600 11px "JetBrains Mono",monospace;width:22px;height:22px;border-radius:7px;display:grid;place-items:center;background:rgba(255,255,255,.12);color:#c9d9ee}
.f3-cm button[aria-pressed=true]{background:rgba(62,224,255,.92);border-color:#3ee0ff;color:#04121c}.f3-cm button[aria-pressed=true] kbd{background:rgba(0,0,0,.2);color:#04121c}
@media (hover:none){.f3-cm kbd{display:none}.f3-cm button{padding-left:16px}}
.f3-lb{position:absolute;inset:0;pointer-events:none;z-index:3}.f3-lb i{position:absolute;left:0;right:0;height:9vh;background:#000;transition:transform .7s ease}.f3-lb i:first-child{top:0;transform:translateY(-100%)}.f3-lb i:last-child{bottom:0;transform:translateY(100%)}
.fl-wrap.cine .f3-lb i{transform:none}
.f3-chip{display:none;margin-top:7px;font:700 11px "JetBrains Mono",monospace;letter-spacing:.12em;padding:5px 9px;border-radius:7px;background:#ffb020;color:#241500;width:max-content;text-shadow:none}.f3-chip.on{display:block}
.f3-hint{position:absolute;left:50%;top:40%;transform:translate(-50%,-50%);padding:9px 14px;border-radius:18px;background:rgba(2,6,12,.72);color:#e6f3ff;font:600 13px Inter,sans-serif;pointer-events:none;opacity:0;transition:opacity .4s ease;z-index:4;white-space:nowrap}.f3-hint.on{opacity:1}
.fl-wrap.f3-atgate .f3-pfd{display:none}
.fl-wrap.f3-atgate .f3-ui,.fl-wrap.f3-atgate .f3-cam,.fl-wrap.f3-atgate .f3-back{transition:opacity .3s ease}
.fl-wrap.gorb .f3-ui,.fl-wrap.gorb .f3-cam,.fl-wrap.gorb .f3-back,.fl-wrap.gorb .f3-hint{opacity:0!important;pointer-events:none}
.fl-wrap.f3-atgate .f3-cv{cursor:grab}.fl-wrap.gorb .f3-cv{cursor:grabbing}
@media (max-width:600px){.fl-wrap.f3-atgate .f3-info{bottom:calc(22px + env(safe-area-inset-bottom,0px))}.f3-hint{white-space:normal;width:78vw;text-align:center}}
.f3-strip{display:none}
.f3-map{position:absolute;right:max(16px,env(safe-area-inset-right,0px));bottom:30px;width:300px;height:210px;border-radius:16px;background:rgba(2,8,16,.72);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);border:1px solid rgba(120,200,255,.18);box-shadow:0 6px 20px rgba(0,0,0,.45);overflow:hidden;cursor:pointer;transition:width .35s ease,height .35s ease;display:flex;flex-direction:column}
.f3-map canvas{flex:1;width:100%;min-height:0;display:block}
.f3-mapb{display:flex;align-items:center;gap:8px;padding:5px 10px 7px;font:700 10.5px "JetBrains Mono",monospace;color:#eaf6ff}.f3-mo{color:#3ee0ff}.f3-md{color:#ff9df0}
.f3-mbar{flex:1;height:4px;border-radius:2px;background:rgba(255,255,255,.14);overflow:hidden;display:block}.f3-mbar u{display:block;height:100%;width:0;background:linear-gradient(90deg,#3ee0ff,#ffd23a);border-radius:2px}
.f3-mapx{display:none;padding:0 10px 9px;font:600 11px "JetBrains Mono",monospace;color:#cfe3f5}
.fl-wrap.f3-mapbig .f3-map{width:min(560px,60vw);height:min(400px,62vh)}.fl-wrap.f3-mapbig .f3-mapx{display:block}
.f3-map:focus-visible,.f3-hudb:focus-visible,.f3-cred:focus-visible{outline:2px solid #ffd23a;outline-offset:2px}
@media (max-width:640px),(max-height:520px){
 .f3-ui{background:linear-gradient(rgba(0,0,0,.5),rgba(0,0,0,0) 80px)}
 .f3-back{top:8px;min-height:34px;padding:0 11px;font-size:13px}
 .f3-ttl{top:7px;left:calc(max(10px,env(safe-area-inset-left,0px)) + 92px);max-width:calc(100% - 200px)}
 .f3-cs{font-size:15.5px}.f3-sub{font-size:10.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
 .f3-chip{margin-top:3px;font-size:9px;padding:3px 6px;letter-spacing:.1em}
 .f3-age{top:9px;font-size:9px;padding:4px 7px}
 .f3-map{top:38px;bottom:auto;right:8px;width:118px;height:96px;border-radius:13px}
 .f3-mapb{padding:3px 7px 5px;gap:5px;font-size:8.5px}
 .fl-wrap.f3-mapbig .f3-map{left:8px;right:8px;width:auto;height:min(52vh,440px)}.fl-wrap.f3-mapbig .f3-mapb{font-size:11px;padding:5px 12px 6px}
 .f3-strip{display:flex;position:absolute;left:8px;right:8px;bottom:calc(16px + env(safe-area-inset-bottom,0px));height:50px;align-items:center;gap:6px;padding:0 6px 0 4px;border-radius:16px;background:rgba(2,6,12,.6);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);border:1px solid rgba(255,255,255,.08);max-width:520px;margin:0 auto}
 .f3-mini{width:42px;height:42px;flex:none}
 .f3-chips{flex:1;display:grid;grid-template-columns:1fr 1.3fr 1fr .9fr;gap:2px;min-width:0}
 .f3-chips div{display:flex;flex-direction:column;align-items:center;min-width:0;line-height:1.15}
 .f3-chips span{font:600 8px Inter,sans-serif;letter-spacing:.08em;color:#8fa6bd;white-space:nowrap}
 .f3-chips b{font:600 14px "JetBrains Mono",monospace;color:#f0f7ff;white-space:nowrap}
 .f3-hudb{flex:none;height:34px;padding:0 9px;border-radius:11px;border:1.5px solid rgba(255,255,255,.24);background:rgba(255,255,255,.06);color:#cfe3f5;font:700 10.5px "JetBrains Mono",monospace;letter-spacing:.08em;cursor:pointer}
 .f3-hudb[aria-pressed=true]{background:#3ee0ff;color:#04121c;border-color:#3ee0ff}
 .f3-pfd{display:none}
 .fl-wrap.f3-full .f3-pfd{display:block;left:50%;transform:translateX(-50%);width:min(300px,80vw);bottom:calc(74px + env(safe-area-inset-bottom,0px))}
 .f3-info{display:none!important}
 .fl-wrap.f3-atgate .f3-info{display:grid!important;top:auto;left:8px;right:8px;transform:none;width:auto;bottom:calc(16px + env(safe-area-inset-bottom,0px));grid-template-columns:1fr 1fr;column-gap:10px;font-size:10.5px;padding:7px 10px}
 .fl-wrap.f3-atgate .f3-strip{display:none}
 .f3-cred{left:8px;right:8px;max-width:none;bottom:calc(2px + env(safe-area-inset-bottom,0px));font-size:7.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;pointer-events:auto;text-align:center;cursor:pointer}
 .f3-cred.open{white-space:normal;background:rgba(2,6,12,.88);padding:6px 8px;border-radius:8px;z-index:6}
 .f3-cam{top:52%}.f3-cb{min-height:40px;padding:0 10px}.f3-cb em{display:none}
 .f3-hint{top:46%}
}
.fl-wrap.cine .f3-ui{opacity:0}.fl-wrap.cine .f3-ui>*{pointer-events:none}
@media (prefers-reduced-motion:reduce){.f3-ui,.f3-lb i,.f3-cam{transition:none}}
`;document.head.appendChild(s)}
