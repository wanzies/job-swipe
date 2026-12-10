/* Shared real-time Singapore sky + weather helpers (Garage tab). Same maths and Open-Meteo call as race3d.js (Redline keeps its own inline copy).
   Debug/simulation: ?rtime=HH:MM&rwx=clear|cloudy|overcast|fog|drizzle|rain|storm. No storage. */
const LAT=1.3521,LON=103.8198,D2R=Math.PI/180,cl=(v,a,b)=>v<a?a:v>b?b:v;
export function sunPos(ms){const n=(ms-946728000000)/864e5,L=(280.46+.9856474*n)%360,g=(357.528+.9856003*n)*D2R,lam=(L+1.915*Math.sin(g)+.02*Math.sin(2*g))*D2R,eps=(23.439-4e-7*n)*D2R;
 const ra=Math.atan2(Math.cos(eps)*Math.sin(lam),Math.cos(lam)),dec=Math.asin(Math.sin(eps)*Math.sin(lam)),gmst=((18.697374558+24.06570982441908*n)%24+24)%24,ha=(gmst*15+LON)*D2R-ra,la=LAT*D2R;
 const el=Math.asin(Math.sin(la)*Math.sin(dec)+Math.cos(la)*Math.cos(dec)*Math.cos(ha)),az=Math.atan2(-Math.sin(ha),Math.tan(dec)*Math.cos(la)-Math.sin(la)*Math.cos(ha));return{el:el/D2R,az}}
/* moon phase 0..1 (0 new, .5 full) */
export function moonPhase(ms){const p=((ms-947182440000)/864e5/29.530588853)%1;return p<0?p+1:p}
export function parseOvr(){const o={};try{const q=new URLSearchParams(location.search),t=q.get("rtime"),w=q.get("rwx");if(t&&/^\d{1,2}(:\d{2})?$/.test(t)){const[a,b]=t.split(":");o.hour=Math.min(23.99,+a+(+b||0)/60)}if(w&&/^(clear|cloudy|overcast|fog|drizzle|rain|storm)$/.test(w))o.wx=w}catch(e){}return o}
export const WX={code:0,cloud:0,pr:0,temp:null,ok:false,t:-1e9,busy:false};
export function fetchWx(){if(WX.busy)return;WX.busy=true;WX.t=performance.now();const ac=window.AbortController?new AbortController():null,to=setTimeout(()=>ac&&ac.abort(),9000);
 fetch("https://api.open-meteo.com/v1/forecast?latitude=1.35&longitude=103.82&current=weather_code,cloud_cover,precipitation,temperature_2m&timezone=Asia%2FSingapore",ac?{signal:ac.signal}:{}).then(r=>r.ok?r.json():Promise.reject()).then(d=>{const c=d&&d.current;if(!c)return;
  WX.code=+c.weather_code||0;WX.cloud=+c.cloud_cover||0;WX.pr=+c.precipitation||0;WX.temp=typeof c.temperature_2m==="number"?c.temperature_2m:null;WX.ok=true}).catch(()=>{}).finally(()=>{clearTimeout(to);WX.busy=false})}
export const SIMW={clear:[0,0,0],cloudy:[2,.6,0],overcast:[3,1,0],fog:[45,.9,0],drizzle:[53,.95,.4],rain:[63,1,3],storm:[95,1,7]};
export function wxNow(OVR){let code=WX.code,cloud=WX.cloud/100,pr=WX.pr;if(OVR.wx)[code,cloud,pr]=SIMW[OVR.wx];else if(!WX.ok){code=0;cloud=0;pr=0}
 let rain=0;if((code>=51&&code<=67)||(code>=80&&code<=82))rain=cl(.35+pr/4,.35,1);if(code>=95)rain=1;if(!rain&&pr>=.1)rain=cl(pr/3,.25,.8);
 return{code,cloud:Math.max(cloud,rain?.9:0),rain,storm:code>=95,fog:code===45||code===48}}
export function simMs(OVR){const now=Date.now();if(OVR.hour==null)return now;const sg=new Date(now+288e5);return Date.UTC(sg.getUTCFullYear(),sg.getUTCMonth(),sg.getUTCDate())+(OVR.hour-8)*36e5}
export function wxText(OVR,night){const w=wxNow(OVR);let s=w.storm?"STORM":w.rain>=.6?"RAIN":w.rain>0?"DRIZZLE":w.fog?"HAZE":w.cloud>.75?"OVERCAST":w.cloud>.35?"CLOUDY":night?"CLEAR NIGHT":"CLEAR";
 const tm=new Date(simMs(OVR)).toLocaleTimeString("en-SG",{timeZone:"Asia/Singapore",hour:"numeric",minute:"2-digit"}).toUpperCase();
 const sim=OVR.hour!=null||OVR.wx;return s+(WX.ok&&!OVR.wx&&WX.temp!=null?" "+Math.round(WX.temp)+"°":"")+" · "+tm+(sim?" · SIM":"")}
