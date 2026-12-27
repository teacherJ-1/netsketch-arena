// Self-contained generic Programmable LAN Node runtime served to LAN browsers (zero CDN deps).
// Runs whatever user-authored sandbox script (onInit/onTick/onPacket) is deployed from NetSketch Arena.

const GENERIC_WORKER_SCRIPT = [
  'const IP=new Uint8Array([58,50,42,34,26,18,10,2,60,52,44,36,28,20,12,4,62,54,46,38,30,22,14,6,64,56,48,40,32,24,16,8,57,49,41,33,25,17,9,1,59,51,43,35,27,19,11,3,61,53,45,37,29,21,13,5,63,55,47,39,31,23,15,7]);',
  'const FP=new Uint8Array([40,8,48,16,56,24,64,32,39,7,47,15,55,23,63,31,38,6,46,14,54,22,62,30,37,5,45,13,53,21,61,29,36,4,44,12,52,20,60,28,35,3,43,11,51,19,59,27,34,2,42,10,50,18,58,26,33,1,41,9,49,17,57,25]);',
  'const P=new Uint8Array([16,7,20,21,29,12,28,17,1,15,23,26,5,18,31,10,2,8,24,14,32,27,3,9,19,13,30,6,22,11,4,25]);',
  'const PC1=new Uint8Array([57,49,41,33,25,17,9,1,58,50,42,34,26,18,10,2,59,51,43,35,27,19,11,3,60,52,44,36,63,55,47,39,31,23,15,7,62,54,46,38,30,22,14,6,61,53,45,37,29,21,13,5,28,20,12,4]);',
  'const PC2=new Uint8Array([14,17,11,24,1,5,3,28,15,6,21,10,23,19,12,4,26,8,16,7,27,20,13,2,41,52,31,37,47,55,30,40,51,45,33,48,44,49,39,56,34,53,46,42,50,36,29,32]);',
  'const SH=new Uint8Array([1,1,2,2,2,2,2,2,1,2,2,2,2,2,2,1]);',
  'const S=[[14,4,13,1,2,15,11,8,3,10,6,12,5,9,0,7,0,15,7,4,14,2,13,1,10,6,12,11,9,5,3,8,4,1,14,8,13,6,2,11,15,12,9,7,3,10,5,0,15,12,8,2,4,9,1,7,5,11,3,14,10,0,6,13],[15,1,8,14,6,11,3,4,9,7,2,13,12,0,5,10,3,13,4,7,15,2,8,14,12,0,1,10,6,9,11,5,0,14,7,11,10,4,13,1,5,8,12,6,9,3,2,15,13,8,10,1,3,15,4,2,11,6,7,12,0,5,14,9],[10,0,9,14,6,3,15,5,1,13,12,7,11,4,2,8,13,7,0,9,3,4,6,10,2,8,5,14,12,11,15,1,13,6,4,9,8,15,3,0,11,1,2,12,5,10,14,7,1,10,13,0,6,9,8,7,4,15,14,3,11,5,2,12],[7,13,14,3,0,6,9,10,1,2,8,5,11,12,4,15,13,8,11,5,6,15,0,3,4,7,2,12,1,10,14,9,10,6,9,0,12,11,7,13,15,1,3,14,5,2,8,4,3,15,0,6,10,1,13,8,9,4,5,11,12,7,2,14],[2,12,4,1,7,10,11,6,8,5,3,15,13,0,14,9,14,11,2,12,4,7,13,1,5,0,15,10,3,9,8,6,4,2,1,11,10,13,7,8,15,9,12,5,6,3,0,14,11,8,12,7,1,14,2,13,6,15,0,9,10,4,5,3],[12,1,10,15,9,2,6,8,0,13,3,4,14,7,5,11,10,15,4,2,7,12,9,5,6,1,13,14,0,11,3,8,9,14,15,5,2,8,12,3,7,0,4,10,1,13,11,6,4,3,2,12,9,5,15,10,11,14,1,7,6,0,8,13],[4,11,2,14,15,0,8,13,3,12,9,7,5,10,6,1,13,0,11,7,4,9,1,10,14,3,5,12,2,15,8,6,1,4,11,13,12,3,7,14,10,15,6,8,0,5,9,2,6,11,13,8,1,4,10,7,9,5,0,15,14,2,3,12],[13,2,8,4,6,15,11,1,10,9,3,14,5,0,12,7,1,15,13,8,10,3,7,4,12,5,6,11,0,14,9,2,7,11,4,1,9,12,14,2,0,6,10,13,15,3,5,8,2,1,14,7,4,10,8,13,15,12,9,0,3,5,6,11]];',
  'const SP=S.map((sb,bi)=>{const t=new Uint32Array(64),base=(7-bi)*4;for(let x=0;x<64;x++){const r=((x&32)>>4)|(x&1),c=(x>>1)&15,pre=(sb[(r<<4)|c]<<base)>>>0;let o=0;for(let i=0;i<32;i++)if((pre>>>(32-P[i]))&1)o|=1<<(31-i);t[x]=o>>>0;}return t;});',
  'const WORDS=new Set(["the","be","to","of","and","a","in","that","have","it","for","not","on","with","as","you","do","at","this","but","by","from","they","we","say","her","she","or","an","will","my","one","all","would","there","their","is","are","was","were","secret","key","message","cipher","des","challenge","security","network","plaintext","distributed","volunteer","computing","break","found","annual","summit","data","safe","congratulations","winner","code","flag","crypto","strong","weak","bits","hello","world"]);',
  'const FORBIDDEN=/\\b(window|document|globalThis|self|top|parent|frames|postMessage|onmessage|addEventListener|removeEventListener|dispatchEvent|close|fetch|XMLHttpRequest|WebSocket|EventSource|BroadcastChannel|importScripts|localStorage|sessionStorage|indexedDB|caches|navigator|location|process|require|import|eval|Function|AsyncFunction|GeneratorFunction|Reflect|Proxy|Worker|SharedWorker|WebTransport|RTCPeerConnection|constructor|__proto__|prototype|getPrototypeOf|setPrototypeOf|defineProperty|defineProperties|getOwnPropertyDescriptor|getOwnPropertyDescriptors|getOwnPropertyNames|getOwnPropertySymbols|fromCharCode|fromCodePoint|atob|unescape)\\b/;',
  'function hexToBytes(h){const c=String(h||"").replace(/[^0-9a-fA-F]/g,""),o=new Uint8Array(c.length/2);for(let i=0;i<o.length;i++)o[i]=parseInt(c.slice(i*2,i*2+2),16);return o;}',
  'function bytesToHex(b){let s="";for(let i=0;i<b.length;i++)s+=b[i].toString(16).padStart(2,"0");return s;}',
  'function key56To8(k,o){const m=k&0x00ffffffffffffffn;for(let i=0;i<8;i++){const v=Number((m>>BigInt((7-i)*7))&0x7fn);let p=v,c=0;while(p){c+=p&1;p>>>=1;}o[i]=(v<<1)|((c&1)===0?1:0);}}',
  'function bit64(hi,lo,p){return p<=32?(hi>>>(32-p))&1:(lo>>>(64-p))&1;}',
  'function perm64(hi,lo,tb){let a=0,b=0;for(let i=0;i<32;i++){if(bit64(hi,lo,tb[i]))a|=1<<(31-i);if(bit64(hi,lo,tb[32+i]))b|=1<<(31-i);}return[a>>>0,b>>>0];}',
  'function genSk(k8,sk){const hi=((k8[0]<<24)|(k8[1]<<16)|(k8[2]<<8)|k8[3])>>>0,lo=((k8[4]<<24)|(k8[5]<<16)|(k8[6]<<8)|k8[7])>>>0;let c=0,d=0;for(let i=0;i<28;i++){if(bit64(hi,lo,PC1[i]))c|=1<<(27-i);if(bit64(hi,lo,PC1[28+i]))d|=1<<(27-i);}c>>>=0;d>>>=0;for(let r=0;r<16;r++){const s=SH[r];c=((c<<s)|(c>>>(28-s)))&0x0fffffff;d=((d<<s)|(d>>>(28-s)))&0x0fffffff;let a=0,b=0;for(let i=0;i<24;i++){const p1=PC2[i],p2=PC2[24+i];if((p1<=28?(c>>>(28-p1))&1:(d>>>(56-p1))&1))a|=1<<(23-i);if((p2<=28?(c>>>(28-p2))&1:(d>>>(56-p2))&1))b|=1<<(23-i);}sk[r*2]=a>>>0;sk[r*2+1]=b>>>0;}}',
  'function procBlk(inp,off,sk,enc,out,oo){const hi=((inp[off]<<24)|(inp[off+1]<<16)|(inp[off+2]<<8)|inp[off+3])>>>0,lo=((inp[off+4]<<24)|(inp[off+5]<<16)|(inp[off+6]<<8)|inp[off+7])>>>0;let[l,r]=perm64(hi,lo,IP);for(let step=0;step<16;step++){const rd=enc?step:15-step,sh=sk[rd*2],sl=sk[rd*2+1];const f=(SP[0][((((r&1)<<5)|((r>>>27)&31))^((sh>>>18)&63))&63]|SP[1][(((r>>>23)&63)^((sh>>>12)&63))&63]|SP[2][(((r>>>19)&63)^((sh>>>6)&63))&63]|SP[3][(((r>>>15)&63)^(sh&63))&63]|SP[4][(((r>>>11)&63)^((sl>>>18)&63))&63]|SP[5][(((r>>>7)&63)^((sl>>>12)&63))&63]|SP[6][(((r>>>3)&63)^((sl>>>6)&63))&63]|SP[7][((((r&31)<<1)|((r>>>31)&1))^(sl&63))&63])>>>0;const nr=(l^f)>>>0;l=r;r=nr;}const[oh,ol]=perm64(r,l,FP);out[oo]=(oh>>>24)&255;out[oo+1]=(oh>>>16)&255;out[oo+2]=(oh>>>8)&255;out[oo+3]=oh&255;out[oo+4]=(ol>>>24)&255;out[oo+5]=(ol>>>16)&255;out[oo+6]=(ol>>>8)&255;out[oo+7]=ol&255;}',
  'function desCrypt(bytes,k8,mode,iv,enc){const sk=new Uint32Array(32);genSk(k8,sk);const out=new Uint8Array(bytes.length),tmp=new Uint8Array(8);let prev=iv;for(let off=0;off<bytes.length;off+=8){if(enc){if(mode==="CBC"){for(let j=0;j<8;j++)tmp[j]=bytes[off+j]^prev[j];procBlk(tmp,0,sk,true,out,off);prev=out.subarray(off,off+8);}else procBlk(bytes,off,sk,true,out,off);}else{procBlk(bytes,off,sk,false,out,off);if(mode==="CBC"){for(let j=0;j<8;j++)out[off+j]^=prev[j];prev=bytes.subarray(off,off+8);}}}return out;}',
  'function scoreEn(text){const tr=String(text||"").trim();if(tr.length<8)return{ok:false,score:0,text:tr};let lt=0,sp=0,fr=0,sy=0;for(let i=0;i<text.length;i++){const b=text.charCodeAt(i);if((b<32||b>126)&&b!==10&&b!==13&&b!==9)return{ok:false,score:0,text:""};if((b>=65&&b<=90)||(b>=97&&b<=122)){lt++;if("etaoinshrdlu".includes(String.fromCharCode(b|32)))fr++;}else if(b===32||b===9||b===10||b===13)sp++;else if(!(b>=48&&b<=57)&&b!==46&&b!==44&&b!==45&&b!==33&&b!==63&&b!==58&&b!==39&&b!==34)sy++;}const ns=Math.max(1,tr.replace(/\\s+/g,"").length),lr=lt/ns,frr=lt>0?fr/lt:0,sr=sy/ns,ws=tr.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean),dh=ws.filter(w=>WORDS.has(w)).length;const sc=Math.max(0,Math.min(100,Math.round(Math.min(35,lr*40)+Math.min(25,frr*32)+(sp>=2?15:sp*5)+Math.min(25,dh*7+(ws.length?dh/ws.length:0)*18)-sr*45)));return{ok:lr>=0.55&&frr>=0.45&&sr<=0.15&&sp>=1&&(dh>=1||sc>=68),score:sc,text:tr};}',
  'function fnvBytes(h,b){h>>>=0;for(let i=0;i<b.length;i++){h^=b[i];h=Math.imul(h,0x01000193)>>>0;}return h;}',
  'function hexToAscii(h){const b=hexToBytes(h);let s="";for(let i=0;i<b.length;i++)s+=String.fromCharCode(b[i]);return s;}',
  'function asciiToHex(s){const b=new Uint8Array(s.length);for(let i=0;i<s.length;i++)b[i]=s.charCodeAt(i)&255;return bytesToHex(b);}',
  'const toolkit=Object.freeze({',
  '  desKey56ToBytesHex(k){const o=new Uint8Array(8);key56To8(BigInt("0x"+String(k).replace(/^0x/i,"")),o);return bytesToHex(o);},',
  '  desEncrypt(ptHex,k56,m="CBC",ivH="0000000000000000"){const k8=new Uint8Array(8);key56To8(BigInt("0x"+String(k56).replace(/^0x/i,"")),k8);return bytesToHex(desCrypt(hexToBytes(ptHex),k8,m,hexToBytes(ivH),true));},',
  '  desDecrypt(ctHex,k56,m="CBC",ivH="0000000000000000"){const k8=new Uint8Array(8);key56To8(BigInt("0x"+String(k56).replace(/^0x/i,"")),k8);return bytesToHex(desCrypt(hexToBytes(ctHex),k8,m,hexToBytes(ivH),false));},',
  '  desSearchBatch(req){const t0=performance.now(),ct=hexToBytes(String(req.ciphertextHex||"").slice(0,8192));if(ct.length<8)return{tested:0,durationMs:1,sampleHash:"811c9dc5",candidates:[]};const m=req.mode==="ECB"?"ECB":"CBC",iv=req.ivHex?hexToBytes(req.ivHex):new Uint8Array(8),pref=BigInt("0x"+String(req.keyPrefix56Hex).replace(/^0x/i,""))&0x00ffffffffffffffn,st=Math.max(0,Math.floor(Number(req.startOffset)||0)),cnt=Math.max(1,Math.min(65536,Math.floor(Number(req.count)||1))),ms=req.minScore??60;const k8=new Uint8Array(8),sk=new Uint32Array(32),b0=new Uint8Array(8),last=cnt-1,mid=last>>>1;let sh=0x811c9dc5;const cands=[];for(let i=0;i<cnt;i++){const k56=(pref+BigInt(st+i))&0x00ffffffffffffffn;key56To8(k56,k8);genSk(k8,sk);procBlk(ct,0,sk,false,b0,0);if(m==="CBC")for(let j=0;j<8;j++)b0[j]^=iv[j];if(i===0||i===mid||i===last)sh=fnvBytes(sh,b0);let ok=true;for(let j=0;j<8;j++)if(b0[j]<32||b0[j]>126){ok=false;break;}if(ok){const full=desCrypt(ct,k8,m,iv,false),sc=scoreEn(hexToAscii(bytesToHex(full)));if((ms<=0||sc.ok||sc.score>=ms)&&cands.length<16)cands.push({key56Hex:k56.toString(16).padStart(14,"0"),key64Hex:bytesToHex(k8),firstBlockHex:bytesToHex(b0),plaintext:sc.text,score:sc.score});}}return{tested:cnt,durationMs:Math.max(1,Math.round(performance.now()-t0)),sampleHash:sh.toString(16).padStart(8,"0"),candidates:cands};},',
  '  isPrintableAsciiHex(h){const b=hexToBytes(h);for(let i=0;i<b.length;i++)if(b[i]<32||b[i]>126)return false;return b.length>0;},',
  '  scoreEnglish:scoreEn,fnv1a(s){return fnvBytes(0x811c9dc5,hexToBytes(asciiToHex(String(s)))).toString(16).padStart(8,"0");},hexToAscii,asciiToHex',
  '});',
  'let handlers={},kv=Object.create(null),env={},meta={id:"",name:"",ip:""};',
  'function stripCode(c){let o="",i=0,n=c.length,d=[];const st=()=>{while(i<n){if(c[i]==="\\\\"){i+=2;continue;}if(c[i]==="`"){i++;break;}if(c[i]==="$"&&c[i+1]==="{"){i+=2;d.push(0);o+=" ( ";break;}i++;}};while(i<n){const h=c[i],x=c[i+1];if(h==="/"&&x==="*"){i+=2;while(i<n&&!(c[i]==="*"&&c[i+1]==="/"))i++;i+=2;o+=" ";continue;}if(h==="/"&&x==="/"){i+=2;while(i<n&&c[i]!=="\\n")i++;o+=" ";continue;}if(h==="\\""||h==="\'"){const q=h;i++;while(i<n&&c[i]!==q){if(c[i]==="\\\\")i++;i++;}i++;o+="\\"\\"";continue;}if(h==="`"){i++;o+="\\"\\"";st();continue;}if(d.length){if(h==="{")d[d.length-1]++;else if(h==="}"){if(d[d.length-1]===0){d.pop();i++;o+=" ) ";st();continue;}d[d.length-1]--;}}o+=h;i++;}return o;}',
  'function run(fn,nowMs){const actions=[];let sends=0;const push=a=>{if(actions.length<24)actions.push(a);};const host=Object.freeze({id:meta.id,name:meta.name,ip:meta.ip,now:nowMs,env:Object.freeze({...env}),crypto:toolkit,kv:Object.freeze({get:k=>Object.prototype.hasOwnProperty.call(kv,k)?kv[k]:undefined,set:(k,v)=>{if(["__proto__","constructor","prototype"].includes(k))return;if(Object.keys(kv).length<256||Object.prototype.hasOwnProperty.call(kv,k))kv[k]=v;},del:k=>{delete kv[k];},keys:()=>Object.keys(kv)}),send:(t,p,o)=>{if(sends>=12||actions.length>=24)return;sends++;const s=typeof p==="string"?p:JSON.stringify(p);push({type:"send",target:String(t),payload:s.slice(0,32768),protocol:o?.protocol,dstPort:o?.dstPort,crypto:o?.crypto,signatureMode:o?.signatureMode});},log:(t,l="info")=>push({type:"log",level:l,text:String(t).slice(0,400)}),callout:(t,tn="blue")=>push({type:"callout",text:String(t).slice(0,80),tone:tn}),metric:(k,v)=>{if(Number.isFinite(v))push({type:"metric",key:String(k).slice(0,40),value:v});},artifact:(k,v)=>push({type:"artifact",key:String(k).slice(0,48),value:String(v).slice(0,512)}),net:Object.freeze({addAcl:r=>push({type:"net_add_acl",action:r?.action||"DENY",direction:r?.direction||"IN",sourceIp:String(r?.sourceIp||"ANY"),dstIp:String(r?.dstIp||"ANY"),protocol:r?.protocol||"ANY",port:r?.port??"ANY",comment:String(r?.comment||"SDN rule").slice(0,80)}),removeAcl:m=>push({type:"net_remove_acl",match:String(m).slice(0,80)}),addRoute:r=>push({type:"net_add_route",destinationCidr:String(r?.destinationCidr||""),nextHop:String(r?.nextHop||""),metric:Number(r?.metric)||10}),removeRoute:c=>push({type:"net_remove_route",destinationCidr:String(c)}),announceBgp:o=>push({type:"net_announce_bgp",prefix:String(o?.prefix||""),blackhole:Boolean(o?.blackhole),localPref:o?.localPref}),setQuarantine:(t,q)=>push({type:"net_set_quarantine",target:String(t),quarantined:Boolean(q)})})});try{fn(host);return{ok:true,error:null,actions,kv:{...kv}};}catch(e){return{ok:false,error:e?.message||String(e),actions,kv:{...kv}};}}',
  'const _post=self.postMessage.bind(self);',
  'const _lock=["fetch","XMLHttpRequest","WebSocket","EventSource","BroadcastChannel","importScripts","indexedDB","caches","postMessage","close","Worker","SharedWorker","navigator","addEventListener","removeEventListener"];if(typeof globalThis!=="undefined"&&globalThis===self){let _pr=self;for(let _d=0;_d<4&&_pr&&_pr!==Object.prototype;_d++){for(const p of _lock){try{Object.defineProperty(_pr,p,{value:undefined,writable:false,configurable:false});}catch{}}_pr=Object.getPrototypeOf(_pr);}}',
  'const _Fn=Function;for(const _fp of [Function.prototype,Object.getPrototypeOf(async()=>{}),Object.getPrototypeOf(function*(){}),Object.getPrototypeOf(async function*(){})]){try{Object.defineProperty(_fp,"constructor",{value:undefined,writable:false,configurable:false});}catch{}}',
  'self.onmessage=(e)=>{const m=e.data;if(m.type==="DEPLOY"){const st=stripCode(m.code);const bad=st.match(FORBIDDEN);if(bad||/\\\\u[0-9a-fA-F{]/.test(st)||/\\[[^\\]]*["\']\\s*\\+\\s*["\'][^\\]]*\\]/.test(m.code)||/\\[[^\\]]*\\.join\\s*\\(/.test(m.code)||/\\[[^\\]]*`[^\\]]*\\]/.test(m.code)){_post({reqId:m.reqId,outcome:{ok:false,error:"Disallowed sandbox token",actions:[],kv:{...kv}}});return;}try{const f=new _Fn("window","document","self","globalThis","postMessage","onmessage","close","fetch","XMLHttpRequest","WebSocket","EventSource","BroadcastChannel","importScripts","localStorage","sessionStorage","indexedDB","caches","navigator","location","Reflect","Proxy","Function","\\"use strict\\";\\n"+m.code+"\\nreturn{onInit:typeof onInit===\\"function\\"?onInit:undefined,onTick:typeof onTick===\\"function\\"?onTick:undefined,onPacket:typeof onPacket===\\"function\\"?onPacket:undefined};");handlers=f();meta={id:m.nodeId,name:m.name,ip:m.ip};env=m.env||{};if(!m.preserveKv)kv=Object.create(null);const out=typeof handlers.onInit==="function"?run(h=>handlers.onInit(h),Date.now()):{ok:true,error:null,actions:[],kv:{...kv}};_post({reqId:m.reqId,outcome:out});}catch(err){_post({reqId:m.reqId,outcome:{ok:false,error:err?.message||String(err),actions:[],kv:{...kv}}});}}else if(m.type==="TICK"){const out=typeof handlers.onTick==="function"?run(h=>handlers.onTick(h),m.nowMs):{ok:true,error:null,actions:[],kv:{...kv}};_post({reqId:m.reqId,outcome:out});}else if(m.type==="PACKET"){const out=typeof handlers.onPacket==="function"?run(h=>handlers.onPacket(h,Object.freeze({...m.packet})),m.nowMs):{ok:true,error:null,actions:[],kv:{...kv}};_post({reqId:m.reqId,outcome:out});}};' ,
].join('\n');

function buildLanNodeHtml(token) {
  const safeToken = String(token || '').replace(/[^a-fA-F0-9]/g, '');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1" />
<title>NetSketch LAN Programmable Node</title>
<style>
  :root { --bg:#FAF6EE; --card:#FFFDF7; --ink:#24292F; --muted:#57606A; --blue:#2563EB; --teal:#0F766E; --red:#DC2626; }
  * { box-sizing:border-box; }
  body { margin:0; padding:16px; background:var(--bg); color:var(--ink); font-family:system-ui,-apple-system,Segoe UI,sans-serif; }
  .wrap { max-width:520px; margin:0 auto; display:flex; flex-direction:column; gap:12px; }
  .card { background:var(--card); border:2px solid var(--ink); border-radius:12px; padding:14px; box-shadow:3px 3px 0 var(--ink); }
  h1 { margin:0 0 4px; font-size:18px; }
  .sub { font-size:12px; color:var(--muted); margin-bottom:10px; }
  label { display:block; font-size:12px; font-weight:700; margin-bottom:4px; }
  input { width:100%; padding:8px 10px; border:2px solid var(--ink); border-radius:8px; font-size:14px; background:#fff; }
  .row { display:flex; gap:8px; margin-top:10px; }
  button { flex:1; padding:10px; border:2px solid var(--ink); border-radius:9px; font-weight:800; font-size:14px; cursor:pointer; background:#fff; }
  button.primary { background:var(--blue); color:#fff; }
  button.danger { background:var(--red); color:#fff; }
  button:disabled { opacity:.5; cursor:not-allowed; }
  .stats { display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-top:8px; }
  .stat { border:1.5px solid var(--ink); border-radius:8px; padding:8px; background:#fff; }
  .stat .k { font-size:11px; color:var(--muted); }
  .stat .v { font-size:14px; font-weight:800; word-break:break-word; }
  .log { font-family:ui-monospace,SFMono-Regular,Consolas,monospace; font-size:11px; max-height:200px; overflow:auto; background:#F6F1E3; border:1.5px solid var(--ink); border-radius:8px; padding:8px; white-space:pre-wrap; }
</style>
</head>
<body>
<div class="wrap">
  <div class="card">
    <h1>NetSketch LAN Sandbox Node</h1>
    <div class="sub">Generic programmable compute node. Runs whatever script you deploy from NetSketch Arena.</div>
    <label for="nick">Node Hostname</label>
    <input id="nick" maxlength="32" />
    <div class="row">
      <button id="btnJoin" class="primary">Connect to Sandbox</button>
      <button id="btnLeave" class="danger" disabled>Disconnect</button>
    </div>
  </div>
  <div class="card">
    <div class="stats">
      <div class="stat"><div class="k">Status</div><div id="stConn" class="v">Disconnected</div></div>
      <div class="stat"><div class="k">Deployed Program</div><div id="stProg" class="v">None</div></div>
      <div class="stat"><div class="k">Events Executed</div><div id="stExec" class="v">0</div></div>
      <div class="stat"><div class="k">Custom Metrics</div><div id="stMet" class="v">-</div></div>
    </div>
  </div>
  <div class="card">
    <div class="sub" style="margin-bottom:6px;font-weight:700">Live Node Console</div>
    <div id="log" class="log">Ready. Connect to appear on the NetSketch Arena canvas, then deploy any node script to this device.</div>
  </div>
</div>
<script>
const TOKEN = ${JSON.stringify(safeToken)};
const WORKER_SRC = ${JSON.stringify(GENERIC_WORKER_SCRIPT)};
const _rb = new Uint8Array(6); (self.crypto || window.crypto).getRandomValues(_rb);
const nodeId = 'lan-dev-' + Array.from(_rb, (b) => b.toString(16).padStart(2, '0')).join('');
let nodeSecret = '';
const nickEl = document.getElementById('nick');
nickEl.value = (/Android|iPhone|iPad/i.test(navigator.userAgent) ? 'LAN-Phone-' : 'LAN-PC-') + nodeId.slice(-4).toUpperCase();

const stConn = document.getElementById('stConn');
const stProg = document.getElementById('stProg');
const stExec = document.getElementById('stExec');
const stMet = document.getElementById('stMet');
const logEl = document.getElementById('log');
const btnJoin = document.getElementById('btnJoin');
const btnLeave = document.getElementById('btnLeave');

const WORKER_BLOB_URL = URL.createObjectURL(new Blob([WORKER_SRC], { type: 'application/javascript' }));
let worker = new Worker(WORKER_BLOB_URL);
let running = false;
let execCount = 0;
let deployedCode = '';
let tickMs = 0;
let lastTickAt = 0;
let metrics = {};
let reqSeq = 0;

function addLog(msg) {
  const t = new Date().toTimeString().slice(0, 8);
  logEl.textContent = '[' + t + '] ' + msg + '\\n' + logEl.textContent.slice(0, 2600);
}

function callWorker(msg) {
  return new Promise((resolve) => {
    const reqId = 'r' + (++reqSeq);
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      worker.terminate();
      worker = new Worker(WORKER_BLOB_URL);
      deployedCode = '';
      resolve({ ok: false, error: 'Script execution timed out (>3000ms); worker recycled', actions: [], kv: {} });
    }, 3000);
    const onMsg = (e) => {
      if (e.data && e.data.reqId === reqId && !settled) {
        settled = true;
        clearTimeout(timer);
        worker.removeEventListener('message', onMsg);
        resolve(e.data.outcome);
      }
    };
    worker.addEventListener('message', onMsg);
    worker.postMessage({ ...msg, reqId });
  });
}

async function api(path, body) {
  const headers = { 'Content-Type': 'application/json', 'X-Bridge-Token': TOKEN };
  if (nodeSecret) headers['X-Node-Secret'] = nodeSecret;
  const res = await fetch(path, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return res.json();
}

function applyLocalActions(outcome) {
  execCount++;
  stExec.textContent = String(execCount);
  if (outcome.error) addLog('ERROR: ' + outcome.error);
  for (const a of outcome.actions || []) {
    if (a.type === 'log') addLog(a.text);
    if (a.type === 'metric') metrics[a.key] = a.value;
  }
  const pairs = Object.entries(metrics).slice(0, 3).map(([k, v]) => k + '=' + Math.round(v));
  stMet.textContent = pairs.length ? pairs.join(' · ') : '-';
}

async function loop() {
  try {
    const reg = await api('/api/register', { nodeId, name: nickEl.value.trim() || nodeId });
    if (reg.nodeSecret) nodeSecret = String(reg.nodeSecret);
    stConn.textContent = 'Connected (' + (reg.ip || 'LAN') + ')';
    addLog('Joined NetSketch Arena as ' + nodeId);
    while (running) {
      const polled = await api('/api/poll', { nodeId });
      if (polled.program && polled.program.code && polled.program.code !== deployedCode) {
        deployedCode = polled.program.code;
        tickMs = Math.max(150, Number(polled.program.tickMs) || 400);
        stProg.textContent = polled.program.name || 'Custom Script';
        addLog('Deployed program: ' + stProg.textContent);
        const out = await callWorker({ type: 'DEPLOY', nodeId, name: nickEl.value.trim() || nodeId, ip: reg.ip || '192.168.1.99', code: deployedCode, env: polled.program.env || {} });
        applyLocalActions(out);
        await api('/api/actions', { nodeId, outcome: out });
      }
      for (const pkt of polled.packets || []) {
        const out = await callWorker({ type: 'PACKET', packet: pkt, nowMs: Date.now() });
        applyLocalActions(out);
        if ((out.actions && out.actions.length) || out.error) await api('/api/actions', { nodeId, outcome: out });
      }
      if (polled.computeRunning && deployedCode && tickMs > 0 && Date.now() - lastTickAt >= tickMs) {
        lastTickAt = Date.now();
        const out = await callWorker({ type: 'TICK', nowMs: lastTickAt });
        applyLocalActions(out);
        if ((out.actions && out.actions.length) || out.error) await api('/api/actions', { nodeId, outcome: out });
      }
      await new Promise((r) => setTimeout(r, 180));
    }
  } catch (err) {
    addLog('Disconnected: ' + err.message);
    stConn.textContent = 'Disconnected';
  } finally {
    running = false;
    btnJoin.disabled = false;
    btnLeave.disabled = true;
  }
}

btnJoin.onclick = () => { if (running) return; running = true; btnJoin.disabled = true; btnLeave.disabled = false; loop(); };
btnLeave.onclick = () => { running = false; stConn.textContent = 'Stopped'; btnLeave.disabled = true; };
</script>
</body>
</html>`;
}

module.exports = { buildLanNodeHtml };
