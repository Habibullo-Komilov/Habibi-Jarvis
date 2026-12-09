// 0.89 „Jarvis von überall“: kleine Handy-Seite im Browser, ausgeliefert von der Handy-Brücke – NUR über Tailscale
// (dort ist die Verbindung verschlüsselt). Koppeln mit dem 6-stelligen Code vom Laptop, danach Fragen tippen oder diktieren;
// Antwort wird auf Wunsch mit der Stimme des Handys vorgelesen. Kein fremder Code, keine externen Dateien.
// 0.89.2: Chat bleibt im Handy-Browser gespeichert; verlässt man Chrome während Jarvis denkt, holt die Seite die Antwort danach ab.
// Mikrofon-Knopf (Spracherkennung von Chrome) erscheint nur auf einer sicheren Adresse (https, z. B. über „tailscale serve“) –
// auf http erlaubt Chrome kein Mikrofon. Texte werden nur mit textContent eingesetzt (kein HTML aus Antworten). Reine Logik (testbar).

export function phoneWebPage(nonce: string, secureUrl?: string): string {
  // 0.90: nur eine geprüfte Tailscale-Adresse verlinken
  const secure = secureUrl && /^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)*\.ts\.net\/handy$/i.test(secureUrl) ? secureUrl : '';
  const css = `
:root{color-scheme:dark}*{box-sizing:border-box}body{margin:0;font:16px/1.45 'Courier New',Courier,monospace;background:#050505;color:#c9f6ff;min-height:100vh;display:flex;flex-direction:column}
header{padding:14px 16px;border-bottom:1px solid rgba(0,216,255,.35);display:flex;justify-content:space-between;align-items:center;gap:8px}
header b{letter-spacing:3px;color:#00d8ff;text-shadow:0 0 8px rgba(0,216,255,.8)}select{font:inherit;border-radius:8px;border:1px solid #1d5a73;background:#0a2130;color:#e8fbff;padding:6px}main{flex:1;display:flex;flex-direction:column;padding:12px 16px;gap:10px;max-width:720px;width:100%;margin:0 auto}
input,textarea,button{font:inherit;border-radius:12px;border:1px solid #1d5a73;background:#0a2130;color:#e8fbff;padding:12px}
button{background:#0f6f8f;border-color:#29d3ff;cursor:pointer}button:disabled{opacity:.5}
#log{flex:1;display:flex;flex-direction:column;gap:8px;overflow-y:auto;padding-bottom:8px}.m{padding:10px 12px;border-radius:14px;max-width:88%;white-space:pre-wrap;word-wrap:break-word}
.me{align-self:flex-end;background:#0f4d63}.jarvis{align-self:flex-start;background:#0b2533;border:1px solid #12384a}
form{display:flex;gap:8px}form textarea{flex:1;min-height:52px;resize:vertical}.small{font-size:13px;color:#8fb8c8}.err{color:#f5a524}
label.row{display:flex;gap:8px;align-items:center}.stack{display:flex;flex-direction:column;gap:10px}#chat{flex:1}[hidden]{display:none!important}
#mic,#cam{min-width:56px;font-size:22px;padding:8px}#mic.on{background:#b3261e;border-color:#ff8a80}a{color:#29d3ff}`;
  const js = `
const K='jarvis-web-key',H='jarvis-web-chat',P='jarvis-web-pending',S='jarvis-web-speak';
const ls={get:(k)=>{try{return localStorage.getItem(k)}catch(e){return null}},set:(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}},del:(k)=>{try{localStorage.removeItem(k)}catch(e){}}};
let key=ls.get(K),inflight=false;const $=(id)=>document.getElementById(id);
let chat=[];try{chat=JSON.parse(ls.get(H)||'[]')}catch(e){chat=[]}
function show(){$('pair').hidden=!!key;$('chat').hidden=!key;$('logout').hidden=!key}
function draw(who,text){const d=document.createElement('div');d.className='m '+who;d.textContent=text;$('log').appendChild(d);d.scrollIntoView({block:'end'})}
function add(who,text){draw(who,text);chat.push({who:who,text:text});chat=chat.slice(-60);ls.set(H,JSON.stringify(chat))}
let startMic=null;const again=()=>{if($('talk').checked&&startMic&&document.visibilityState==='visible')setTimeout(()=>startMic(),400)};
function voices(){try{return speechSynthesis.getVoices().filter((v)=>/^de/i.test(v.lang))}catch(e){return[]}}
function fillVoices(){const sel=$('voice');const vs=voices();if(!vs.length)return;sel.textContent='';vs.forEach((v)=>{const o=document.createElement('option');o.value=v.name;o.textContent=v.name;sel.appendChild(o)});const saved=ls.get('jarvis-web-voice');if(saved&&vs.some((v)=>v.name===saved))sel.value=saved}
function speak(a){if($('speak').checked&&'speechSynthesis' in window){const u=new SpeechSynthesisUtterance(a.replace(/\\[\\d+\\]/g,'').replace(/[*#]/g,''));u.lang='de-DE';const v=voices().find((x)=>x.name===$('voice').value);if(v)u.voice=v;u.rate=Number($('rate').value)||1;u.onend=again;speechSynthesis.cancel();speechSynthesis.speak(u)}else again()}
async function post(url,body){const h={'Content-Type':'application/json'};if(key)h.Authorization='Bearer '+key;const r=await fetch(url,{method:'POST',headers:h,body:JSON.stringify(body)});let j={};try{j=await r.json()}catch(e){}j.status=r.status;return j}
function unpair(msg){ls.del(K);key=null;show();if(msg)$('pairErr').textContent=msg}
function pending(){try{return JSON.parse(ls.get(P)||'null')}catch(e){return null}}
async function sync(){const p=pending();if(!p||!key)return;try{const r=await post('/web/history',{cids:[p.cid]});if(r.status===401)return unpair(r.error);const a=(r.answers||[]).find((x)=>x.cid===p.cid);
if(a&&pending()&&pending().cid===p.cid){ls.del(P);$('busy').hidden=true;add('jarvis',a.text);speak(a.text)}else if(Date.now()-p.at>200000&&pending()){ls.del(P);$('busy').hidden=true;add('jarvis','Die Antwort auf „'+p.text.slice(0,60)+'“ ist nicht angekommen. Frag bitte noch einmal.')}
else if(pending()&&!inflight){$('busy').hidden=false;if(document.visibilityState==='visible')setTimeout(sync,4000)}}catch(e){}}
$('pairForm').addEventListener('submit',async(e)=>{e.preventDefault();$('pairErr').textContent='';$('pairBtn').disabled=true;try{const r=await post('/web/pair',{code:$('code').value,device:$('name').value});if(r.ok&&r.token){key=r.token;ls.set(K,key);show();add('jarvis','Verbunden. Frag mich etwas!')}else $('pairErr').textContent=r.error||'Kopplung abgelehnt.'}catch(e){$('pairErr').textContent='Keine Verbindung zum Laptop. Ist Tailscale an und Jarvis gestartet?'}finally{$('pairBtn').disabled=false}});
$('chatForm').addEventListener('submit',async(e)=>{e.preventDefault();const t=$('msg').value.trim();if(!t)return;$('msg').value='';add('me',t);$('send').disabled=true;$('busy').hidden=false;
const cid=Date.now().toString(36)+Math.random().toString(36).slice(2,10);ls.set(P,JSON.stringify({cid:cid,text:t,at:Date.now()}));inflight=true;
try{const r=await post('/web/chat',{text:t,cid:cid});if(r.status===401)return unpair(r.error||'Bitte neu koppeln.');
const p=pending();if(p&&p.cid===cid){ls.del(P);const a=r.text||r.error||'Keine Antwort.';add('jarvis',a);speak(a)}}
catch(e){if(document.visibilityState==='visible'){setTimeout(sync,4000)}}finally{inflight=false;$('send').disabled=false;$('busy').hidden=!pending()}});
$('msg').addEventListener('keydown',(e)=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();$('chatForm').requestSubmit()}});
$('logout').addEventListener('click',()=>{ls.del(H);ls.del(P);chat=[];$('log').textContent='';unpair('')});
$('speak').checked=ls.get(S)!=='0';$('speak').addEventListener('change',()=>ls.set(S,$('speak').checked?'1':'0'));
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')sync()});
const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
if('speechSynthesis' in window){fillVoices();speechSynthesis.onvoiceschanged=fillVoices}
$('voice').addEventListener('change',()=>ls.set('jarvis-web-voice',$('voice').value));$('rate').value=ls.get('jarvis-web-rate')||'1';$('rate').addEventListener('change',()=>ls.set('jarvis-web-rate',$('rate').value));
$('talk').checked=ls.get('jarvis-web-talk')==='1';$('talk').addEventListener('change',()=>{ls.set('jarvis-web-talk',$('talk').checked?'1':'0');if($('talk').checked&&startMic)startMic()});
if(SR&&window.isSecureContext){$('mic').hidden=false;$('talkRow').hidden=false;let rec=null;startMic=()=>{if(!rec)$('mic').click()};$('mic').addEventListener('click',()=>{if(rec){rec.stop();return}rec=new SR();rec.lang='de-DE';rec.interimResults=true;rec.maxAlternatives=1;let fin='';
rec.onresult=(ev)=>{let t='';for(let i=0;i<ev.results.length;i++){t+=ev.results[i][0].transcript;if(ev.results[i].isFinal)fin=t}$('msg').value=t};
rec.onerror=(ev)=>{$('micHint').hidden=false;$('micHint').textContent=ev.error==='not-allowed'?'Mikrofon nicht erlaubt – bitte in Chrome für diese Seite erlauben.':'Ich habe nichts verstanden. Tipp noch einmal auf 🎤.'};
rec.onend=()=>{$('mic').classList.remove('on');rec=null;const said=fin.trim();if(!said)return;
if($('talk').checked&&/^(stopp?|ende|beenden|gespräch beenden|tschüss)[.!]?$/i.test(said)){$('talk').checked=false;ls.set('jarvis-web-talk','0');add('jarvis','Gespräch beendet. Tipp auf 🎤, wenn du wieder sprechen willst.');return}
$('msg').value=said;$('chatForm').requestSubmit()};
$('mic').classList.add('on');$('micHint').hidden=true;rec.start()})}else{$('micHint').hidden=false}
$('cam').addEventListener('click',()=>$('file').click());
$('file').addEventListener('change',async()=>{const f=$('file').files&&$('file').files[0];$('file').value='';if(!f)return;const q=$('msg').value.trim();$('msg').value='';
add('me','📷 Foto'+(q?': '+q:''));$('busy').hidden=false;$('cam').disabled=true;
try{const bmp=await createImageBitmap(f);const s=Math.min(1,1600/Math.max(bmp.width,bmp.height));const c=document.createElement('canvas');c.width=Math.round(bmp.width*s);c.height=Math.round(bmp.height*s);c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);
const jpeg=c.toDataURL('image/jpeg',0.82).split(',')[1];const r=await post('/web/photo',{jpeg:jpeg,question:q});if(r.status===401)return unpair(r.error);const a=r.text||r.error||'Keine Antwort.';add('jarvis',a);speak(a)}
catch(e){add('jarvis','Das Foto ließ sich nicht senden. Ist Tailscale an und der Laptop wach?')}finally{$('busy').hidden=true;$('cam').disabled=false}});
// 0.99: Geräte finden – Poll (Klingeln + Laptop-Status), Standort teilen, Laptop klingeln lassen
let ringing=false,ringTimer=null,audioCtx=null,watchId=null,lastLocSent=0,lastLoc=null;
function beep(){try{audioCtx=audioCtx||new (window.AudioContext||window.webkitAudioContext)();if(audioCtx.state==='suspended')audioCtx.resume();const o=audioCtx.createOscillator(),g=audioCtx.createGain();o.type='sine';o.frequency.value=880;g.gain.value=0.25;o.connect(g);g.connect(audioCtx.destination);o.start();g.gain.exponentialRampToValueAtTime(0.001,audioCtx.currentTime+0.5);o.stop(audioCtx.currentTime+0.55)}catch(e){}}
function startRing(){if(ringing)return;ringing=true;$('ringBanner').hidden=false;beep();try{navigator.vibrate&&navigator.vibrate([400,150,400,150,600])}catch(e){}ringTimer=setInterval(()=>{beep();try{navigator.vibrate&&navigator.vibrate([300,150,300])}catch(e){}},1600);setTimeout(()=>{if(ringing)stopRing()},60000)}
async function stopRing(){ringing=false;$('ringBanner').hidden=true;if(ringTimer){clearInterval(ringTimer);ringTimer=null}try{navigator.vibrate&&navigator.vibrate(0)}catch(e){}try{await post('/web/ringAck',{})}catch(e){}}
$('ringStop').addEventListener('click',stopRing);
document.addEventListener('click',()=>{try{if(audioCtx&&audioCtx.state==='suspended')audioCtx.resume()}catch(e){}},{once:true});
function fmtTime(at){try{return new Date(at).toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'})}catch(e){return ''}}
function drawLaptop(lap,own){if(lap)$('laptopStatus').textContent=lap.connected?('Laptop: verbunden, letzte Aktivität '+fmtTime(lap.lastActivity)+' Uhr. Der Laptop muss an sein und Jarvis laufen.'):('Laptop: gerade nicht verbunden.');if(own)$('locStatus').textContent='Standort: zuletzt um '+fmtTime(own.at)+' Uhr an den Laptop gesendet.'}
async function poll(){if(!key||document.visibilityState!=='visible')return;try{const r=await post('/web/poll',{});if(r.status===401)return unpair(r.error);if(r.ok){drawLaptop(r.laptop,r.ownLocation);if(r.ring)startRing()}}catch(e){$('laptopStatus').textContent='Laptop: keine Verbindung (Tailscale an? Laptop wach?)'}}
setInterval(poll,8000);
function sendLoc(pos){const c=pos.coords;const now=Date.now();const moved=!lastLoc||Math.abs(c.latitude-lastLoc.lat)>0.0005||Math.abs(c.longitude-lastLoc.lon)>0.0005;if(now-lastLocSent<60000&&!moved)return;lastLocSent=now;lastLoc={lat:c.latitude,lon:c.longitude};post('/web/location',{lat:c.latitude,lon:c.longitude,accuracy:c.accuracy}).then((r)=>{if(r.ok)$('locStatus').textContent='Standort: um '+fmtTime(now)+' Uhr an den Laptop gesendet (Genauigkeit ca. '+Math.round(c.accuracy||0)+' m).';else $('locStatus').textContent='Standort konnte nicht gesendet werden.'}).catch(()=>{})}
function locErr(e){$('locStatus').textContent=e&&e.code===1?'Standort nicht erlaubt – bitte in Chrome für diese Seite erlauben.':'Standort gerade nicht verfügbar (GPS an?)'}
function startWatch(){if(!('geolocation' in navigator)){$('locHint').hidden=false;$('locHint').textContent='Dieses Handy meldet keinen Standort an den Browser.';return}if(!window.isSecureContext){$('locHint').hidden=false;$('locHint').textContent='Standort geht nur über die sichere Adresse (https über Tailscale serve) – wie das Mikrofon. Öffne die sichere Adresse und koppel dort einmal neu.';return}watchId=navigator.geolocation.watchPosition(sendLoc,locErr,{enableHighAccuracy:true,maximumAge:30000,timeout:20000})}
function stopWatch(){if(watchId!==null){navigator.geolocation.clearWatch(watchId);watchId=null}$('locStatus').textContent='Standort: Teilen ist aus.'}
$('shareLoc').checked=ls.get('jarvis-web-loc')==='1';$('shareLoc').addEventListener('change',()=>{ls.set('jarvis-web-loc',$('shareLoc').checked?'1':'0');if($('shareLoc').checked)startWatch();else stopWatch()});
$('locNow').addEventListener('click',()=>{if(!window.isSecureContext||!('geolocation' in navigator)){startWatch();return}lastLocSent=0;navigator.geolocation.getCurrentPosition(sendLoc,locErr,{enableHighAccuracy:true,timeout:20000})});
$('ringLaptop').addEventListener('click',async()=>{try{const r=await post('/web/ringLaptop',{});add('jarvis',r.text||'Der Laptop spielt jetzt einen Ton.')}catch(e){add('jarvis','Keine Verbindung zum Laptop. Ist Tailscale an und Jarvis gestartet?')}});
if(key){poll();if($('shareLoc').checked)startWatch()}
// 0.99: Live-Sehen vom Handy – periodisch ein Bild an den Laptop (nur sichere Adresse, keine Speicherung)
let liveTimer=null,liveStream=null,liveBusy=false,lastAlert='';
async function liveTick(){if(liveBusy||!liveStream)return;liveBusy=true;try{const v=$('liveVideo');if(!v.videoWidth)return;const s=Math.min(1,1024/v.videoWidth);const c=document.createElement('canvas');c.width=Math.round(v.videoWidth*s);c.height=Math.round(v.videoHeight*s);c.getContext('2d').drawImage(v,0,0,c.width,c.height);const jpeg=c.toDataURL('image/jpeg',0.8).split(',')[1];const r=await post('/web/photo',{jpeg:jpeg,question:'Was siehst du? Beschreibe kurz Gegenstände, Texte und Daten (z. B. Ablaufdaten). Personen nicht beschreiben. Nichts Neues? Antworte: NICHTS NEUES.'});if(r.status===401){stopLive();return unpair(r.error)}const a=(r.text||'').trim();if(a&&!/^NICHTS NEUES/i.test(a)){const warn=/abgelaufen|warnung|achtung|gefahr|mhd|verfallsdatum/i.test(a);if(warn&&a!==lastAlert){lastAlert=a;add('jarvis','👁 '+a);speak(a)}else{$('liveHint').textContent='👁 Zuletzt gesehen: '+a.slice(0,160)}}}catch(e){}finally{liveBusy=false}}
function stopLive(){if(liveTimer)clearInterval(liveTimer);liveTimer=null;if(liveStream){liveStream.getTracks().forEach((t)=>t.stop());liveStream=null}$('liveVideo').hidden=true;$('live').textContent='👁 Live-Sehen';$('liveHint').textContent=''}
$('live').addEventListener('click',async()=>{if(liveTimer)return stopLive();if(!window.isSecureContext||!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){$('liveHint').textContent='👁 Live-Sehen braucht die sichere Adresse (https über Tailscale).';return}try{liveStream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'},audio:false});const v=$('liveVideo');v.srcObject=liveStream;v.hidden=false;await v.play();$('live').textContent='⏹ Live-Sehen aus';$('liveHint').textContent='● Live-Sehen an – keine Bilder werden gespeichert.';liveTick();liveTimer=setInterval(liveTick,12000)}catch(e){$('liveHint').textContent='Kamera nicht erlaubt – bitte in Chrome für diese Seite erlauben.'}});
chat.forEach((m)=>draw(m.who,m.text));show();sync();`;
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; connect-src 'self'; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer"><meta name="theme-color" content="#05121c"><title>Habibi Jarvis</title><style nonce="${nonce}">${css}</style></head><body>
<header><b>HABIBI JARVIS</b><button id="logout" type="button" hidden>Abmelden</button></header>
<main>
<section id="pair" class="stack" hidden>
<p>Am Laptop: „Handy verbinden“ → Einschalten → „Code anzeigen“. Den 6-stelligen Code hier eingeben.</p>
<form id="pairForm" class="stack"><input id="code" inputmode="numeric" autocomplete="one-time-code" maxlength="7" placeholder="Code vom Laptop" aria-label="Code vom Laptop" required>
<input id="name" maxlength="40" placeholder="Name dieses Handys (z. B. Mein Handy)" aria-label="Name dieses Handys"><button id="pairBtn" type="submit">Koppeln</button></form>
<video id="liveVideo" muted playsinline hidden style="width:100%;border-radius:12px"></video>
<p id="liveHint" class="small" role="status"></p>
<p id="pairErr" class="err" role="alert"></p>
<p class="small">🔒 Diese Seite gibt es nur über Tailscale – die Verbindung ist verschlüsselt. Ja/Nein-Freigaben, Löschen, Senden und Herunterfahren gehen nur direkt am Laptop.</p>
</section>
<section id="chat" class="stack" hidden>
<div id="log" aria-live="polite"></div>
<p id="busy" class="small" hidden>Jarvis denkt nach … (du kannst Chrome verlassen – die Antwort wartet hier auf dich)</p>
<form id="chatForm"><button id="mic" type="button" aria-label="Sprechen" hidden>🎤</button><button id="cam" type="button" aria-label="Foto an Jarvis">📷</button><button id="live" type="button" aria-label="Live-Sehen ein oder aus">👁 Live-Sehen</button><textarea id="msg" maxlength="2000" placeholder="Frag Jarvis … (oder 📷 für ein Foto)" aria-label="Nachricht an Jarvis"></textarea><button id="send" type="submit">Senden</button></form>
<input id="file" type="file" accept="image/*" capture="environment" hidden>
<p id="micHint" class="small" hidden>🎤 Den Mikrofon-Knopf gibt es nur über die sichere Adresse${secure ? `: <a href="${secure}">${secure}</a> (dort einmal neu koppeln)` : ' (https)'}. Bis dahin: Mikrofon-Taste auf der Handy-Tastatur.</p>
<label class="row small"><input id="speak" type="checkbox" checked> Antworten vorlesen</label>
<label class="row small" id="talkRow" hidden><input id="talk" type="checkbox"> 🗣 Gespräch: nach jeder Antwort hört das Mikrofon wieder zu („Stopp“ beendet)</label>
<div class="stack" style="border:1px solid #1d5a73;border-radius:12px;padding:10px">
<b>📍 Geräte finden</b>
<p id="ringBanner" class="err" hidden>🔔 Dein Laptop sucht dich! <button id="ringStop" type="button">Stopp</button></p>
<label class="row small"><input id="shareLoc" type="checkbox"> Standort mit dem Laptop teilen (nur solange diese Seite offen ist)</label>
<p id="locHint" class="small" hidden></p>
<p id="locStatus" class="small">Standort: noch nicht gesendet.</p>
<p id="laptopStatus" class="small">Laptop: prüfe …</p>
<div style="display:flex;gap:8px;flex-wrap:wrap"><button id="locNow" type="button">Standort jetzt senden</button><button id="ringLaptop" type="button">🔔 Laptop klingeln lassen</button></div>
<p class="small">Ehrlich: Klingeln und Standort gehen nur, solange diese Seite im Browser offen ist. Der Standort bleibt nur auf deinem Laptop (verschlüsselt, keine Cloud) – gespeichert wird nur der letzte Standort.</p>
</div>
<label class="row small">Stimme <select id="voice" aria-label="Stimme"><option value="">Standard</option></select> Tempo <input id="rate" type="range" min="0.7" max="1.4" step="0.1" aria-label="Sprechtempo"></label>
</section>
</main><script nonce="${nonce}">${js}</script></body></html>`;
}
