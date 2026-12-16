/* === PROOF STORIES, NEW-WISH PILL, MORE DETAILS === */
const chTime=x=>{let d=new Date(x),n=new Date(),t=d.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});return d.toDateString()===n.toDateString()?t:d.toLocaleDateString([],{month:'short',day:'numeric'})+', '+t};
function fillMore(o){$('m-name').textContent=o.name||'';$('m-age').textContent=o.age||'Not shared yet';$('m-gen').textContent=o.gender||'Not shared yet';$('m-cty').textContent=o.country||'Not shared yet';$('m-biz-r').style.display=o.business?'':'none';$('m-biz').textContent=o.business||'';$('ms').classList.add('sh')}
function moreFor(w){fillMore(w.owner||acc)}
async function newCheck(){if(document.hidden||!feedList||!feedList.length)return;let s6=$('s6');if(!s6.classList.contains('on')||s6.classList.contains('wp'))return;try{let since=feedList.reduce((m,x)=>Math.max(m,x.ts||0),0);let n=await W.newerCount(new Date(since).toISOString());$('nw').classList.toggle('sh',n>0)}catch(e){}}
setInterval(newCheck,90000);
$('nw').onclick=()=>{$('nw').classList.remove('sh');openFeed(null,0,false,true)};
const evSeen=()=>{try{return JSON.parse(localStorage.getItem('wgEv')||'{}')}catch(e){return {}}};
const hasEv=w=>!!(w.done&&(w.evAt||(w.ev&&w.ev.length)));
const evNew=w=>!!(w.done&&w.ev&&w.ev.length&&evSeen()[w.id]!==w.evAt);
let EV=null,EVC=null,evT=0;
function avatarTap(w){if(hasEv(w))evView(w)}
function evView(w){document.querySelectorAll('#fd video').forEach(v=>v.pause());if(w.ev&&w.ev.length){openMedia(w.ev,0);let vw=$('vw');if(vw){if(w.evText){$('proofcap').textContent=w.evText;vw.dataset.proof='1'}}}else{EV={w};$('ev-m').innerHTML='';$('ev-bar').innerHTML='';$('ev-t').textContent=w.evText||'';$('evw').classList.add('sh')}}
function evClose(){EV=null;$('evw').classList.remove('sh');try{document.querySelectorAll('#fd .wi').forEach(c=>{if(c.a)play(c)})}catch(e){}}
function evStep(){}
function evWatch(){if(!EVC)return;let w=EVC.w;evCancel();evView(w)}
function evOpen(id){let w=wc[id];if(!w)return;if(!w.done)return toast('You can post proof after you tick your wish as granted.');EVC={w,files:[]};$('ev-tx').value=w.evText||'';evPrev();$('ev-del').style.display=$('ev-watch').style.display=hasEv(w)?'':'none';$('evc').classList.add('sh')}
function evPrev(){let w=EVC.w,l=EVC.files.length?EVC.files.map(f=>({url:URL.createObjectURL(f),type:f.type.startsWith('video')?'video':'image'})):(w.ev||[]);$('ev-pv').innerHTML=l.length?l.map(m=>m.type==='video'?'<video src="'+m.url+'" muted></video>':'<img src="'+m.url+'">').join(''):'<small>No proof yet.</small>'}
$('ev-file').onchange=e=>{let fs=[...e.target.files];e.target.value='';if(!EVC)return;let keep=EVC.files.concat(fs);if(keep.filter(f=>f.type.startsWith('image')).length>2||keep.filter(f=>f.type.startsWith('video')).length>1){toast('Maximum 2 photos and 1 video.');return}EVC.files=keep;evPrev()};
function evCancel(){$('evc').classList.remove('sh');EVC=null}
async function evRefresh(w){await loadMine();if(feedList)feedList=feedList.map(x=>x.id===w.id?(wc[w.id]||x):x);if($('s6').classList.contains('on')&&wcur)openWish(w.id)}
async function evPost(){if(!EVC)return;let w=EVC.w,f=EVC.files,have=w.ev||[],ph=f.filter(x=>x.type.startsWith('image')).length,vi=f.filter(x=>x.type.startsWith('video')).length;if(!f.length&&!have.length&&!$('ev-tx').value.trim())return toast('Add a photo, a video or some text. You cannot post nothing.');try{await W.postEvidence(w.id,{text:$('ev-tx').value.trim(),files:f,old:have});evCancel();await evRefresh(w);toast('Proof posted. People will see "My wish is fulfilled" next to your picture.')}catch(e){alert(friendly(e))}}
async function evDelete(){if(!EVC)return;let w=EVC.w;try{await W.deleteEvidence(w.id,w.ev);evCancel();await evRefresh(w);toast('Proof removed.')}catch(e){alert(friendly(e))}}
/* === GUEST MODE: new visitors see the scroll first === */
const guestLikes=()=>{try{return JSON.parse(localStorage.getItem('wgGL')||'[]')}catch(e){return []}};
function guestLike(id,on){try{let l=guestLikes().filter(x=>x!==id);if(on)l.push(id);localStorage.setItem('wgGL',JSON.stringify(l));if(on&&!localStorage.getItem('wgGLt')){localStorage.setItem('wgGLt','1');toast('Create a free account so your likes count.')}}catch(e){}}
async function syncGuestLikes(){try{let l=guestLikes();if(!l.length||!acc||acc.guest)return;for(const id of l){try{await sb.from('likes').insert({wish_id:id,user_id:acc.uid})}catch(e){}}localStorage.removeItem('wgGL')}catch(e){}}
function setNudge(id){try{let s=JSON.parse(localStorage.getItem('wgNudge')||'{}');s[id]=Date.now()+300000;localStorage.setItem('wgNudge',JSON.stringify(s))}catch(e){}}
function clearNudge(id){try{let s=JSON.parse(localStorage.getItem('wgNudge')||'{}');delete s[id];localStorage.setItem('wgNudge',JSON.stringify(s))}catch(e){}}
function checkNudge(){try{if(!acc||acc.guest||document.hidden)return;let s=JSON.parse(localStorage.getItem('wgNudge')||'{}');let now=Date.now();for(const id of Object.keys(s)){if(s[id]>now)continue;let w=wc[id];clearNudge(id);if(!w||w.granter_id!==acc.uid||w.done)continue;let p=$('nudge');p.textContent='Press call to chat with the wisher';p.onclick=()=>{p.classList.remove('sh');openChat(w,'granter')};p.classList.add('sh');setTimeout(()=>p.classList.remove('sh'),9000);break}}catch(e){}}
setInterval(checkNudge,20000);
function gate(msg){ask((msg||'Create a free account to do this.')+' It only takes a minute, and posting wishes is free.',0,()=>{acc=null;go(1)},'Create account')}
function goPost(){openComposer()}
function goLogin(){acc=null;go(10)}
function goBrowse(){acc={uid:'guest',name:'',pic:'',guest:true};openFeed(null,0,false,false)}
let UI=false;
const uiOn=()=>{if(UI)return;UI=true;document.querySelectorAll('#fd video').forEach(v=>{if(!v.paused)v.muted=false})};
['pointerdown','touchend','keydown','click'].forEach(t=>addEventListener(t,uiOn,{capture:true,passive:true}));
/* === LIVE UPDATES: no refresh needed === */
let liveFeedCh=null,liveStatsCh=null,liveMeCh=null,stT=0,mineT=0,tpT=0;
$('nn').onclick=()=>{$('nn').classList.remove('sh');checkNotifs(true)};
function unlDismiss(id,el){try{let d=JSON.parse(localStorage.getItem('wgUnl')||'{}');d[id]=Date.now();localStorage.setItem('wgUnl',JSON.stringify(d))}catch(e){}el.closest('.nc').remove();if(!$('nt-grid').children.length)leaveNotifs()}
function feedEvents(){try{if(liveFeedCh)return;liveFeedCh=W.sb.channel('wishes-feed').on('broadcast',{event:'new_wish'},({payload})=>{if(!payload||(acc&&payload.owner===acc.uid))return;let s6=$('s6');if(feedList&&s6.classList.contains('on')&&!s6.classList.contains('wp'))$('nw').classList.add('sh')}).on('broadcast',{event:'wish_deleted'},({payload})=>wishGone(payload&&payload.id)).on('broadcast',{event:'wish_changed'},({payload})=>wishChanged(payload&&payload.id)).subscribe()}catch(e){}}
function wishGone(id){if(!id)return;if(feedList)feedList=feedList.filter(x=>x.id!==id);ws=(ws||[]).filter(x=>x.id!==id);delete wc[id];let c=[...fd.children].find(x=>x.w&&x.w.id===id);if(c&&!c.classList.contains('wp')){c.remove();if(!fd.children.length)fd.innerHTML='<div class="em">No wishes yet.</div>'}try{if($('s5').classList.contains('on'))draw()}catch(e){}}
async function wishChanged(id){try{if(!id||!(wc[id]||(feedList&&feedList.some(x=>x.id===id))))return;let row=await W.wishRow(id);if(!row)return wishGone(id);let w=adapt(row);await hydrate([w]);if(feedList)feedList=feedList.map(x=>x.id===id?w:x);ws=(ws||[]).map(x=>x.id===id?w:x);let old=[...fd.children].find(x=>x.w&&x.w.id===id);if(old&&!old.classList.contains('wp')&&!EV){let nw=card(w);fd.replaceChild(nw,old);io1.observe(nw);io2.observe(nw)}if($('s5').classList.contains('on'))draw()}catch(e){}}
function liveStats(list){try{if(liveStatsCh){W.sb.removeChannel(liveStatsCh);liveStatsCh=null}let ids=(list||[]).slice(0,50).map(w=>w.id);if(!ids.length)return;let f='wish_id=in.('+ids.join(',')+')';liveStatsCh=W.sb.channel('feedstats').on('postgres_changes',{event:'INSERT',schema:'public',table:'likes',filter:f},statsSoon).on('postgres_changes',{event:'INSERT',schema:'public',table:'comments',filter:f},statsSoon).subscribe()}catch(e){}}
function statsSoon(){clearTimeout(stT);stT=setTimeout(refreshStats,350)}
async function refreshStats(){if(!feedList||document.hidden||!$('s6').classList.contains('on')||$('cm').classList.contains('sh'))return;try{await hydrate(feedList);[...fd.children].forEach(c=>{if(c.w)upd(c)})}catch(e){}}
setInterval(refreshStats,20000);
function liveMine(){try{if(liveMeCh||!acc||acc.guest)return;liveMeCh=W.sb.channel('mine-'+acc.uid).on('postgres_changes',{event:'*',schema:'public',table:'wishes',filter:'wisher_id=eq.'+acc.uid},()=>{clearTimeout(mineT);mineT=setTimeout(async()=>{try{await loadMine()}catch(e){}},300)}).subscribe()}catch(e){}}
function liveProfile(){Object.values(wc).forEach(w=>{if(w.owner&&w.owner.uid===acc.uid)Object.assign(w.owner,{name:acc.name,country:acc.country,age:acc.age,gender:acc.gender,pic:avatarFor(acc)})});try{draw()}catch(e){}}
function liveGranter(){Object.values(wc).forEach(w=>{if(w.granter&&w.granter_id===acc.uid&&gAcc)Object.assign(w.granter,{name:gAcc.name,business:gAcc.business,pic_url:gAcc.pic_url})})}
function chTyping(on){let l=$('ch-list'),t=document.getElementById('ch-tp');if(!on){t&&t.remove();return}if(!t){t=document.createElement('div');t.id='ch-tp';t.className='ch-msg granter';t.innerHTML='<div class="ch-bubble typ"><i></i><i></i><i></i></div>';l.append(t);l.scrollTop=l.scrollHeight}}
function showTyping(){if(!curChat)return;curChat.typ=true;$('ch-typing').innerHTML='Typing . . .';chTyping(true);clearTimeout(tpT);tpT=setTimeout(()=>{if(curChat){curChat.typ=false;chTyping(false);$('ch-typing').innerHTML=curChat.live?'<span style="color:#22c55e">● Live</span>':''}},3200)}
function dailyTip(){try{if(!acc||acc.guest)return;if(acc.age&&acc.country&&acc.gender&&acc.pic)return;let d=new Date().toDateString();if(localStorage.getItem('wgDaily')===d)return;localStorage.setItem('wgDaily',d);let t=$('daily');t.classList.remove('sh');void t.offsetWidth;t.classList.add('sh');setTimeout(()=>t.classList.remove('sh'),5200)}catch(e){}}
async function dailyPos(){try{if(!acc||acc.guest)return;let d=new Date().toDateString();if(localStorage.getItem('wgPos')===d)return;let g=await W.myGranter();let msg;if(!g){msg='You are not on the competition board yet. Chat with wishers, fulfil their wishes and climb the board.'}else{let r=await W.myRank(acc.uid);msg=r&&r.position?'Your position on the competition board is number '+r.position+'. Chat with wishers, fulfil their wishes and keep climbing.':'Chat with wishers, fulfil their wishes and get to climb the competition board.'}localStorage.setItem('wgPos',d);let t=$('daily');t.textContent=msg;t.classList.remove('sh');void t.offsetWidth;t.classList.add('sh');setTimeout(()=>t.classList.remove('sh'),6500)}catch(e){}}

const LOOKS=[['normal','Normal','none'],['bw','Black and White','grayscale(1) contrast(1.1)'],['sepia','Sepia','sepia(.85)'],['vivid','Vivid','saturate(1.7) contrast(1.1)'],['warm','Warm Sunset','sepia(.35) saturate(1.4) brightness(1.05)'],['cool','Cool Blue','hue-rotate(190deg) saturate(.9) brightness(.95)'],['vintage','Vintage Film','sepia(.4) contrast(.85) brightness(1.05) grayscale(.3)'],['blur','Soft Blur','blur(1.5px) brightness(1.05)'],['neon','Neon Glow','contrast(1.5) saturate(2.2) brightness(1.1)'],['sketch','Sketch','grayscale(1) contrast(2.6) brightness(1.2)']];
const LOOK_IDS=LOOKS.map(x=>x[0]);

/* ===== NEW POSTING: snap, upload, write, looks, title, watermark ===== */
let CP={items:[],mode:'photo',look:null,done:false,stream:null,rec:null,raf:0,secs:0,timer:0,preview:0,drag:null};
const lookFilter=id=>{const l=LOOKS.find(x=>x[0]===id);return l&&l[2]!=='none'?l[2]:''};
function openComposer(){ew=0;CP.items.forEach(i=>i.url&&URL.revokeObjectURL(i.url));CP={items:[],mode:'photo',look:null,done:false,stream:CP.stream,rec:null,raf:0,secs:0,timer:0,preview:0,drag:null};$('cp-title').value='';$('cp-words').value='';$('cp-caption').value='';$('cp-looks').innerHTML=LOOKS.map(l=>'<button class="cp-look" data-l="'+l[0]+'" onclick="cpPick(\''+l[0]+'\')">'+l[1]+'</button>').join('');go(14);cpMode('photo')}
function cpPick(id){CP.look=id;document.querySelectorAll('.cp-look').forEach(b=>b.classList.toggle('on',b.dataset.l===id));cpRender()}
function cpMode(m){if(CP.rec)cpStopRec();CP.mode=m;CP.items.forEach(i=>i.url&&URL.revokeObjectURL(i.url));CP.items=[];CP.done=false;CP.preview=0;document.querySelectorAll('.cp-modes b').forEach(b=>b.classList.toggle('on',b.dataset.m===m));cpCam(m!=='text');cpRender()}
async function cpCam(on){try{if(!on){if(CP.stream){CP.stream.getTracks().forEach(t=>t.stop());CP.stream=null}$('cp-cam').srcObject=null;return}if(CP.stream){$('cp-cam').srcObject=CP.stream;return}if(!navigator.mediaDevices)return toast('This phone cannot open the camera here. Use Upload.');let s;try{s=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'},audio:true})}catch(e){s=await navigator.mediaDevices.getUserMedia({video:true,audio:false})}CP.stream=s;$('cp-cam').srcObject=s}catch(e){toast('Allow the camera to snap your wish, or use Upload.')}}
function cpRender(){const text=CP.mode==='text',hasItems=CP.items.length>0,review=!text&&CP.done;
 $('cp-cam').hidden=text||review;$('cp-text').hidden=!text;$('cp-review').hidden=!review;$('cp-bar').hidden=text||review;
 $('cp-after').hidden=!(review||text);$('cp-caption').hidden=text;$('cp-done').hidden=text||review||!hasItems;
 $('cp-rec').hidden=!CP.rec;$('cp-ttl').hidden=!(review||text);
 $('cp-ttl-t').textContent=$('cp-title').value.trim()||'Your title';
 $('cp-post').disabled=text?!(CP.look&&$('cp-words').value.trim()&&$('cp-title').value.trim()):!(review&&hasItems&&$('cp-title').value.trim());
 document.querySelectorAll('.cp-look').forEach(b=>b.classList.toggle('on',b.dataset.l===CP.look));
 if(review)cpShowPreview();
 cpApplyLook()}
function cpApplyLook(){const f=lookFilter(CP.look);$('cp-cam').style.filter=f;$('cp-media').style.filter=f}
function cpShowPreview(){const i=CP.items[CP.preview];$('cp-media').innerHTML=i?(i.type==='video'?'<video src="'+i.url+'" autoplay loop muted playsinline></video>':'<img src="'+i.url+'">'):'';cpApplyLook()}
function cpCycle(){if(CP.items.length>1){CP.preview=(CP.preview+1)%CP.items.length;cpShowPreview()}}
function cpWatermark(x,w,h){x.save();const fs=Math.round(w*0.05);x.font='800 '+fs+'px sans-serif';const t='WIGRANTE',tw=x.measureText(t).width,pad=fs*0.5,bx=w-tw-pad*3,by=h-fs*2.2;x.fillStyle='rgba(0,0,160,.7)';x.fillRect(bx-pad,by-fs*0.25,tw+pad*2,fs*1.5);x.fillStyle='#fff';x.textBaseline='middle';x.fillText(t,bx,by+fs*0.5);x.restore()}
function cpShot(){if(CP.mode==='video'){if(CP.rec)cpStopRec();else cpStartRec();return}if(CP.mode!=='photo')return;if(CP.items.length>=2)return toast('Two photos is the limit. Tap Done.');const v=$('cp-cam');if(!v.videoWidth)return toast('Camera is starting, try again.');const c=document.createElement('canvas');c.width=v.videoWidth;c.height=v.videoHeight;const x=c.getContext('2d');x.drawImage(v,0,0);cpWatermark(x,c.width,c.height);c.toBlob(b=>{CP.items.push({blob:b,type:'image',url:URL.createObjectURL(b)});CP.done=false;cpRender()},'image/jpeg',.9)}
function cpStartRec(){if(!CP.stream)return toast('Camera is not ready yet.');if(CP.items.length)return toast('One wish is either one video or up to two photos. Retake first.');const v=$('cp-cam');const w=720,h=Math.round(720*((v.videoHeight/v.videoWidth)||16/9));const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');const draw=()=>{if(!CP.rec)return;x.drawImage(v,0,0,w,h);cpWatermark(x,w,h);CP.raf=requestAnimationFrame(draw)};const out=c.captureStream(30);CP.stream.getAudioTracks().forEach(t=>out.addTrack(t));const mt=['video/webm;codecs=vp8,opus','video/webm','video/mp4'].find(t=>window.MediaRecorder&&MediaRecorder.isTypeSupported(t))||'';let chunks=[];const rec=new MediaRecorder(out,mt?{mimeType:mt}:{});rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};rec.onstop=()=>{cancelAnimationFrame(CP.raf);clearInterval(CP.timer);const type=(rec.mimeType||mt||'video/webm').split(';')[0];const b=new Blob(chunks,{type});CP.rec=null;CP.items=[{blob:b,type:'video',url:URL.createObjectURL(b)}];CP.done=true;CP.preview=0;cpRender()};CP.rec=rec;CP.secs=0;$('cp-rec').textContent='0:00 / 0:15';CP.timer=setInterval(()=>{CP.secs++;$('cp-rec').textContent='0:'+String(CP.secs).padStart(2,'0')+' / 0:15';if(CP.secs>=15)cpStopRec()},1000);rec.start();requestAnimationFrame(draw);$('cp-shot').style.background='#b00020';cpRender()}
function cpStopRec(){if(CP.rec&&CP.rec.state!=='inactive'){CP.rec.stop();$('cp-shot').style.background=''}}
function videoLen(f){return new Promise(res=>{const v=document.createElement('video');v.preload='metadata';v.onloadedmetadata=()=>{res(v.duration);URL.revokeObjectURL(v.src)};v.onerror=()=>res(0);v.src=URL.createObjectURL(f)})}
document.addEventListener('DOMContentLoaded',()=>{});
$('cp-file').onchange=async e=>{const fs=[...e.target.files];e.target.value='';for(const f of fs){const isV=f.type.startsWith('video');if(CP.items.length&&(isV||CP.items[0].type==='video')){toast('One wish is either one video or up to two photos.');break}if(isV){const d=await videoLen(f);if(d>15.5){toast('That video is longer than 15 seconds. Trim it first, or pick a shorter one.');continue}}else if(CP.items.length>=2){toast('Two photos is the limit.');break}CP.items.push({blob:f,type:isV?'video':'image',url:URL.createObjectURL(f)});if(isV)break}if(CP.items.length){CP.mode=CP.items[0].type==='video'?'video':'photo';CP.done=true;CP.preview=0;document.querySelectorAll('.cp-modes b').forEach(b=>b.classList.toggle('on',b.dataset.m===CP.mode));cpRender()}};
function cpDone(){if(CP.items.length){CP.done=true;CP.preview=0;cpRender()}}
function cpRetake(){CP.items.forEach(i=>i.url&&URL.revokeObjectURL(i.url));CP.items=[];CP.done=false;CP.preview=0;if(CP.mode==='text')$('cp-words').value='';cpRender()}
function cpBack(){cpStopRec();cpCam(false);CP.items.forEach(i=>i.url&&URL.revokeObjectURL(i.url));CP.items=[];go(acc?(acc.guest?6:5):1)}
function titlePos(){const el=$('cp-ttl'),r=$('cp-stage').getBoundingClientRect();return {x:+((el.getBoundingClientRect().left-r.left)/r.width*100).toFixed(1),y:+((el.getBoundingClientRect().top-r.top)/r.height*100).toFixed(1)}}
function cpPost(){const text=CP.mode==='text';const title=$('cp-title').value.trim();if(!title)return toast('Give your wish a title first.');let body,files=[];if(text){body=$('cp-words').value.trim();if(!body)return toast('Write what you want first.');if(!CP.look)return toast('Pick a look for your words.')}else{if(!CP.items.length)return toast('Snap or upload something first.');body=$('cp-caption').value.trim();files=CP.items.map(i=>i.blob)}
 pw={title,text:body,files,look:text?CP.look:(CP.look||'normal'),tpos:titlePos()};
 if(acc&&!acc.guest)fin();else go(4)}
$('cp-ttl').addEventListener('pointerdown',e=>{CP.drag=true;$('cp-ttl').setPointerCapture(e.pointerId)});
$('cp-ttl').addEventListener('pointermove',e=>{if(!CP.drag)return;const st=$('cp-stage').getBoundingClientRect(),el=$('cp-ttl');const x=Math.max(0,Math.min(st.width-el.offsetWidth,e.clientX-st.left-el.offsetWidth/2)),y=Math.max(0,Math.min(st.height-el.offsetHeight,e.clientY-st.top-el.offsetHeight/2));el.style.left=x+'px';el.style.top=y+'px'});
$('cp-ttl').addEventListener('pointerup',()=>{CP.drag=null});
$('cp-ttl').addEventListener('pointercancel',()=>{CP.drag=null});
function eye(id,b){let i=$(id);i.type=i.type==='password'?'text':'password';b.textContent=i.type==='password'?'SHOW':'HIDE'}
boot();
