/* Flights tab: 3 live flights picked once a day (SGT date), each viewable as a live 3D flight (flights3d.js) with sim-style instruments.
   Data (all public, no keys):
   - Live positions: adsb.lol API (ODbL 1.0, https://www.adsb.lol). adsb.lol sends no CORS header, so the browser reaches it through FEED (see below).
   - Routes: adsbdb.com (CORS *). Weather / ground elevation / local time zone: Open-Meteo (CORS *).
   Storage: one NEW key "dash-flights-v1" = {v,day,picks:[...],at}. Nothing else is read or written. Live API responses are never cached.
   Debug: ?fsim=takeoff|climb|cruise|descent|landing|taxi|night|gate|gatenight|pushback (synthetic flights, labelled SIMULATED), ?rq=lite|full (3D tier), ?f3d=0 (force 2D fallback). */
const KEY="dash-flights-v1",Q=new URLSearchParams(location.search),SIM=Q.get("fsim");
/* FEED: base URL that serves adsb.lol's /v2/* JSON with CORS. Swap this line for a relay you control. ?ffeed= is accepted only for localhost (dev). */
const FEED_DEFAULT="https://proxy.cors.dev/https://api.adsb.lol";
const FEED=(()=>{const f=Q.get("ffeed");return f&&/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(f)?f.replace(/\/$/,""):FEED_DEFAULT})();
const D2R=Math.PI/180,RE=6371008.8,KT=0.514444,FT=0.3048,cl=(v,a,b)=>v<a?a:v>b?b:v;
const TYPES="A388,B748,B744,A35K,A359,B77W,B77L,B789,B78X,A346";
/* ultra-long-haul / famous scheduled flights (ICAO callsigns) */
const ULH={SIA21:1,SIA22:1,SIA23:1,SIA24:1,SIA31:1,SIA32:1,SIA37:1,SIA38:1,QFA1:2,QFA2:2,QFA9:1,QFA10:1,QFA7:1,QFA8:1,QFA11:1,QFA12:1,QFA3:1,QFA4:1,QTR920:1,QTR921:1,QTR908:1,QTR909:1,
 UAE448:2,UAE449:2,UAE450:1,UAE451:1,AIC173:3,AIC174:3,AIC175:3,AIC176:3,AIC179:3,AIC180:3,ANZ1:1,ANZ2:1,ANZ5:1,ANZ6:1,CPA840:3,CPA841:3,CPA846:1,CPA845:1,UAL1:1,UAL2:1,UAL101:1,UAL102:1,DAL295:1,DAL296:1,THT8:1,THT7:1};
const PAX_A388="UAE SIA QFA BAW DLH KAL ETD QTR ANA AAR CES",PAX_747="DLH KAL AIC CAL CPA ACA";
const AIRL={SIA:"Singapore Airlines",QFA:"Qantas",QTR:"Qatar Airways",UAE:"Emirates",AIC:"Air India",ANZ:"Air New Zealand",CPA:"Cathay Pacific",UAL:"United",AAL:"American",DAL:"Delta",BAW:"British Airways",DLH:"Lufthansa",KAL:"Korean Air",ETD:"Etihad",ANA:"ANA",AAR:"Asiana",JAL:"Japan Airlines",AFR:"Air France",KLM:"KLM",THT:"Air Tahiti Nui",EVA:"EVA Air",CAL:"China Airlines",CES:"China Eastern",GTI:"Atlas Air",CKS:"Kalitta Air",CLX:"Cargolux",UPS:"UPS",FDX:"FedEx",THY:"Turkish Airlines",ACA:"Air Canada",SAA:"South African",ETH:"Ethiopian",VIR:"Virgin Atlantic",SVA:"Saudia",MAS:"Malaysia Airlines",THA:"Thai",GIA:"Garuda",PAL:"Philippine Airlines",VOZ:"Virgin Australia",ABW:"AirBridgeCargo",CSN:"China Southern",CCA:"Air China",HVN:"Vietnam Airlines",TAP:"TAP Air Portugal",LAN:"LATAM",IBE:"Iberia",SWR:"Swiss",AUA:"Austrian",FIN:"Finnair",ELY:"El Al",OMA:"Oman Air",GFA:"Gulf Air",KQA:"Kenya Airways",EIN:"Aer Lingus",ICE:"Icelandair",JST:"Jetstar",SCO:"Scoot"};
const TNAME={A388:"Airbus A380-800",B748:"Boeing 747-8",B744:"Boeing 747-400",A35K:"Airbus A350-1000",A359:"Airbus A350-900",B77W:"Boeing 777-300ER",B77L:"Boeing 777-200LR/F",B772:"Boeing 777-200",B773:"Boeing 777-300",B789:"Boeing 787-9",B78X:"Boeing 787-10",B788:"Boeing 787-8",A346:"Airbus A340-600",A343:"Airbus A340-300",A333:"Airbus A330-300",A332:"Airbus A330-200",A339:"Airbus A330-900neo",A338:"Airbus A330-800neo",B738:"Boeing 737-800",B38M:"Boeing 737 MAX 8",B39M:"Boeing 737 MAX 9",A320:"Airbus A320",A20N:"Airbus A320neo",A321:"Airbus A321",A21N:"Airbus A321neo",A319:"Airbus A319"};
const $=(id,r=document)=>r.querySelector(id),esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export const geo={
 dist(a,b,c,d){const p1=a*D2R,p2=c*D2R,dp=p2-p1,dl=(d-b)*D2R,h=Math.sin(dp/2)**2+Math.cos(p1)*Math.cos(p2)*Math.sin(dl/2)**2;return 2*RE*Math.asin(Math.min(1,Math.sqrt(h)))},
 brg(a,b,c,d){const p1=a*D2R,p2=c*D2R,dl=(d-b)*D2R;return(Math.atan2(Math.sin(dl)*Math.cos(p2),Math.cos(p1)*Math.sin(p2)-Math.sin(p1)*Math.cos(p2)*Math.cos(dl))/D2R+360)%360},
 dest(lat,lon,brg,m){const d=m/RE,b=brg*D2R,p1=lat*D2R,l1=lon*D2R,p2=Math.asin(Math.sin(p1)*Math.cos(d)+Math.cos(p1)*Math.sin(d)*Math.cos(b)),l2=l1+Math.atan2(Math.sin(b)*Math.sin(d)*Math.cos(p1),Math.cos(d)-Math.sin(p1)*Math.sin(p2));return[p2/D2R,((l2/D2R+540)%360)-180]},
 /* cross-track distance (m) of point p from great circle a->b */
 xtrack(a,b,p){const d13=geo.dist(a[0],a[1],p[0],p[1])/RE,t13=geo.brg(a[0],a[1],p[0],p[1])*D2R,t12=geo.brg(a[0],a[1],b[0],b[1])*D2R;return Math.abs(Math.asin(Math.sin(d13)*Math.sin(t13-t12)))*RE},
 gc(a,b,n){const out=[],d=geo.dist(a[0],a[1],b[0],b[1]),br0=geo.brg(a[0],a[1],b[0],b[1]);if(d<1)return[a,b];const p1=a[0]*D2R,l1=a[1]*D2R,p2=b[0]*D2R,l2=b[1]*D2R,D=d/RE;
  for(let i=0;i<=n;i++){const f=i/n,A=Math.sin((1-f)*D)/Math.sin(D),B=Math.sin(f*D)/Math.sin(D),x=A*Math.cos(p1)*Math.cos(l1)+B*Math.cos(p2)*Math.cos(l2),y=A*Math.cos(p1)*Math.sin(l1)+B*Math.cos(p2)*Math.sin(l2),z=A*Math.sin(p1)+B*Math.sin(p2);out.push([Math.atan2(z,Math.hypot(x,y))/D2R,Math.atan2(y,x)/D2R])}return out}
};
/* sun position (altitude/azimuth, radians; azimuth clockwise from north) for any place */
export function sunPos(ms,lat,lon){const n=(ms-946728000000)/864e5,L=(280.46+.9856474*n)%360,g=(357.528+.9856003*n)*D2R,lam=(L+1.915*Math.sin(g)+.02*Math.sin(2*g))*D2R,eps=(23.439-4e-7*n)*D2R;
 const ra=Math.atan2(Math.cos(eps)*Math.sin(lam),Math.cos(lam)),dec=Math.asin(Math.sin(eps)*Math.sin(lam)),gmst=(18.697374558+24.06570982441908*n)%24,ha=((gmst*15+lon)*D2R-ra),la=lat*D2R;
 const alt=Math.asin(Math.sin(la)*Math.sin(dec)+Math.cos(la)*Math.cos(dec)*Math.cos(ha)),az=Math.atan2(-Math.sin(ha),Math.tan(dec)*Math.cos(la)-Math.sin(la)*Math.cos(ha));return{alt,az:(az+2*Math.PI)%(2*Math.PI)}}
const sgtDay=(ms=Date.now())=>new Date(ms+8*36e5).toISOString().slice(0,10);
async function getJ(url,ms=12000){const c=new AbortController(),t=setTimeout(()=>c.abort(),ms);try{const r=await fetch(url,{cache:"no-store",signal:c.signal,credentials:"omit",referrerPolicy:"no-referrer"});if(r.status===429){const e=new Error("rate");e.rate=+(r.headers.get("Retry-After")||15);throw e}if(!r.ok)throw new Error("HTTP "+r.status);return await r.json()}finally{clearTimeout(t)}}
let blockedUntil=0;
async function feed(path){if(SIM)return null;if(Date.now()<blockedUntil){const e=new Error("rate");e.rate=1;throw e}try{return await getJ(FEED+path)}catch(e){if(e.rate)blockedUntil=Date.now()+Math.min(600,Math.max(12,e.rate))*1e3;throw e}}
/* readsb aircraft record -> fix */
export function norm(a,now){const g=a.alt_baro==="ground";let lat=a.lat,lon=a.lon,age=a.seen_pos;if(lat==null&&a.lastPosition){lat=a.lastPosition.lat;lon=a.lastPosition.lon;age=a.lastPosition.seen_pos}if(lat==null)return null;
 return{hex:a.hex,cs:(a.flight||"").trim(),reg:a.r||"",type:a.t||"",desc:a.desc||"",ground:g,alt:g?null:(typeof a.alt_baro==="number"?a.alt_baro:a.alt_geom??null),altG:a.alt_geom??null,gs:a.gs??0,ias:a.ias??null,tas:a.tas??null,mach:a.mach??null,
  trk:a.track??a.true_heading??a.mag_heading??0,trkRate:a.track_rate??null,roll:a.roll??null,hdg:a.true_heading??null,vs:a.baro_rate??a.geom_rate??0,wd:a.wd??null,ws:a.ws??null,oat:a.oat??null,qnh:a.nav_qnh??null,mcp:a.nav_altitude_mcp??null,
  lat,lon,t:now-(age||0)*1e3,cat:a.category||"",sq:a.squawk||"",emerg:a.emergency&&a.emergency!=="none"?a.emergency:""}}
/* dead reckoning: fix -> predicted fix at time t (ms). est=true once the newest real position is older than 45 s */
export function predict(f,t){let dt=(t-f.t)/1e3;if(dt<0)dt=0;dt=Math.min(dt,1800);const o={...f,est:dt>45,age:dt};if(f.ground&&f.gs<3)return o;if(f.ground)dt=Math.min(dt,60);else if(f.alt!=null&&f.alt<5000)dt=Math.min(dt,180);/* a low, silent aircraft has most likely landed *//* never dead-reckon a taxiing aircraft across the field */
 const rate=f.trkRate||0,turnT=Math.min(dt,25),trk=f.trk+rate*turnT,m=f.gs*KT;let lat=f.lat,lon=f.lon;
 if(Math.abs(rate)>.05&&turnT>0){const n=Math.ceil(turnT/2),h=turnT/n;for(let i=0;i<n;i++){[lat,lon]=geo.dest(lat,lon,f.trk+rate*(i+.5)*h,m*h)}if(dt>turnT)[lat,lon]=geo.dest(lat,lon,trk,m*(dt-turnT))}else[lat,lon]=geo.dest(lat,lon,trk,m*dt);
 o.lat=lat;o.lon=lon;o.trk=(trk+360)%360;if(f.alt!=null){const vt=Math.min(dt,90);let a=f.alt+f.vs*vt/60;if(f.mcp!=null&&Math.abs(f.vs)>200&&((f.vs>0&&a>f.mcp&&f.alt<=f.mcp+50)||(f.vs<0&&a<f.mcp&&f.alt>=f.mcp-50)))a=f.mcp;o.alt=Math.max(-1000,a);if(dt>90)o.vs=f.vs*.0}return o}
/* flight stage from live data + route */
export function stage(f,r){if(!f)return{k:"unknown",t:"No signal"};const toD=r&&r.d?geo.dist(f.lat,f.lon,r.d.lat,r.d.lon):null,frO=r&&r.o?geo.dist(f.lat,f.lon,r.o.lat,r.o.lon):null;
 /* no fix for 10+ min after landing (or last seen low near the destination): the flight is over, it's at the gate */
 if((f.age||0)>600&&(f.ground||((f.alt||0)<5000&&toD!=null&&toD<40e3)))return{k:"landed",t:"At gate",done:1};
 if(f.ground){const push=f.gs>.5&&f.gs<7&&f.hdg!=null&&Math.abs(((f.trk-f.hdg+540)%360)-180)>120;if(push)return{k:"taxi",t:"Pushback"};
  if(toD!=null&&toD<15e3&&(frO==null||frO>15e3))return f.gs>45?{k:"landing",t:"Landing roll"}:f.gs>3?{k:"taxi",t:"Taxiing to gate"}:{k:"landed",t:"At gate"};
  return f.gs>45?{k:"takeoff",t:"Taking off"}:f.gs>3?{k:"taxi",t:"Taxiing"}:{k:"gate",t:"At gate · boarding"}}
 const a=f.alt||0,vs=f.vs||0;
 if(toD!=null&&toD<90e3&&a<9000&&vs<=200){const min=Math.max(1,Math.round(toD/(Math.max(120,f.gs)*KT)/60));return{k:"landing",t:"Landing in "+min+" min",min}}
 if(a<2500&&vs>300&&(frO==null||frO<25e3))return{k:"takeoff",t:"Taking off"};
 if(vs>400)return{k:"climb",t:"Climbing"};if(vs<-400)return{k:"descent",t:"Descending"};
 return a>18000?{k:"cruise",t:"Cruising"}:{k:"level",t:"Level flight"}}
export const typeName=t=>TNAME[t]||t||"Unknown type";
const airlineOf=(cs,route)=>route&&route.airline&&route.airline.name||AIRL[(cs||"").slice(0,3)]||"";
const FRT=/^(GTI|CKS|CLX|UPS|FDX|ABW|BOX|NCA|PAC|CAO|CSS|SQC|KZR|MPH|ATN|ABX|GEC|TAY|CPA3|ETH7|QTR8|UAE9|KAL8|CAL5|SIA7)/;
function score(f){const cs=f.cs,al=cs.slice(0,3);let s=0,why="";
 if(ULH[cs]){s=10+ULH[cs];why=ULH[cs]===3?"Polar ultra-long-haul":"One of the world's longest flights"}
 else if(f.type==="A388"&&PAX_A388.includes(al)&&!FRT.test(cs)){s=6;why="Airbus A380 superjumbo"}
 else if((f.type==="B748"||f.type==="B744")&&PAX_747.includes(al)&&!FRT.test(cs)){s=6;why="Boeing 747, Queen of the Skies"}
 else if(f.type==="B748"||f.type==="B744"){s=3;why="747 freighter"}
 else{s=1+(f.type==="A35K"||f.type==="B78X"?.5:0);why=typeName(f.type)}
 if(Math.abs(f.lat)>66){s+=4;why=f.lat>0?"Crossing the Arctic":"Over the Antarctic Circle"}
 if(!/^[A-Z]{3}\d/.test(cs))s-=5;if(f.emerg)s-=20;return{s,why}}
function bucket(f){if(f.ground)return f.gs>3?"early":"x";const a=f.alt||0;if(a<18000&&f.vs>500)return"early";if(f.vs<-500&&a<30000)return"late";return a>25000?"cruise":"x"}
async function route(cs){try{const j=await getJ("https://api.adsbdb.com/v0/callsign/"+encodeURIComponent(cs),9000),r=j&&j.response&&j.response.flightroute;if(!r||!r.origin||!r.destination)return null;
 const ap=a=>({iata:a.iata_code,icao:a.icao_code,name:a.name,city:a.municipality,cc:a.country_iso_name,lat:+a.latitude,lon:+a.longitude,elev:+(a.elevation||0)*FT});
 return{o:ap(r.origin),d:ap(r.destination),airline:r.airline?{name:r.airline.name,iata:r.airline.iata,icao:r.airline.icao}:null,iata:r.callsign_iata||""}}catch(e){return null}}
/* route sanity: aircraft must be near the great circle between the two airports */
function routeOK(r,f){if(!r||!f)return false;const D=geo.dist(r.o.lat,r.o.lon,r.d.lat,r.d.lon),a=geo.dist(r.o.lat,r.o.lon,f.lat,f.lon),b=geo.dist(f.lat,f.lon,r.d.lat,r.d.lon);return a+b<D*1.25+300e3}
async function pickFlights(exclude=[],n=3,need=null){const j=await feed("/v2/type/"+TYPES),now=j&&j.now||Date.now();const all=(j&&j.ac||[]).map(a=>norm(a,now)).filter(f=>f&&f.cs&&!exclude.includes(f.hex)&&(f.ground?f.gs>3:true));
 const sc=all.map(f=>({f,...score(f),b:bucket(f)})).sort((a,b)=>b.s-a.s);const out=[],used=new Set(),al=new Set();
 const take=c=>{out.push(c);used.add(c.f.hex);al.add(c.f.cs.slice(0,3))};
 const order=need?[need]:["early","cruise","late"];
 for(const b of order){if(out.length>=n)break;const c=sc.find(c=>c.b===b&&!used.has(c.f.hex)&&!al.has(c.f.cs.slice(0,3))&&c.s>0);if(c)take(c)}
 for(const c of sc){if(out.length>=n)break;if(!used.has(c.f.hex)&&!al.has(c.f.cs.slice(0,3)))take(c)}
 const res=[];for(const c of out){let r=await route(c.f.cs);if(r&&!routeOK(r,c.f))r={...r,bad:1};let why=c.why;if(r&&!r.bad&&/longest|ultra/i.test(why)&&geo.dist(r.o.lat,r.o.lon,r.d.lat,r.d.lon)<8e6)why=typeName(c.f.type)+" long-haul";res.push({hex:c.f.hex,cs:c.f.cs,type:c.f.type,reg:c.f.reg,why,route:r,added:Date.now()})}return{picks:res,fixes:Object.fromEntries(out.map(c=>[c.f.hex,c.f]))}}
/* ---------- simulation (debug only, labelled SIMULATED) ---------- */
function simFlights(kind){const now=Date.now(),WSSS={iata:"SIN",icao:"WSSS",name:"Singapore Changi Airport",city:"Singapore",cc:"SG",lat:1.35019,lon:103.994,elev:7},
 LHR={iata:"LHR",icao:"EGLL",name:"London Heathrow Airport",city:"London",cc:"GB",lat:51.4706,lon:-.461941,elev:25},SYD={iata:"SYD",icao:"YSSY",name:"Sydney Kingsford Smith International Airport",city:"Sydney",cc:"AU",lat:-33.9461,lon:151.177,elev:6},
 JFK={iata:"JFK",icao:"KJFK",name:"John F Kennedy International Airport",city:"New York",cc:"US",lat:40.6398,lon:-73.7789,elev:4};
 const nightLon=(((1-new Date(now).getUTCHours()-new Date(now).getUTCMinutes()/60)*15+540)%360)-180;
 const mk=(k,cs,type,reg,o,d,f,why)=>({pick:{hex:"sim"+k,cs,type,reg,why:"SIMULATED · "+why,route:{o,d,airline:{name:AIRL[cs.slice(0,3)]},iata:""},added:now,sim:1},f:{hex:"sim"+k,cs,reg,type,ground:false,trkRate:0,roll:null,hdg:null,wd:null,ws:null,oat:null,qnh:1013,mcp:null,cat:"A5",sq:"",emerg:"",ias:null,tas:null,mach:null,altG:null,t:now,...f}});
 const rw=[1.3335,103.9808];/* Changi 02C threshold area, runway heading 020 */
 const S={takeoff:mk("to","SIA22","A359","9V-SGE",WSSS,{iata:"EWR",icao:"KEWR",name:"Newark Liberty International Airport",city:"Newark",cc:"US",lat:40.6925,lon:-74.1687,elev:5},{lat:rw[0]+.004,lon:rw[1]+.0015,alt:null,ground:true,gs:150,vs:0,trk:20},"takeoff from Changi"),
  climb:mk("cl","QFA1","A388","VH-OQA",WSSS,LHR,{lat:2.4,lon:103.2,alt:14500,gs:330,vs:2400,trk:325,oat:-12},"climbing out of Singapore"),
  cruise:mk("cr","SIA24","A359","9V-SGB",WSSS,JFK,{lat:24.5,lon:121.5,alt:39000,gs:520,vs:0,trk:38,ias:255,tas:492,mach:.85,oat:-56,wd:280,ws:62},"cruising over Taiwan"),
  descent:mk("de","UAE448","A388","A6-EUA",{iata:"DXB",icao:"OMDB",name:"Dubai International Airport",city:"Dubai",cc:"AE",lat:25.2528,lon:55.3644,elev:19},{iata:"AKL",icao:"NZAA",name:"Auckland International Airport",city:"Auckland",cc:"NZ",lat:-37.008,lon:174.792,elev:7},{lat:-36.2,lon:173.6,alt:21000,gs:400,vs:-1800,trk:135},"descending into Auckland"),
  landing:mk("ld","QFA2","A388","VH-OQB",LHR,WSSS,null,"final approach into Changi"),
  taxi:mk("tx","SIA21","A359","9V-SGA",{iata:"EWR",icao:"KEWR",name:"Newark Liberty International Airport",city:"Newark",cc:"US",lat:40.6925,lon:-74.1687,elev:5},WSSS,{lat:WSSS.lat,lon:WSSS.lon,ground:true,alt:null,gs:14,vs:0,trk:200,simtaxi:1},"taxiing to the gate at Changi"),
  gate:mk("gt","SIA317","A359","9V-SMF",LHR,WSSS,{lat:WSSS.lat,lon:WSSS.lon,ground:true,alt:null,gs:0,vs:0,trk:200},"parked at the gate in Singapore"),
  pushback:mk("pb","SIA22","A359","9V-SGE",WSSS,{iata:"EWR",icao:"KEWR",name:"Newark Liberty International Airport",city:"Newark",cc:"US",lat:40.6925,lon:-74.1687,elev:5},{lat:WSSS.lat,lon:WSSS.lon,ground:true,alt:null,gs:0,vs:0,trk:20,push:1},"pushback at Changi"),
  night:mk("nt","QTR920","A35K","A7-ANA",{iata:"DOH",icao:"OTHH",name:"Hamad International Airport",city:"Doha",cc:"QA",lat:25.2731,lon:51.6081,elev:4},{iata:"AKL",icao:"NZAA",name:"Auckland International Airport",city:"Auckland",cc:"NZ",lat:-37.008,lon:174.792,elev:7},{lat:-8,lon:nightLon,alt:37000,gs:505,vs:0,trk:120,mach:.85,oat:-52,ias:262,tas:485,wd:250,ws:40},"night cruise")};
 /* night at the gate: whichever of these airports is darkest right now */
 {const L=[JFK,LHR,SYD,{iata:"LAX",icao:"KLAX",name:"Los Angeles International Airport",city:"Los Angeles",cc:"US",lat:33.9425,lon:-118.408,elev:38},{iata:"HND",icao:"RJTT",name:"Tokyo Haneda Airport",city:"Tokyo",cc:"JP",lat:35.5523,lon:139.78,elev:11},{iata:"DXB",icao:"OMDB",name:"Dubai International Airport",city:"Dubai",cc:"AE",lat:25.2528,lon:55.3644,elev:19},WSSS];
  const ap=L.map(a=>[sunPos(now,a.lat,a.lon).alt,a]).sort((x,y)=>x[0]-y[0])[0][1];S.gatenight=mk("gn","SIA36","A359","9V-SGF",ap===WSSS?JFK:WSSS,ap,{lat:ap.lat,lon:ap.lon,ground:true,alt:null,gs:0,vs:0,trk:0},"night at the gate in "+ap.city)}
 /* landing: 3° glide onto Changi 02C from the south-west, 14 km out */
 {const d=14e3,[la,lo]=geo.dest(rw[0],rw[1],200,d);S.landing.f={...S.landing.f,lat:la,lon:lo,alt:Math.round(d*Math.tan(3*D2R)/FT)+22,gs:150,vs:-790,trk:20,ias:145,tas:150}}
 const ks=kind==="all"||!S[kind]?["takeoff","cruise","landing"]:[kind,...["cruise","landing","takeoff"].filter(x=>x!==kind)].slice(0,3);return ks.map(k=>S[k])}
/* simulated flights follow a scripted profile so takeoff/landing play out */
function simStep(f,dt){const g=f.ground;if(f.hex==="simto"){if(g){f.gs=Math.min(165,f.gs+3.2*dt);if(f.gs>=160){f.ground=false;f.alt=30;f.vs=2600}}else{f.vs=Math.min(3200,f.vs+50*dt);f.gs=Math.min(250,f.gs+1.5*dt)}}
 else if(f.hex==="simld"){if(!g){const a=f.alt-f.vs*-dt/60;f.alt=a;if(a<60){f.vs=-150}if(a<=25){f.ground=true;f.alt=null;f.vs=0}}else f.gs=Math.max(15,f.gs-4*dt)}
 else if(f.hex==="simcl"&&f.alt>36000){f.vs=0}
 const p=predict({...f,t:0},dt*1e3);f.lat=p.lat;f.lon=p.lon;if(!f.ground&&f.alt!=null&&f.hex!=="simld")f.alt=Math.max(30,f.alt+f.vs*dt/60);}
/* ---------- the tab ---------- */
export function mount(root,opt={}){const RM=!!opt.RM;let resumeHex=null,on=false,st=load(),fx={},trk={},wx={},busy=false,err="",view=null,g3=null,pollT=0,tickT=0,lastFeed=0,feedErr="",simT=0;
 injectCSS();root.innerHTML=`<div class="fl-list" id="flList"><div class="fl-hd"><div><div class="fl-k">Live flights · picked for ${esc(fmtDay())}</div><h2 class="fl-h">Three flights in the air right now</h2></div><button class="fl-rf" id="flRf" type="button" aria-label="Pick three new flights">New picks</button></div><div id="flCards" class="fl-cards" aria-live="polite"></div><div class="fl-foot" id="flFoot"></div></div><div class="fl-view" id="flView" hidden></div>`;
 const cardsEl=$("#flCards",root),footEl=$("#flFoot",root),viewEl=$("#flView",root),listEl=$("#flList",root);
 $("#flRf",root).onclick=()=>{if(!busy){st=null;save(null);ensurePicks(true)}};
 function fmtDay(){return new Date(Date.now()+8*36e5).toLocaleDateString("en-GB",{weekday:"short",day:"numeric",month:"short",timeZone:"UTC"})}
 function load(){try{const o=JSON.parse(localStorage.getItem(KEY)||"null");return o&&o.v===1&&Array.isArray(o.picks)?o:null}catch(e){return null}}
 function save(o){if(SIM)return;try{if(o)localStorage.setItem(KEY,JSON.stringify(o))}catch(e){}}
 async function ensurePicks(force){if(SIM){if(!st||!st.sim){const s=simFlights(SIM);st={v:1,day:sgtDay(),picks:s.map(x=>x.pick),sim:1};s.forEach(x=>{fx[x.f.hex]=x.f;trk[x.f.hex]=[[x.f.lat,x.f.lon,x.f.alt||0]]})}render();return}
  if(st&&st.day===sgtDay()&&st.picks.length&&!force){render();return}
  busy=true;err="";render();try{const r=await pickFlights();st={v:1,day:sgtDay(),picks:r.picks,at:Date.now()};Object.assign(fx,r.fixes);for(const h in r.fixes)trk[h]=[[r.fixes[h].lat,r.fixes[h].lon,r.fixes[h].alt||0]];save(st);lastFeed=Date.now()}catch(e){err=e.rate?"The live flight feed is busy. Trying again in a minute.":"Couldn't reach the live flight feed. Check your connection; trying again shortly."}busy=false;render()}
 async function poll(){if(!on)return;if(!st||!st.picks.length){if(!busy&&!SIM)ensurePicks(false);return}if(SIM){lastFeed=Date.now();render();return}const hexes=view?[view.hex]:st.picks.map(p=>p.hex);
  try{const j=await feed("/v2/hex/"+hexes.join(",")),now=j&&j.now||Date.now();feedErr="";lastFeed=Date.now();for(const a of j.ac||[]){const f=norm(a,now);if(!f)continue;const old=fx[f.hex];if(!old||f.t>=old.t){fx[f.hex]=f;const tr=trk[f.hex]||(trk[f.hex]=[]),l=tr[tr.length-1];if(!l||geo.dist(l[0],l[1],f.lat,f.lon)>300)tr.push([f.lat,f.lon,f.ground?0:(f.alt||0)]);if(tr.length>1500)tr.splice(0,tr.length-1500)}
   const p=st.picks.find(p=>p.hex===f.hex);if(p){if(f.ground&&f.gs<3){p.gateAt=p.gateAt||Date.now()}else p.gateAt=0;p.seenAt=Date.now()}}
   replaceStale()}catch(e){feedErr=e.rate?"busy":"offline"}render()}
 /* a flight that has been parked (or out of coverage after landing) for 2+ h (viewable "At gate" until then) hands its slot to a new live pick; the day's set refreshes at 00:00 SGT */
 let replacing=false;async function replaceStale(){if(replacing||SIM)return;const now=Date.now();const i=st.picks.findIndex(p=>{const f=fx[p.hex];if(p.hex===(view&&view.hex))return false;if(p.gateAt&&now-p.gateAt>120*6e4)return true;if(f&&now-f.t>120*6e4&&(f.ground||(f.alt||0)<3000))return true;return f&&now-f.t>4*36e5});
  if(i<0)return;replacing=true;try{const r=await pickFlights(st.picks.map(p=>p.hex),1);if(r.picks[0]){r.picks[0].why="New pick · "+r.picks[0].why;st.picks[i]=r.picks[0];Object.assign(fx,r.fixes);save(st)}}catch(e){}replacing=false}
 function curFix(h){const f=fx[h];return f?predict(f,Date.now()):null}
 function render(){if(!on&&!view)return;if(view)return;
  if(busy&&(!st||!st.picks.length)){cardsEl.innerHTML=`<div class="fl-empty"><span class="fl-spin" aria-hidden="true"></span>Scanning the sky for interesting flights…</div>`;return}
  if(!st||!st.picks.length){cardsEl.innerHTML=`<div class="fl-empty">${esc(err||"No flights yet.")}<br><button class="fl-rf" type="button" id="flRetry">Try again</button></div>`;const b=$("#flRetry",root);if(b)b.onclick=()=>ensurePicks(true);return}
  cardsEl.innerHTML=st.picks.map((p,i)=>card(p,i)).join("");cardsEl.querySelectorAll("[data-open]").forEach(b=>b.onclick=()=>open(b.dataset.open));
  const age=lastFeed?Math.round((Date.now()-lastFeed)/1e3):null;
  footEl.innerHTML=`<div>${feedErr==="busy"?"Live feed busy, positions are estimated for now. ":feedErr==="offline"?"Live feed unreachable, showing last known positions. ":""}${SIM?"<b>SIMULATED flights (debug mode).</b> ":""}Positions refresh every minute here and every 15 s while you watch a flight${age!=null?` · updated ${age}s ago`:""}. New picks every day at 00:00 SGT.</div><div class="fl-cred">Live positions: <a href="https://www.adsb.lol" target="_blank" rel="noopener">adsb.lol</a> (ODbL) · routes: <a href="https://www.adsbdb.com" target="_blank" rel="noopener">adsbdb</a> · weather: Open-Meteo · imagery: Sentinel-2 cloudless by EOX, NASA Black Marble · aircraft models: Flightradar24/FlightGear (GPL-2.0) · airports: OurAirports (public domain)</div>`}
 function card(p,i){const f=curFix(p.hex),r=p.route,sg=stage(f,r&&!r.bad?r:null),al=airlineOf(p.cs,r),o=r&&r.o,d=r&&r.d;
  let prog=null;if(f&&o&&d&&!r.bad){const a=geo.dist(o.lat,o.lon,f.lat,f.lon),b=geo.dist(f.lat,f.lon,d.lat,d.lon);prog=cl(a/(a+b),0,1)}
  const sp=f?sunPos(Date.now(),f.lat,f.lon).alt/D2R:0,dn=f?(sp>-6?(sp>0?"Daylight":"Twilight"):"Night"):"";
  const live=f?(f.est?`<span class="fl-est">ESTIMATED</span>`:`<span class="fl-live">LIVE</span>`):`<span class="fl-est">NO SIGNAL</span>`;
  return`<button class="fl-card s-${sg.k}" type="button" data-open="${esc(p.hex)}" aria-label="Watch ${esc(r&&r.iata||p.cs)} ${esc(al)}, ${esc(sg.t)}">
  <div class="fl-c1"><span class="fl-cs">${esc(r&&r.iata||p.cs)}</span><span class="fl-al">${esc(al)}${r&&r.iata?` · ${esc(p.cs)}`:""}</span>${live}</div>
  <div class="fl-rt"><div><b>${esc(o?o.iata||o.icao:"???")}</b><small>${esc(o?o.city:"Origin unknown")}</small></div><div class="fl-bar"><i style="width:${prog!=null?Math.round(prog*100):0}%"></i><svg viewBox="0 0 24 24" style="left:${prog!=null?Math.round(prog*100):0}%" aria-hidden="true"><path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z"/></svg></div><div class="fl-r"><b>${esc(d?d.iata||d.icao:"???")}</b><small>${esc(d?d.city:"Destination unknown")}</small></div></div>
  <div class="fl-c3"><span class="fl-stg">${esc(sg.t)}</span><span>${f?(f.ground?"On ground":`${fmtAlt(f.alt)}`):"—"}</span><span>${f?Math.round(f.gs)+" kt":"—"}</span><span>${esc(dn)}</span></div>
  <div class="fl-c4">${esc(typeName(p.type))}${p.reg?` · ${esc(p.reg)}`:""} · <em>${esc(p.why)}</em>${r&&r.bad?` · route unverified`:""}</div></button>`}
 function fmtAlt(a){return a==null?"—":a>=18000?"FL"+String(Math.round(a/100)).padStart(3,"0"):Math.round(a).toLocaleString("en-US")+" ft"}
 /* ---------- watching one flight ---------- */
 function open(hex){const p=st&&st.picks.find(p=>p.hex===hex);if(!p)return;root.scrollTop=0;view={hex,p};listEl.hidden=true;viewEl.hidden=false;root.classList.add("fl-watch");
  viewEl.innerHTML=`<div class="fl-wrap" id="flWrap"><div class="fl-load" id="flLoad"><span class="fl-spin"></span>Loading ${esc(typeName(p.type))}…</div></div>`;
  const wrap=$("#flWrap",viewEl);["touchstart","touchmove","touchend","pointerdown","pointermove","pointerup","wheel"].forEach(ev=>wrap.addEventListener(ev,e=>e.stopPropagation(),{passive:ev!=="wheel"}));
  const api={get:()=>{const f=fx[hex];return f?predict(f,Date.now()):null},raw:()=>fx[hex],pick:p,track:()=>trk[hex]||[],stage,typeName,airline:airlineOf(p.cs,p.route),sunPos,geo,back:close,RM,sim:!!SIM,feedState:()=>({err:feedErr,last:lastFeed})};
  const want3d=Q.get("f3d")!=="0"&&glOK();
  (want3d?import("./flights3d.js?v=50a").then(m=>m.create(wrap,api)).catch(e=>{console.warn("flights 3D off:",e&&e.message);return null}):Promise.resolve(null)).then(g=>{if(!view||view.hex!==hex){g&&g.destroy();return}
   if(!g){g=fallback2d(wrap,api)}g3=g;const l=$("#flLoad",viewEl);l&&l.remove()});
  clearInterval(pollT);pollT=setInterval(poll,15e3);poll()}
 function close(){if(g3){g3.destroy();g3=null}view=null;viewEl.innerHTML="";viewEl.hidden=true;listEl.hidden=false;root.classList.remove("fl-watch");clearInterval(pollT);if(on){pollT=setInterval(poll,60e3);render();poll()}}
 let glRes=null;function glOK(){if(glRes!==null)return glRes;try{const c=document.createElement("canvas"),g=window.WebGLRenderingContext&&(c.getContext("webgl2")||c.getContext("webgl"));glRes=!!g;const x=g&&g.getExtension("WEBGL_lose_context");if(x)x.loseContext()}catch(e){glRes=false}return glRes}
 function onKey(e){if(e.key==="Escape"&&view&&!e.defaultPrevented)close()}
 return{enter(){if(on)return;on=true;root.classList.add("act");ensurePicks(false).then(()=>{if(on&&resumeHex&&!view&&st&&st.picks.some(p=>p.hex===resumeHex))open(resumeHex);resumeHex=null;if(!view&&st&&Date.now()-(st.at||0)<1e4)render();else poll()});clearInterval(pollT);pollT=setInterval(poll,view?15e3:60e3);tickT=setInterval(()=>{if(SIM){const now=Date.now(),dt=simT?(now-simT)/1e3:0;simT=now;for(const h in fx){simStep(fx[h],dt);fx[h].t=now;const tr=trk[h],l=tr[tr.length-1];if(!l||geo.dist(l[0],l[1],fx[h].lat,fx[h].lon)>200)tr.push([fx[h].lat,fx[h].lon,fx[h].alt||0])}}if(!view)render();if(st&&!SIM&&st.day!==sgtDay()&&!busy)ensurePicks(true)},1e3);
   if(g3&&g3.wake)g3.wake();document.addEventListener("keydown",onKey)},
  leave(){if(!on)return;on=false;root.classList.remove("act");clearInterval(pollT);clearInterval(tickT);simT=0;resumeHex=view?view.hex:null;if(view)close();clearInterval(pollT);document.removeEventListener("keydown",onKey)},
  _dbg:{st:()=>st,fx:()=>fx,view:()=>view,g3:()=>g3,open,close}}}
/* ---------- 2D fallback (no WebGL): satellite tile map + route + instruments-lite ---------- */
function fallback2d(wrap,api){const cv=document.createElement("canvas");cv.className="fl-2d";cv.setAttribute("role","img");cv.setAttribute("aria-label","Map of the flight's route and current position");wrap.appendChild(cv);
 const hud=document.createElement("div");hud.className="fl-2dhud";wrap.appendChild(hud);const back=document.createElement("button");back.className="fl-back";back.type="button";back.textContent="‹ Flights";back.onclick=api.back;wrap.appendChild(back);
 const ctx=cv.getContext("2d"),imgs=new Map();let raf=0,dead=false,last=0;const Z=5;
 const tile=(z,x,y)=>{const k=z+"/"+x+"/"+y;let im=imgs.get(k);if(!im){im=new Image();im.crossOrigin="anonymous";im.src=`https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2023_3857/default/g/${z}/${y}/${x}.jpg`;imgs.set(k,im)}return im};
 const merc=(lat,lon,z)=>{const n=256*2**z,s=Math.sin(cl(lat,-85,85)*D2R);return[(lon+180)/360*n,(.5-Math.log((1+s)/(1-s))/(4*Math.PI))*n]};
 function draw(t){if(dead)return;raf=requestAnimationFrame(draw);if(t-last<200)return;last=t;const W=wrap.clientWidth,H=wrap.clientHeight,dp=Math.min(2,devicePixelRatio||1);if(cv.width!==W*dp){cv.width=W*dp;cv.height=H*dp}ctx.setTransform(dp,0,0,dp,0,0);ctx.fillStyle="#061224";ctx.fillRect(0,0,W,H);
  const f=api.get();if(!f){hud.textContent="Waiting for live data…";return}const[cx,cy]=merc(f.lat,f.lon,Z),n=2**Z,x0=Math.floor((cx-W/2)/256),y0=Math.floor((cy-H/2)/256);
  for(let x=x0;x<=Math.floor((cx+W/2)/256);x++)for(let y=Math.max(0,y0);y<=Math.min(n-1,Math.floor((cy+H/2)/256));y++){const im=tile(Z,((x%n)+n)%n,y);if(im.complete&&im.naturalWidth)ctx.drawImage(im,x*256-cx+W/2,y*256-cy+H/2)}
  const r=api.pick.route;ctx.lineWidth=2;if(r&&!r.bad){ctx.strokeStyle="#ff4fd8";ctx.beginPath();geo.gc([r.o.lat,r.o.lon],[r.d.lat,r.d.lon],200).forEach((p,i)=>{let[x,y]=merc(p[0],p[1],Z);x-=cx;if(x>n*128)x-=n*256;if(x<-n*128)x+=n*256;i?ctx.lineTo(x+W/2,y-cy+H/2):ctx.moveTo(x+W/2,y-cy+H/2)});ctx.stroke()}
  ctx.strokeStyle="#3ee0ff";ctx.beginPath();api.track().forEach((p,i)=>{const[x,y]=merc(p[0],p[1],Z);i?ctx.lineTo(x-cx+W/2,y-cy+H/2):ctx.moveTo(x-cx+W/2,y-cy+H/2)});ctx.stroke();
  ctx.save();ctx.translate(W/2,H/2);ctx.rotate(f.trk*D2R);ctx.fillStyle="#ffd23a";ctx.beginPath();ctx.moveTo(0,-14);ctx.lineTo(10,8);ctx.lineTo(0,3);ctx.lineTo(-10,8);ctx.closePath();ctx.fill();ctx.restore();
  const s=api.stage(f,r&&!r.bad?r:null);hud.innerHTML=`<b>${esc(r&&r.iata||api.pick.cs)}</b> · ${esc(s.t)}${f.est?" · ESTIMATED":""}<br>${f.ground?"On ground":Math.round(f.alt||0).toLocaleString("en-US")+" ft"} · ${Math.round(f.gs)} kt GS · track ${Math.round(f.trk)}°${f.vs?` · ${f.vs>0?"+":""}${Math.round(f.vs)} fpm`:""}<br><small>3D view needs WebGL, which isn't available here, so this is the 2D map.</small>`}
 raf=requestAnimationFrame(draw);return{destroy(){dead=true;cancelAnimationFrame(raf);cv.remove();hud.remove();back.remove()},wake(){}}}
function injectCSS(){if(document.getElementById("flCss"))return;const s=document.createElement("style");s.id="flCss";s.textContent=`
#flights{position:relative;--ac:#3ee0ff;--ac2:rgba(62,224,255,.13);font-family:Inter,system-ui,sans-serif}
#flights.fl-watch{padding:0!important;overflow:hidden!important}
.fl-list{max-width:760px;margin:0 auto;padding:6px 2px 18px}
.fl-hd{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;margin:6px 2px 12px}
.fl-k{font:600 11px "JetBrains Mono",ui-monospace,monospace;letter-spacing:.14em;text-transform:uppercase;color:var(--ac)}
.fl-h{font:700 21px/1.15 "Barlow Condensed",Inter,sans-serif;letter-spacing:.02em;margin:4px 0 0;color:#eaf6ff}
.fl-rf{min-height:40px;padding:0 14px;border-radius:20px;border:1.5px solid rgba(62,224,255,.45);background:rgba(62,224,255,.08);color:#bff3ff;font:600 13px Inter,sans-serif;cursor:pointer;white-space:nowrap}
.fl-rf:focus-visible,.fl-card:focus-visible{outline:2px solid #ffd23a;outline-offset:2px}
.fl-cards{display:flex;flex-direction:column;gap:12px}
.fl-card{display:block;width:100%;text-align:left;color:#dfe9f5;cursor:pointer;padding:14px 14px 12px;border-radius:16px;border:1px solid rgba(120,200,255,.18);background:linear-gradient(160deg,rgba(14,26,44,.96),rgba(6,12,22,.96));box-shadow:0 6px 22px rgba(0,0,0,.35);font:inherit;transition:transform .15s,border-color .2s}
.fl-card:hover{border-color:rgba(62,224,255,.5)}.fl-card:active{transform:scale(.99)}
.fl-c1{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}
.fl-cs{font:700 26px/1 "Barlow Condensed",Inter,sans-serif;letter-spacing:.04em;color:#fff}
.fl-al{font-size:13px;color:#9fb3c8;flex:1;min-width:0}
.fl-live,.fl-est{font:700 10px "JetBrains Mono",monospace;letter-spacing:.12em;padding:3px 7px;border-radius:6px}
.fl-live{color:#04140a;background:#38e07b}.fl-live::before{content:"● "}
.fl-est{color:#241500;background:#ffb020}
.fl-rt{display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:12px;margin:12px 0 10px}
.fl-rt b{display:block;font:700 22px/1 "JetBrains Mono",monospace;color:#fff}.fl-rt small{display:block;font-size:11.5px;color:#8aa0b6;margin-top:3px;max-width:120px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.fl-r{text-align:right}
.fl-bar{position:relative;height:4px;border-radius:2px;background:rgba(255,255,255,.12)}
.fl-bar i{position:absolute;left:0;top:0;bottom:0;border-radius:2px;background:linear-gradient(90deg,#1aa3ff,var(--ac))}
.fl-bar svg{position:absolute;top:50%;width:20px;height:20px;margin:-10px 0 0 -10px;fill:#ffd23a;transform:rotate(90deg);filter:drop-shadow(0 0 4px rgba(0,0,0,.6))}
.fl-c3{display:flex;flex-wrap:wrap;gap:6px 14px;font:600 13px "JetBrains Mono",monospace;color:#cfe3f5}
.fl-stg{color:var(--ac)}.s-landing .fl-stg,.s-descent .fl-stg{color:#ffb020}.s-takeoff .fl-stg,.s-climb .fl-stg{color:#38e07b}.s-landed .fl-stg,.s-gate .fl-stg,.s-taxi .fl-stg{color:#c9a7ff}
.fl-c4{margin-top:8px;font-size:12px;color:#8aa0b6}.fl-c4 em{color:#bcd0e4;font-style:normal}
.fl-empty{padding:40px 16px;text-align:center;color:#9fb3c8;line-height:1.8}
.fl-foot{margin:16px 4px 0;font-size:11.5px;line-height:1.55;color:#7f93a8}.fl-foot a{color:#9fd8ff}.fl-cred{margin-top:6px;opacity:.85}
.fl-spin{display:inline-block;width:16px;height:16px;margin-right:10px;vertical-align:-3px;border-radius:50%;border:2px solid rgba(62,224,255,.25);border-top-color:var(--ac);animation:flspin 1s linear infinite}
@keyframes flspin{to{transform:rotate(360deg)}}
.fl-view{position:absolute;inset:0}.fl-wrap{position:absolute;inset:0;overflow:hidden;background:#06101c;touch-action:none;user-select:none;-webkit-user-select:none}
.fl-load{position:absolute;inset:0;display:grid;place-items:center;color:#bfe9ff;font:600 14px Inter,sans-serif;z-index:5}
.fl-2d{position:absolute;inset:0;width:100%;height:100%}
.fl-2dhud{position:absolute;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom,0px));padding:12px 14px;border-radius:14px;background:rgba(4,10,20,.82);color:#dfeaf6;font:500 13px/1.5 "JetBrains Mono",monospace}
.fl-back{position:absolute;z-index:6;left:max(10px,env(safe-area-inset-left,0px));top:10px;min-height:40px;padding:0 14px;border-radius:20px;border:1px solid rgba(255,255,255,.22);background:rgba(4,10,20,.72);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);color:#e8f4ff;font:600 14px Inter,sans-serif;cursor:pointer}
body[data-tab=flights]{--bg:#040a14}
body[data-tab=flights] #hd .ttl{font-family:"Barlow Condensed",Inter,sans-serif;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:#7fe9ff}
body[data-tab=flights] #tabbar{background:rgba(4,9,18,.95);border-top-color:rgba(62,224,255,.25)}
body[data-tab=flights] #tabs button[aria-selected=true]{color:#8ff0ff;background:rgba(62,224,255,.14)}
body[data-tab=flights] #hd,body[data-tab=flights] #tabbar{transition:opacity .5s ease}
body[data-tab=flights].f-cine #hd,body[data-tab=flights].f-cine #tabbar{opacity:.35}
body[data-tab=flights].f-cine.f-cine-idle #hd,body[data-tab=flights].f-cine.f-cine-idle #tabbar{opacity:.12}
body[data-tab=flights].f-cine #hd:hover,body[data-tab=flights].f-cine #tabbar:hover,body[data-tab=flights].f-cine #tabbar:focus-within{opacity:1}
`;document.head.appendChild(s)}
