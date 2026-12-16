/* WIGRANTE connection layer (Stage 1). Load AFTER the Supabase script:
   <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js"></script>
   <script src="wigrante-api.js"></script>
   Everything is on window.W. Keys below are PUBLIC keys: safe to be in the page. */

const SUPABASE_URL = "https://ezegofsvlfdklyyduafe.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImV6ZWdvZnN2bGZka2x5eWR1YWZlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQ5NDUxMTAsImV4cCI6MjExMDUyMTExMH0.de6BztB3ZJN0ay_F-lMEUjaoWx-Z3MfA59GWT4OOCG0";
const PAYSTACK_PUBLIC_KEY = "pk_live_65fc19152884ec5c6306fdd96ade3f9f3f0faa9e";

const tf = (u, o = {}) => { const big = String(u).includes("/storage/"); const c = new AbortController(); const t = setTimeout(() => c.abort(), big ? 180000 : 20000); if (o.signal && o.signal.addEventListener) o.signal.addEventListener("abort", () => c.abort()); return fetch(u, { ...o, signal: c.signal }).finally(() => clearTimeout(t)); };
const sb = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { global: { fetch: tf } });
const AV_COLS=[['#3b6fff','#0000a0'],['#ff8a5c','#b8431a'],['#22c55e','#0d6b36'],['#a855f7','#5b21b6'],['#f5b301','#8a6100'],['#14b8a6','#0b5e58']];
function avatarFor(o){if(o&&(o.pic_url||o.pic))return o.pic_url||o.pic;const n=String((o&&o.name)||'');const m=n.match(/\d+/);const label=(m?m[0]:(n.trim()[0]||'?')).toUpperCase().replace(/[<&>"']/g,'');const c=AV_COLS[(m?parseInt(m[0],10):n.length)%AV_COLS.length];const svg="<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 120'><defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='"+c[0]+"'/><stop offset='1' stop-color='"+c[1]+"'/></linearGradient></defs><rect width='120' height='120' fill='url(#g)'/><text x='60' y='60' dy='.36em' text-anchor='middle' font-family='sans-serif' font-weight='800' font-size='"+(label.length>3?24:40)+"' fill='#fff' stroke='rgba(0,0,40,.35)' stroke-width='2'>"+label+"</text></svg>";return 'data:image/svg+xml;utf8,'+encodeURIComponent(svg)}
const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
const rmFiles = async list => { const p = list.map(m => (m.url || "").split("/object/public/media/")[1]).filter(Boolean); if (p.length) await sb.storage.from("media").remove(p).catch(() => {}); };

const W = {
  sb, PAYSTACK_PUBLIC_KEY,

  /* ---------- LOGIN ---------- */
  async user() { const { data } = await sb.auth.getSession(); return data.session ? data.session.user : null; },
  async signUp(email, password) { const r = await sb.auth.signUp({ email, password }); if (r.error) throw new Error(/regist|exist/i.test(r.error.message) ? "This email already has an account. Go back and tap LOG IN." : r.error.message); if (!r.data.session) throw new Error("Please confirm your email first, then tap LOG IN."); return r.data.user; },
  async signIn(email, password) { const r = await sb.auth.signInWithPassword({ email, password }); if (r.error) throw new Error(/invalid login/i.test(r.error.message) ? "Wrong email or password." : r.error.message); return r.data.user; },
  async signOut() { await sb.auth.signOut(); },

  /* ---------- FILES (photos / videos go to Storage, not the database) ---------- */
  async upload(file, uid) {
    if (file.type && file.type.startsWith("video/") && file.size > 35 * 1048576) throw new Error("This video is too big. Please choose a shorter video (under 35 MB).");
    if (file.type && file.type.startsWith("image/") && file.type !== "image/gif") file = await shrink(file, 1080);
    if (file.type && file.type.startsWith("video/") && file.size > 35 * 1048576) throw new Error("This video is too big. Please choose a shorter video (under 35 MB).");
    const ext = (file.name && file.name.includes(".") ? file.name.split(".").pop() : (file.type.split("/")[1] || "bin")).toLowerCase();
    const path = `${uid}/${(crypto.randomUUID ? crypto.randomUUID() : Date.now() + "-" + Math.random().toString(36).slice(2))}.${ext}`;
    ok(await sb.storage.from("media").upload(path, file, { contentType: file.type }));
    return { url: sb.storage.from("media").getPublicUrl(path).data.publicUrl, type: file.type.startsWith("video") ? "video" : "image" };
  },
  async uploadAll(files, uid) { return Promise.all(files.map(f => W._up(f, uid))); },

  /* ---------- WISHING ACCOUNT ---------- */
  async myProfile() { const u = await W.user(); if (!u) return null; return ok(await sb.from("profiles").select("*").eq("id", u.id).maybeSingle()); },
  async saveProfile(p, picFile) {          // p = {name,country,age,gender}; picFile optional File/Blob
    const u = await W.user(); if (!u) throw new Error("Please log in first.");
    let pic_url = p.pic_url;
    if (picFile) pic_url = (await W.upload(picFile, u.id)).url;
    const row = { country: p.country || null, age: p.age ? +p.age : null, gender: p.gender || null, pic_url: pic_url || null };
    if (p.name) row.name = p.name;
    const have = await W.myProfile();
    if (have) ok(await sb.from("profiles").update(row).eq("id", u.id));
    else ok(await sb.from("profiles").insert({ id: u.id, ...row }));
    const gr = await W.myGranter(); if (gr) { const gu = { country: row.country, age: row.age, gender: row.gender, pic_url: row.pic_url }; if (row.name) gu.name = row.name; ok(await sb.from("granters").update(gu).eq("user_id", u.id)); }
    return W.myProfile();
  },
  async deleteAccount() { ok(await sb.rpc("delete_account")); await sb.auth.signOut(); },
  ping() { if (document.hidden) return; const t = Date.now(); W.user().then(u => u && sb.from("profiles").update({ last_seen: new Date().toISOString() }).eq("id", u.id)).then(r => { W.lat = Date.now() - t; W.bad = r && r.error ? (W.bad || 0) + 1 : 0; }).catch(() => { W.bad = (W.bad || 0) + 1; }); },
  isOnline(p) { return !!p && !!p.last_seen && Date.now() - new Date(p.last_seen).getTime() < 150000; },

  /* ---------- WISHES ---------- */
  WISH_SELECT: "*, owner:profiles!wishes_wisher_id_fkey(id,name,country,age,gender,pic_url,last_seen)",
  async createWish({ title, body, files }) {  // files = real File objects (max 2 photos + 1 video)
    const u = await W.user(); const media = await W.uploadAll(files || [], u.id);
    try { return ok(await sb.from("wishes").insert({ wisher_id: u.id, title, body, media }).select().single()); }
    catch (e) { if (/WISH_LIMIT/.test(e.message)) e.limit = true; if (/DAILY_LIMIT/.test(e.message)) e.daily = true; throw e; }   // limit = time to pay $2 for 20 more
  },
  async editWish(id, { title, body, keep, files }) {   // keep = media already saved, files = new File objects
    const u = await W.user(); const media = [...(keep || []), ...(await W.uploadAll(files || [], u.id))];
    return ok(await sb.from("wishes").update({ title, body, media }).eq("id", id).select().single());
  },
  async deleteWish(id) { ok(await sb.from("wishes").delete().eq("id", id)); },
  async myWishes() { const u = await W.user(); return ok(await sb.from("wishes").select(W.WISH_SELECT).eq("wisher_id", u.id).order("created_at", { ascending: false })); },
  async feed(n = 30) { return ok(await sb.rpc("feed", { n }).select(W.WISH_SELECT)).sort(() => Math.random() - 0.5); },
  async search(q) { return ok(await sb.rpc("search_wishes", { q }).select(W.WISH_SELECT)); },
  async setBackground(id, bg) { ok(await sb.from("wishes").update({ background: bg }).eq("id", id)); },

  /* ---------- CHAT ---------- */
  async messages(wishId) { return ok(await sb.from("messages").select("*").eq("wish_id", wishId).order("created_at")); },
  async sendMsg(wishId, body, media) { const u = await W.user(); return ok(await sb.from("messages").insert({ wish_id: wishId, sender_id: u.id, body, media }).select().single()); },
  async editMsg(id, body, media) { ok(await sb.from("messages").update({ body, media, edited_at: new Date().toISOString() }).eq("id", id)); },
  async delMsg(id) { ok(await sb.from("messages").delete().eq("id", id)); },
  async markRead(wishId) { await sb.rpc("mark_read", { p_wish: wishId }); },
  async unread() { const u = await W.user(); return ok(await sb.from("messages").select("wish_id").is("read_at", null).neq("sender_id", u.id)); },
  subscribe(wishId, onMsg, onTyping) {
    return sb.channel("chat-" + wishId)
      .on("postgres_changes", { event: "*", schema: "public", table: "messages", filter: "wish_id=eq." + wishId }, () => onMsg())
      .on("broadcast", { event: "typing" }, ({ payload }) => onTyping(payload.uid))
      .subscribe();
  },
  typing(ch, uid) { ch.send({ type: "broadcast", event: "typing", payload: { uid } }); },
  unsub(ch) { sb.removeChannel(ch); },
  async myGranter() { const u = await W.user(); return ok(await sb.from("granters").select("*").eq("user_id", u.id).maybeSingle()); },
  async granterInfo(id) { return ok(await sb.from("granters").select("*").eq("user_id", id).maybeSingle()); },
  async profileInfo(id) { return ok(await sb.from("profiles").select("*").eq("id", id).maybeSingle()); },
  async report(wishId) { const u = await W.user(); ok(await sb.from("reports").insert({ wish_id: wishId, reporter_id: u.id })); },

  async wishGranter(id) { return ok(await sb.from("wishes").select("granter_id").eq("id", id).single()).granter_id; },
  async ranking() { return ok(await sb.from("ranking").select("*").order("position").limit(100)); },
  async myRank(uid) { return ok(await sb.from("ranking").select("position,fulfilled").eq("user_id", uid).maybeSingle()); },

  async saveGranter(g, picFile) {
    const u = await W.user(); let pic_url = g.pic_url;
    if (picFile) pic_url = (await W.upload(picFile, u.id)).url;
    const row = { name: g.name || "New user", country: g.country || null, age: g.age ? +g.age : null, gender: g.gender || null, business: g.business, pic_url: g.pic_url || null };
    if (await W.myGranter()) ok(await sb.from("granters").update(row).eq("user_id", u.id));
    else ok(await sb.from("granters").insert({ user_id: u.id, ...row }));
    return W.myGranter();
  },
  async deleteGranter() { const u = await W.user(); ok(await sb.from("granters").delete().eq("user_id", u.id)); },
  async ownedBgs() { return ok(await sb.from("owned_backgrounds").select("background")).map(x => x.background); },

  async notifs() { return ok(await sb.from("notifications").select("*").order("created_at", { ascending: false })); },
  async delNotifs(ids) { ok(await sb.from("notifications").delete().in("id", ids)); },
  async fulfilled() { const u = await W.user(); const p = ok(await sb.from("points").select("wisher_id").eq("granter_id", u.id).order("created_at", { ascending: false })); const ids = [...new Set(p.map(x => x.wisher_id).filter(Boolean))]; if (!ids.length) return []; return ok(await sb.from("profiles").select("id,name,country,age,gender,pic_url").in("id", ids)).map(o => ({ id: o.id, owner: o })); },
  async setDone(id, d) { ok(await sb.rpc("set_done", { p_wish: id, p_done: d })); },
  async unlockable() { return ok(await sb.rpc("my_unlockable")); },
  async releaseLock(id) { ok(await sb.rpc("release_lock", { p_wish: id })); },

  async grantersFor(ids) { return ok(await sb.from("granters").select("user_id,name,business,pic_url").in("user_id", ids)); },
  async pointCount() { const u = await W.user(); const r = await sb.from("points").select("wish_id", { count: "exact", head: true }).eq("granter_id", u.id); return r.count || 0; },

  async typingPing(wishId, kind) { const u = await W.user(); ok(await sb.from("typing").upsert({ wish_id: wishId, user_id: u.id, kind, at: new Date().toISOString() })); },
  async typingNow(wishId, kind) { const u = await W.user(); return ok(await sb.from("typing").select("user_id").eq("wish_id", wishId).eq("kind", kind).neq("user_id", u.id).gt("at", new Date(Date.now() - 4000).toISOString())).length > 0; },
  async lastSeen(id) { const r = ok(await sb.from("profiles").select("last_seen").eq("id", id).maybeSingle()); return r && r.last_seen; },
  async myReport(wishId) { const u = await W.user(); return ok(await sb.from("reports").select("wish_id").eq("wish_id", wishId).eq("reporter_id", u.id)).length > 0; },
  async unreport(wishId) { const u = await W.user(); ok(await sb.from("reports").delete().eq("wish_id", wishId).eq("reporter_id", u.id)); },

  async lockCount() { const u = await W.user(); const r = await sb.from("lock_log").select("wish_id", { count: "exact", head: true }).eq("user_id", u.id); return r.count || 0; },
  async freeLock(id) { return ok(await sb.rpc("free_lock", { p_wish: id })); },

  async wishStats(ids) { return ok(await sb.rpc("wish_stats", { ids })); },
  async viewWish(id) { await sb.rpc("view_wish", { p_wish: id }); },
  async myViewCounts() { return ok(await sb.rpc("my_view_counts")); },
  async wishViewers(id) { return ok(await sb.rpc("wish_viewers", { p_wish: id })); },

  async cleanup() { const p = ok(await sb.rpc("cleanup_old_wishes")); if (p && p.length) { await sb.storage.from("media").remove(p); await sb.rpc("ack_expired", { p_paths: p }); } },

  async verify() { const r = await sb.auth.getUser(); if (r.error || !r.data || !r.data.user) { await sb.auth.signOut({ scope: "local" }).catch(() => {}); return null; } return r.data.user; },

  async newerCount(iso) { const r = await sb.from("wishes").select("id", { count: "exact", head: true }).gt("created_at", iso); return r.count || 0; },
  async postEvidence(id, { text, files, old }) { const u = await W.user(); let media = old && !files.length ? old : []; if (files.length) media = await W.uploadAll(files, u.id); ok(await sb.from("wishes").update({ evidence: media, evidence_text: text || null, evidence_at: new Date().toISOString() }).eq("id", id)); if (files.length && old && old.length) await rmFiles(old); },
  async deleteEvidence(id, old) { ok(await sb.from("wishes").update({ evidence: [], evidence_text: null, evidence_at: null }).eq("id", id)); if (old && old.length) await rmFiles(old); },

  async wishRow(id) { return ok(await sb.from("wishes").select(W.WISH_SELECT).eq("id", id).maybeSingle()); },

  /* ---------- LIKES / SAVES / COMMENTS ---------- */
  async likesFor(ids) { return ok(await sb.from("likes").select("wish_id,user_id").in("wish_id", ids)); },
  async toggleLike(wishId, liked) {
    const u = await W.user();
    if (liked) ok(await sb.from("likes").delete().eq("wish_id", wishId).eq("user_id", u.id));
    else ok(await sb.from("likes").insert({ wish_id: wishId, user_id: u.id }));
  },
  async mySaves() { const u = await W.user(); return ok(await sb.from("saves").select("wish_id, wish:wishes(" + W.WISH_SELECT + ")").eq("user_id", u.id).order("wish_id")); },
  async toggleSave(wishId, saved) {
    const u = await W.user();
    if (saved) ok(await sb.from("saves").delete().eq("wish_id", wishId).eq("user_id", u.id));
    else ok(await sb.from("saves").insert({ wish_id: wishId, user_id: u.id }));
  },
  async comments(wishId) { return ok(await sb.from("comments").select("*, author:profiles(id,name,pic_url)").eq("wish_id", wishId).order("created_at", { ascending: false })); },
  async commentsFor(ids) { return ok(await sb.from("comments").select("id,wish_id,user_id").in("wish_id", ids)); },
  async addComment(wishId, { supports, body, files, media: pre }) {   // one comment per person per wish
    const u = await W.user(); const media = [...(pre || []), ...(await W.uploadAll(files || [], u.id))];
    return ok(await sb.from("comments").insert({ wish_id: wishId, user_id: u.id, supports, body, media }));
  },
  async editComment(id, { body, media }) { ok(await sb.from("comments").update({ body, media, edited_at: new Date().toISOString() }).eq("id", id)); },
  async deleteComment(id) { ok(await sb.from("comments").delete().eq("id", id)); }
};

window.W = W;
setInterval(() => W.ping(), 60000);   // keeps the green "online" dot alive

const PUB=[{id:'bg-free',name:'Clean White',price:0,css:'linear-gradient(180deg,#ffffff 0%,#f3f4fc 100%)'},{id:'bg-blue',name:'Blue Dream',price:0.77,css:'linear-gradient(180deg,#0000a0 0%,#4a4aff 50%,#a0a0ff 100%)'}];
const $=i=>document.getElementById(i);
const S=()=>[...document.querySelectorAll('.s')],fd=$('fd');
const urlCache=new WeakMap();
const blobUrl=f=>{if(f.url)return f.url;let u=urlCache.get(f);if(!u){u=URL.createObjectURL(f);urlCache.set(f,u)}return u};
const pauseAll=except=>{document.querySelectorAll('video,audio').forEach(v=>{if(v!==except&&!v.paused){try{v.pause()}catch{}}})};
const playSafe=el=>{if(!el)return;try{let p=el.play();if(p&&p.catch)p.catch(()=>{})}catch{}};
const go=n=>{if(acc&&acc.guest&&(n==5||n==13)){acc=null;n=1}let gb=$('gbar');if(gb)gb.classList.toggle('sh',!!(acc&&acc.guest&&n==6));let target=$('s'+n);if(n==4&&!ed)setSignUp(true);if(!target)return;if(n!=6){let s6=$('s6');if(s6&&s6.classList.contains('on')&&!s6.classList.contains('wp')&&!s6.classList.contains('search-results-view')&&feedList)feedTop=fd.scrollTop}S().forEach(s=>s.classList.toggle('on',s===target));if(n!=6){bu.forEach(rv);bu=[]}if(n==9)renderRank();if(n==5){setTimeout(dailyTip,900);setTimeout(dailyPos,7500);drawSv();paintBadges();paintViews();checkNotifs();let tp=$('tp');if(tp)tp.scrollLeft=tabi*tp.clientWidth}scrollTo(0,0)};
let wc={},db,acc,pic="",ed=0,pw,ew=0,ws=[],rx={},vo=0,cw,sup=1,ec=0,tabi=0,bgs=[],bu=[],icb,wcur=null,goToFeedAfterLoad=false,cmMediaList=[],chMediaList=[],searchTimeout;

const ask=(msg,typ,cb,lbl)=>{$('mm').textContent=msg;$('mi').style.display=typ?'block':'none';$('mi').value='';$('my').disabled=!!typ;$('my').textContent=lbl||'Delete';icb=cb;$('md').classList.add('sh');if(typ)$('mi').focus()},mx=()=>$('md').classList.remove('sh'),toast=m=>{let x=$('tt');x.textContent=m;x.classList.remove('go');void x.offsetWidth;x.classList.add('go')};
$('mi').oninput=()=>$('my').disabled=$('mi').value.trim().toUpperCase()!=="DELETE";$('my').onclick=()=>{mx();icb&&icb()};
const mergeBgs=()=>{bgs=[...PUB]};mergeBgs();
function render(){if(!acc)return;$('h-name').textContent=acc.name;$('h-pic').style.display='block';$('h-pic').src=avatarFor(acc)}

const draw=()=>{
  let f=document.createDocumentFragment();
  (ws||[]).sort((a,b)=>b.ts-a.ts).forEach(w=>{
    let r=document.createElement('div');r.className='wr';r.dataset.id=w.id;
    r.innerHTML=`<div class="w-badge">0 message</div><span class="vws" onclick="event.stopPropagation();showViewers('${w.id}')">${EYE}<b data-v="${w.id}">0</b></span>${w.done?`<span class="pfc${hasEv(w)?'':' no'}" onclick="event.stopPropagation();evOpen('${w.id}')">${hasEv(w)?'Proof posted':'Add proof'}</span>`:''}<span class="wt"><span class="wt-cb${w.done?' on':''}" onclick="event.stopPropagation();tickWish('${w.id}')">${w.done?'✓':''}</span><span class="wt-t"></span></span><span class="wb"><b onclick="ewish('${w.id}')">edit</b><b class="d" onclick="dwish('${w.id}')">del</b></span>`;
    r.querySelector('.wt-t').textContent=w.title;f.append(r)
  });
  $('wl').replaceChildren(f);if(!ws.length)$('wl').innerHTML='<div class="em" style="height:auto;padding:30px 0">No wishes yet. Tap the logo above to make your first wish.</div>';drawSv()
};
$('wl').onclick=e=>{let r=e.target.closest('.wr');if(r&&!e.target.closest('.wb')&&!e.target.closest('.wt-cb'))openWish(r.dataset.id)};
const ewish=id=>{let w=ws.find(x=>x.id==id);if(!w)return;ew=id;$('txt').value=w.text;t.value=w.title;$('main-pv').innerHTML='';(w.files||[]).forEach(addPv);go(2)};
const dwish=id=>ask("Delete this wish?",0,async()=>{try{await W.deleteWish(id);ws=ws.filter(x=>x.id!=id);if(feedList)feedList=feedList.filter(x=>x.id!=id);delete rx[id];draw()}catch(e){alert(e.message)}});
const mk=()=>({id:ew||Date.now(),title:t.value.trim(),text:$('txt').value.trim(),files:[...$('main-pv').children].map(d=>d.f)});
const clr=()=>{$('txt').value='';t.value='';$('main-pv').innerHTML=''};
const fin=async()=>{let w=pw,id=ew;pw=null;ew=0;try{if(id)await W.editWish(id,{title:w.title,body:w.text,keep:w.files.filter(f=>f.url),files:w.files.filter(f=>!f.url)});else await W.createWish({title:w.title,body:w.text,files:w.files});await loadMine();if(feedList){if(id){feedList=feedList.map(x=>x.id===id?(wc[id]||x):x)}else{let nw=[...ws].sort((x,y)=>y.ts-x.ts)[0];if(nw&&!feedList.some(x=>x.id===nw.id))feedList.unshift(nw);feedTop=0}}clr();go(5);toast(id?'Wish updated.':'Your wish is posted! Granters can now find it.')}catch(e){pw=w;ew=id;if(e.limit)ask("You have used all your free wishes. Pay "+PRICES.wish_pack.txt+" once to add 20 more wishes. Pay now?",0,()=>payFor('wish_pack',{},async()=>{await fin()}),'Pay');else alert(e.daily?'You can post only 3 wishes a day. Come back tomorrow.':e.message)}};
const tabTo=k=>{tabi=k;let tp=$('tp');if(tp)tp.scrollTo({left:k*tp.clientWidth,behavior:'smooth'})};
$('tp').onscroll=()=>{let p=$('tp');if(!p||!p.clientWidth)return;tabi=Math.round(p.scrollLeft/p.clientWidth);document.querySelectorAll('.tab').forEach((x,i)=>x.classList.toggle('cur',i==tabi))};
const sv=()=>rx.saved||(rx.saved={id:'saved',ids:[]}),bt=()=>rx.bought||(rx.bought={id:'bought',ids:[]}),svL=()=>[...sv().ids].reverse().map(id=>wc[id]).filter(Boolean);
function drawSv(){bu.forEach(u=>URL.revokeObjectURL(u));bu=[];let l=svL(),f=document.createDocumentFragment();l.forEach(w=>{let c=document.createElement('div'),x=(w.files||[])[0],s=document.createElement('span');c.className='sc';c.dataset.id=w.id;s.textContent=w.title;if(x){let u=x.url||URL.createObjectURL(x),v=x.type.startsWith('video'),m=document.createElement(v?'video':'img');bu.push(u);if(v){m.muted=true;m.playsInline=true;m.preload='metadata'}else m.decoding='async';m.src=v?u+'#t=0.1':u;c.append(m)}else c.classList.add('nt');c.append(s);f.append(c)});$('sg').replaceChildren(f);if(!l.length)$('sg').innerHTML='<div class="em">Tap the bookmark on a wish to save it.</div>'}
$('sg').onclick=e=>{let c=e.target.closest('.sc');c&&openFeed(svL(),c.dataset.id)};
const tgS=id=>{let s=sv(),k=s.ids.indexOf(id);k<0?s.ids.push(id):s.ids.splice(k,1);W.toggleSave(id,k>=0).catch(()=>toast('Could not save'));toast(k<0?'Saved':'Removed from saved');drawSv();fd.querySelectorAll('.wi').forEach(upd)};
const addPv=f=>{let u=f.url||URL.createObjectURL(f),v=f.type.startsWith('video'),a=f.type.startsWith('audio'),d=document.createElement('div');d.className='pv';d.f=f;d.innerHTML=`${v?`<video src="${u}" muted autoplay loop playsinline preload="metadata"></video>`:a?`<div style="width:100%;height:100%;display:flex;justify-content:center;align-items:center;background:#0000a0;color:#fff;font-size:.7rem">♪</div>`:`<img src="${u}" decoding="async">`}<button onclick="this.parentElement.remove()">x</button>`;$('main-pv').append(d)};
const photoVideoFiles=files=>[...files].filter(f=>f.type.startsWith('image/')||f.type.startsWith('video/'));
$('file-main').onchange=e=>{
  let files=photoVideoFiles(e.target.files); e.target.value='';
  if(!files.length) return;
  
  let currentFiles=[...$('main-pv').children].map(d=>d.f);
  let currentVideo=currentFiles.filter(f=>f.type.startsWith('video')).length;
  let currentImage=currentFiles.filter(f=>f.type.startsWith('image')).length;
  
  for(let f of files) {
    let isV=f.type.startsWith('video'), isI=f.type.startsWith('image');
    if(isV) { if(currentVideo >= 1) { toast("Max 1 video allowed."); continue; } currentVideo++; }
    else if(isI) { if(currentImage >= 2) { toast("Max 2 photos allowed."); continue; } currentImage++; }
    addPv(f);
  }
};
const n2=()=>{if(!$('txt').value.trim()&&!$('main-pv').children.length)return alert("Please write your wish or upload a photo/video.");go(3)};
const back2=()=>{ew=0;if(acc){clr();go(5)}else go(1)};
let i=0,ph=["Ocad Wish","New Laptop","Startup Capital","Trip to New York"],t=$('title-input');
setInterval(()=>{if(t.value.trim()||!$('s3').classList.contains('on'))return;t.style.opacity=0;setTimeout(()=>{i=(i+1)%ph.length;t.placeholder=ph[i];t.style.opacity=1},300)},3000);
const n3=()=>{if(!t.value.trim())return alert("Please give your wish a title.");pw=mk();acc?fin():go(4)};
const setPic=d=>{pic=d;$('pic-img').src=d;$('pic-img').style.display='block'};
$('file-pic').onchange=async e=>{let f=e.target.files[0];e.target.value='';if(!f)return;try{let b=await createImageBitmap(f),k=Math.min(1,512/Math.max(b.width,b.height)),c=document.createElement('canvas');c.width=Math.round(b.width*k);c.height=Math.round(b.height*k);c.getContext('2d').drawImage(b,0,0,c.width,c.height);setPic(c.toDataURL('image/jpeg',.85))}catch{let R=new FileReader();R.onload=x=>setPic(x.target.result);R.readAsDataURL(f)}};
const setSignUp=on=>{['f-name','f-country','f-age','f-gender','f-pic'].forEach(id=>$(id).style.display=on?'none':'');$('sg-why').style.display=on?'':'none'};
const rs=()=>{ed=0;setSignUp(true);pic='';$('pic-img').style.display='none';$('g-em').style.display=$('g-pw').style.display='';$('h4').textContent="CREATE A WISHING ACCOUNT FIRST";$('b-del').style.display='none';$('acc-terms').checked=false;};
const back4=()=>{let e=ed;rs();go(e?5:3)};
const edit=()=>{ed=1;setSignUp(false);$('g-em').style.display=$('g-pw').style.display='none';$('acc-name').value=acc.name;$('acc-country').value=acc.country;$('acc-age').value=acc.age;$('acc-gender').value=acc.gender;pic=acc.pic||"";$('pic-img').style.display=pic?'block':'none';if(pic)$('pic-img').src=pic;$('h4').textContent="EDIT YOUR WISHING ACCOUNT";$('b-del').style.display='block';$('acc-terms').checked=true;go(4)};
const save=async()=>{let g=k=>$(k).value.trim(),isNew=!ed,a={name:isNew?null:(g('acc-name')||null),country:isNew?null:(g('acc-country')||null),age:isNew?null:(g('acc-age')||null),gender:isNew?null:($('acc-gender').value||null)};if(!isNew&&a.age&&(+a.age<1||+a.age>120))return alert("Please enter a real age, or leave it empty.");if(!$('acc-terms').checked)return alert("You must agree to the Terms & Conditions.");try{let u=await W.verify();if(!u){let em=g('acc-email').toLowerCase(),p2=$('acc-pass').value;if(!/^\S+@\S+\.\S+$/.test(em))return alert('Please enter your email.');if(p2.length<6)return alert('Choose a password of at least 6 characters.');u=await W.signUp(em,p2)};let f=pic&&pic.startsWith('data:')?await (await fetch(pic)).blob():null;let p=await W.saveProfile({...a,pic_url:(acc&&acc.pic)||null},f);acc=ap(p);rs();render();syncGuestLikes();liveProfile();if(pw)await fin();else{go(5);if(isNew)toast('Welcome! Add your name and picture anytime: tap the pencil on your profile.')}}catch(e){if(/profiles_id_fkey|JWT|session/i.test(e.message)){await sb.auth.signOut({scope:'local'}).catch(()=>{});alert('Your old login was removed. Please press SUBMIT again.')}else alert(e.message)}};
const delAcc=()=>ask("This permanently deletes your account and wishes. Type DELETE to confirm.",1,async()=>{try{await W.deleteAccount()}catch(e){return alert(e.message)}acc=null;pic="";ws=[];rx={};pw=null;ew=0;tabi=0;draw();clr();rs();['acc-name','acc-country','acc-age','acc-gender','acc-email','acc-pass'].forEach(k=>$(k).value="");$('pic-img').style.display='none';$('h-pic').style.display='none';$('h-pic').removeAttribute('src');$('h-name').textContent='';go(1)},'Delete');

const HI='<svg viewBox="0 0 24 24"><path d="M12 20.5C5 15.5 3 12 3 9a4.5 4.5 0 0 1 9-1.5A4.5 4.5 0 0 1 21 9c0 3-2 6.5-9 11.5z"/></svg>',CI='<svg viewBox="0 0 24 24"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>',BI='<svg viewBox="0 0 24 24"><path d="M6 3h12v18l-6-4.5L6 21z"/></svg>',CA='<svg viewBox="0 0 24 24"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/></svg>',PL='<svg viewBox="0 0 24 24"><path d="M7 4.5v15l12-7.5z" fill="#fff"/></svg>',PA='<svg viewBox="0 0 24 24"><path d="M7 4.5h3.5v15H7zM13.5 4.5H17v15h-3.5z" fill="#fff"/></svg>',fm=s=>Math.floor(s/60)+":"+String(Math.floor(s%60)).padStart(2,"0"),dt=ts=>new Date(ts).toLocaleString(undefined,{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}),meL=x=>x===acc.uid,meC=c=>!c.u||c.u===acc.uid;
const av=(el,o)=>{el.innerHTML='';if(o&&o.pic){let m=new Image();m.decoding='async';m.src=o.pic;el.append(m)}else el.textContent=((o&&o.name)||'?')[0].toUpperCase()};
const upd=e=>{let r=rx[e.w.id];if(!r)return;let a=e.querySelectorAll('.ic');if(a.length<4)return;a[0].classList.toggle('on',r.lk.some(meL));a[0].lastChild.textContent=r.lk.length||'';a[1].lastChild.textContent=r.cm.length||'';a[2].classList.toggle('on',sv().ids.includes(e.w.id))};
const ct=e=>e.querySelectorAll('.bx').forEach(b=>{let m=b.firstChild,n=m.children.length;b.lastChild.textContent=n>1?`${Math.round(m.scrollLeft/(m.clientWidth||1))+1}/${n}`:''});
const play=e=>{if(!e)return;let g=e.querySelector('.bgl video');if(g){if(e.a&&!vo){pauseAll(g);playSafe(g)}else try{g.pause()}catch{}}let m=e.querySelector('.vb .mc');if(!m)return;let k=Math.round(m.scrollLeft/(m.clientWidth||1)),on=e.a&&!vo;[...m.children].forEach((c,j)=>{let v=c.firstChild;if(!v)return;if(on&&j==k){if(!v.p){v.p=1}v.muted=!UI;pauseAll(v);try{let p=v.play();if(p&&p.catch)p.catch(()=>{v.muted=true;try{v.play()}catch{}})}catch{}}else{v.p=0;try{v.pause()}catch{};if(on && j!==k) {try{v.currentTime=0}catch{}}}})};
const rv=u=>typeof u==="string"&&u.startsWith('blob:')&&URL.revokeObjectURL(u),isV=b=>b.file?b.file.type.startsWith('video'):(b.type?b.type.startsWith('video'):/\.(mp4|webm|mov|m4v)(\?|$)/i.test(b.url||'')),bu2=b=>b.file?blobUrl(b.file):b.url;
const rmBg=e=>{if(!e)return;let o=e.querySelector('.bgl');if(o){o.querySelectorAll('[data-u]').forEach(m=>rv(m.dataset.u));o.remove()}e.classList.remove('hb')};
const setBg=e=>{rmBg(e);if(!e||!e.w)return;let rec=rx[e.w.id];if(!rec)return;let b=bgs.find(x=>x.id==rec.bg);if(!b||!e.m)return;let d=document.createElement('div');d.className='bgl';if(b.css){d.style.background=b.css}else{let u=bu2(b),v=isV(b),m=document.createElement(v?'video':'img');m.dataset.u=u;if(v){m.muted=m.playsInline=true;m.controls=false;m.disablePictureInPicture=true;m.preload='metadata'}m.src=u;d.append(m)}e.prepend(d);e.classList.add('hb');play(e)};

function card(w){let o=w.owner||acc,e=document.createElement('section');e.className='wi';e.w=w;e.sound=true;rx[w.id]=rx[w.id]||{id:w.id,lk:[],cm:[]};e.innerHTML=`<div class="lc"><button class="ic" data-a="lk">${HI}<i></i></button><button class="ic" data-a="cm">${CI}<i></i></button><button class="ic" data-a="sv">${BI}<i></i></button><button class="ic" data-a="call">${CA}<i></i></button><div class="tx" data-a="tx"><h4></h4><p></p><span class="rd"></span><span class="nxs"></span></div></div><div class="rc"><div class="pf"><div class="rw"><div class="rg"></div><i class="od"></i></div><button class="mre" data-a="mr">More</button></div><div class="bx pb"><div class="mc"></div><em class="ct"></em></div><div class="bx vb"><div class="mc"></div><em class="ct"></em></div></div>`;e.querySelector('h4').textContent=w.title;e.querySelector('p').textContent=w.text;{let s=e.querySelector('.nxs'),mine=!!(acc&&w.owner&&w.owner.uid===acc.uid);if(!mine&&!w.done){s.textContent=w.granter_id?'Locked by a granter. Tap call to see the chat.':'Tap call to chat and lock this wish.'}}av(e.querySelector('.rg'),o);e.querySelector('.rg').onclick=ev=>{ev.stopPropagation();avatarTap(w,e)};if(hasEv(w)){e.querySelector('.rw').insertAdjacentHTML('beforeend','<div class="thought">My wish is fulfilled</div>');e.querySelector('.thought').onclick=ev=>{ev.stopPropagation();evView(w)}}if(w.done)e.querySelector('[data-a="call"]').style.display='none';e.querySelector('.od').hidden=!!(w.owner&&!w.owner.online);e.querySelector('.pb').hidden=!(w.files||[]).some(f=>f.type.startsWith('image'));e.querySelector('.vb').hidden=!(w.files||[]).some(f=>f.type.startsWith('video'));if(!(w.files||[]).length){e.classList.add('nm');e.querySelector('.rc').append(e.querySelector('.tx'))}e.querySelectorAll('.mc').forEach(m=>{m.onscroll=()=>{ct(e);clearTimeout(m.t);m.t=setTimeout(()=>play(e),100);[...m.children].forEach((c,j)=>{let v=c.firstChild;if(v&&v.pause&&j!==Math.round(m.scrollLeft/(m.clientWidth||1))){try{v.pause()}catch{};try{v.currentTime=0}catch{}}})}});if(w.done&&w.granter){let l=e.querySelector('.lc');l.insertAdjacentHTML('afterbegin',stampHTML(w));l.style.paddingTop='64px'}upd(e);return e}
function mount(e){
  if(e.m) return;
  if(e.querySelector('.mi')) { e.m=1; return; }
  e.m=1;
  (e.w.files||[]).forEach(f=>{let v=f.type.startsWith('video'),u=blobUrl(f),m=document.createElement(v?'video':'img'),c=document.createElement('div');c.className='mi';c.f=f;m.dataset.u=u;if(v){m.playsInline=true;m.loop=true;m.muted=!UI;m.preload='auto';m.setAttribute('playsinline','')}else m.decoding='async';m.src=u;c.append(m);e.querySelector(v?'.vb .mc':'.pb .mc').append(c)});
  setBg(e);ct(e);play(e)
}
function unmount(e){if(!e.m)return;e.m=0;rmBg(e);e.querySelectorAll('.mc').forEach(mc=>{mc.querySelectorAll('video').forEach(v=>{try{v.pause()}catch{}})});e.classList.remove('hb')}
const io1=new IntersectionObserver(es=>es.forEach(x=>x.isIntersecting?mount(x.target):unmount(x.target)),{root:fd,rootMargin:'300% 0px'}),io2=new IntersectionObserver(es=>es.forEach(x=>{if(EV)return;x.target.a=x.isIntersecting;play(x.target);if(x.isIntersecting){stampIn(x.target);markView(x.target.w)}}),{root:fd,threshold:.6});
function buildFeed(list){io1.disconnect();io2.disconnect();let l=(list||[]).map(card);if(!l.length)fd.innerHTML='<div class="em">No wishes yet.</div>';else{fd.replaceChildren(...l);l.forEach(e=>{io1.observe(e);io2.observe(e)})}watchEnd()}
let moreObs=null;
function watchEnd(){try{if(moreObs)moreObs.disconnect();if($('s6').classList.contains('wp'))return;let last=fd.lastElementChild;if(!last||!last.w||!feedList)return;moreObs=new IntersectionObserver(async es=>{if(!es[0].isIntersecting)return;moreObs.disconnect();try{let more=(await W.feed()).map(adapt).filter(x=>!feedList.some(y=>y.id===x.id));if(more.length){await hydrate(more);feedList=feedList.concat(more);more.forEach(w=>{let e=card(w);fd.append(e);io1.observe(e);io2.observe(e)});watchEnd()}}catch(e){}},{root:fd,threshold:.6});moreObs.observe(last)}catch(e){}}
let searchReturnToScroll=false;
const openFeed=async(list,start,fromSearch=false,forceNew=false)=>{searchReturnToScroll=fromSearch;let s6=$('s6');if(s6){s6.classList.remove('wp');s6.classList.toggle('search-results-view',fromSearch)}wcur=null;let keep=false;if(!list&&feedList&&!forceNew){list=feedList;keep=true}if(!list){try{let fp=forceNew&&window.__feedP;window.__feedP=null;list=(fp?await fp:null)||(await W.feed()).map(adapt);feedList=list}catch(e){console.error(e);list=[]}}try{await hydrate(list)}catch(e){}buildFeed(list);liveStats(list);go(6);fd.scrollTop=keep?feedTop:0;if(!keep&&!start){let f0=fd.children[0];if(f0&&f0.w){mount(f0);f0.a=true;play(f0)}}if(start){let el=[...fd.children].find(x=>x.w&&x.w.id==start);if(el)fd.scrollTop=el.offsetTop}};
const backFeed=()=>{if(searchReturnToScroll)go(9);else go(5)};
document.onvisibilitychange=()=>document.hidden?fd.querySelectorAll('video').forEach(v=>{try{v.pause()}catch{}}):fd.querySelectorAll('.wi').forEach(play);

fd.onclick=e=>{
  let p=e.target.closest('.wi');if(!p)return;
  let a=e.target.closest('[data-a]');
  if(!a){let m=e.target.closest('.mi');if(m)vopen(p.w.files,p.w.files.indexOf(m.f));return}
  let k=a.dataset.a,r=rx[p.w.id];if(!r)return;if(acc.guest&&(k=='cm'||k=='sv'||k=='call'))return gate({cm:'Create a free account to comment.',sv:'Create a free account to save wishes.',call:'Create a free account to chat and grant wishes.'}[k]);
  if(k=='lk'){let was=r.lk.some(meL);r.lk=was?r.lk.filter(x=>!meL(x)):[...r.lk,acc.uid];upd(p);(acc.guest?guestLike(p.w.id,!was):W.toggleLike(p.w.id,was).catch(()=>toast('Could not save like')))}
  else if(k=='cm'){cw=p;openCm()}
  else if(k=='sv')tgS(p.w.id);
  else if(k=='call'){callWish(p.w)}
  else if(k=='mr'){moreFor(p.w)}
  else if(!p.classList.contains('nm'))a.classList.toggle('op')
};

const openWish=id=>{let w=(ws||[]).find(x=>x.id==id);if(!w)return;searchReturnToScroll=false;wcur=w;let s6=$('s6');if(s6)s6.classList.add('wp');let wt=$('wt6');if(wt)wt.textContent=w.title;rx[w.id]=rx[w.id]||{id:w.id,lk:[],cm:[]};buildFeed([w]);renderBgs();go(6);fd.scrollTop=0};
function renderBgs(){bu.forEach(rv);bu=[];let r=wcur?rx[wcur.id]:null,f=document.createDocumentFragment();bgs.forEach(b=>{let c=document.createElement('div'),own=!b.price||bt().ids.includes(b.id),on=!!r&&r.bg==b.id;c.className='bc'+(on?' on':'');c.dataset.id=b.id;c.innerHTML='<div class="bt"></div><div class="bn"></div><div class="bp"></div>';let m=document.createElement('div');m.style.width='100%';m.style.height='100%';m.style.background=b.css||'#fff';c.firstChild.append(m);c.querySelector('.bn').textContent=b.name;c.querySelector('.bp').textContent=on?'APPLIED':!b.price?'FREE':own?'OWNED':b.price.toFixed(2)+'$';f.append(c)});for(let i=0;i<3;i++){let c=document.createElement('div');c.className='bc soon';c.innerHTML='<div class="bt"></div><div class="bn">COMING SOON</div><div class="bp">More backgrounds</div>';f.append(c)}$('br').replaceChildren(f)}
const useBg=id=>{if(!wcur)return;let bb=bgs.find(x=>x.id==id);if(bb&&bb.price&&!bt().ids.includes(id))return ask("Get the Blue background for "+PRICES.background.txt+"? You pay once and can use it on all your wishes, forever.",0,()=>payFor('background',{background:'blue'},()=>{bt().ids.push('bg-blue');renderBgs();useBg(id)}),'Pay');let r=rx[wcur.id];if(!r)return;r.bg=r.bg==id?null:id;W.setBackground(wcur.id,r.bg==='bg-blue'?'blue':'white').catch(()=>{});let el=fd.querySelector('.wi');if(el)setBg(el);renderBgs()};
$('br').onclick=e=>{let c=e.target.closest('.bc');if(!c)return;let b=bgs.find(x=>x.id==c.dataset.id);if(!b)return;useBg(b.id)};

const grow=()=>{};
function cmMediaHTML(list,idx){if(!list||!list.length)return'';return'<div class="cm-media">'+list.map((m,mi)=>{let v=m.type==='video',a=m.type==='audio';return`<div class="mm ${v||a?'v':''}" data-mi="${mi}" data-i="${idx}">${v?`<video src="${m.url}" playsinline preload="metadata"></video>`:a?`<div style="width:100%;height:100%;display:flex;justify-content:center;align-items:center;color:#fff;font-size:1.1rem">♪</div>`:`<img src="${m.url}">`}</div>`}).join('')+'</div>'}
const cmSorted=()=>[...rx[cw.w.id].cm].sort((a,b)=>(b.ts||0)-(a.ts||0));
const drawCm=()=>{let r=rx[cw.w.id];if(!r)return;let f=document.createDocumentFragment();cmSorted().forEach((c,idx)=>{let m=meC(c),o=m?acc:{name:c.n,pic:c.p},d=document.createElement('div');d.className='ci'+(m?' me':'');d.innerHTML='<div class="av2"></div><div class="cc"><p><b></b> <span></span></p><small class="dt"></small></div>';av(d.firstChild,o);d.querySelector('b').textContent=(o.name||'')+(cw.w.owner&&cw.w.owner.uid===c.u?' (wisher) :':' :');d.querySelector('span').textContent=c.t;d.querySelector('.dt').textContent=c.ts?chTime(c.ts)+(c.ed?' · edited '+chTime(c.ed):''):'';if(c.media&&c.media.length)d.querySelector('.cc').insertAdjacentHTML('beforeend',cmMediaHTML(c.media,idx));if(m){let a=document.createElement('div');a.className='ca';a.innerHTML=`<b onclick="edCm('${c.id}')">${ec===c.id?'Cancel':'Edit'}</b><b class="d" onclick="delCm('${c.id}')">Delete</b>`;d.querySelector('.cc').append(a)}f.append(d)});$('cl').replaceChildren(f);if(!r.cm.length)$('cl').innerHTML='<div class="em">No comments yet. Be the first to write one.</div>';$('cb').hidden=false};
$('cl').onclick=e=>{let mm=e.target.closest('.mm');if(!mm)return;let c=cmSorted()[+mm.dataset.i];if(!c||!c.media)return;openMedia(c.media,+mm.dataset.mi)};
const openCm=async()=>{$('sp').classList.remove('sh');ec=0;cmMediaList=[];$('cpv').innerHTML='';$('cpv').classList.remove('sh');$('pt').textContent=cw.w.title;try{rx[cw.w.id].cm=(await W.comments(cw.w.id)).map(adaptC)}catch(e){}drawCm();$('cm').classList.add('sh');cmSig=cmS(rx[cw.w.id].cm);clearInterval(cmPoll);cmPoll=setInterval(cmTick,3000)};
const cmx=()=>{clearInterval(cmPoll);ec=0;$('ci').value='';$('ci').placeholder='Write a comment';$('ci').blur();cmMediaList=[];$('cpv').innerHTML='';$('cpv').classList.remove('sh');$('cm').classList.remove('sh');upd(cw)};
const pvCm=()=>{let pv=$('cpv');pv.innerHTML=cmMediaList.map((m,i)=>m.type==='video'?`<div class="pv"><video src="${m.url}" muted style="width:100%;height:100%;object-fit:cover"></video><button onclick="rmCmMedia(${i})">x</button></div>`:`<div class="pv"><img src="${m.url}" style="width:100%;height:100%;object-fit:cover"><button onclick="rmCmMedia(${i})">x</button></div>`).join('');pv.classList.toggle('sh',cmMediaList.length>0)};
const edCm=id=>{if(ec===id){ec=0;$('ci').value='';cmMediaList=[];pvCm()}else{let c=rx[cw.w.id].cm.find(x=>x.id===id);if(!c||!meC(c))return;ec=id;$('ci').value=c.t;cmMediaList=[...(c.media||[])];pvCm()}$('ci').placeholder=ec?'Edit your comment':'Write a comment';drawCm();if(ec)$('ci').focus()};
const delCm=id=>ask("Delete this comment?",0,async()=>{let r=rx[cw.w.id],c=r&&r.cm.find(x=>x.id===id);if(!c||!meC(c))return;try{await W.deleteComment(id)}catch(e){return alert(e.message)}r.cm=r.cm.filter(x=>x.id!==id);if(ec===id){ec=0;$('ci').value='';cmMediaList=[];pvCm()}drawCm();upd(cw)});
let sending=0;const send=async()=>{if(sending)return;sending=1;try{await send0()}finally{sending=0}};
const send0=async()=>{let v=$('ci').value.trim();if(!v&&!cmMediaList.length)return;let r=rx[cw.w.id];if(!r)return;let tmp=null;try{if(!ec&&!cmMediaList.length){tmp={id:'t'+Date.now(),u:acc.uid,n:acc.name,p:acc.pic,s:true,t:v,media:[],ts:Date.now(),ed:0};r.cm.push(tmp);$('ci').value='';drawCm();upd(cw);await W.addComment(cw.w.id,{supports:true,body:v,media:[]})}else{let media=await sendMedia(cmMediaList);if(ec)await W.editComment(ec,{body:v,media});else await W.addComment(cw.w.id,{supports:true,body:v,media})}r.cm=(await W.comments(cw.w.id)).map(adaptC)}catch(e){if(tmp){r.cm=r.cm.filter(x=>x!==tmp);drawCm();upd(cw)}return alert(friendly(e))}ec=0;cmMediaList=[];pvCm();$('ci').value='';$('ci').placeholder='Write a comment';drawCm();upd(cw);cmSig=cmS(r.cm)};
$('file-cm').onchange=e=>{
  let files=photoVideoFiles(e.target.files); e.target.value='';
  if(!files.length) return;
  let curV=cmMediaList.filter(m=>m.type==='video').length, curI=cmMediaList.filter(m=>m.type==='image').length;
  for(let f of files) {
    let isV=f.type.startsWith('video'), isI=f.type.startsWith('image');
    if(isV) { if(curV>=1) { toast("Max 1 video allowed."); continue; } curV++; }
    else if(isI) { if(curI>=1) { toast("Max 1 photo allowed."); continue; } curI++; }
    
    let r=new FileReader();
    r.onload=x=>{
      cmMediaList.push({url:x.target.result,type:isV?'video':f.type.startsWith('audio')?'audio':'image'});
      let pv=$('cpv');pv.innerHTML=cmMediaList.map((m,mi)=>m.type==='video'?`<div class="pv"><video src="${m.url}" muted style="width:100%;height:100%;object-fit:cover"></video><button onclick="rmCmMedia(${mi})">x</button></div>`:m.type==='audio'?`<div class="pv"><div style="width:100%;height:100%;display:flex;justify-content:center;align-items:center;background:#0000a0;color:#fff;font-size:.7rem">♪</div><button onclick="rmCmMedia(${mi})">x</button></div>`:`<div class="pv"><img src="${m.url}" style="width:100%;height:100%;object-fit:cover"><button onclick="rmCmMedia(${mi})">x</button></div>`).join('');
      pv.classList.add('sh');
    };
    r.readAsDataURL(f);
  }
};
const rmCmMedia=mi=>{cmMediaList.splice(mi,1);let pv=$('cpv');pv.innerHTML=cmMediaList.map((m,j)=>m.type==='video'?`<div class="pv"><video src="${m.url}" muted style="width:100%;height:100%;object-fit:cover"></video><button onclick="rmCmMedia(${j})">x</button></div>`:m.type==='audio'?`<div class="pv"><div style="width:100%;height:100%;display:flex;justify-content:center;align-items:center;background:#0000a0;color:#fff;font-size:.7rem">♪</div><button onclick="rmCmMedia(${j})">x</button></div>`:`<div class="pv"><img src="${m.url}" style="width:100%;height:100%;object-fit:cover"><button onclick="rmCmMedia(${j})">x</button></div>`).join('');if(!cmMediaList.length)pv.classList.remove('sh')};
$('sy').onclick=()=>{sup=1;openCm()};$('sn').onclick=()=>{sup=0;openCm()};$('ci').oninput=()=>{grow();let n=Date.now();if(cw&&n-lastCT>1500){lastCT=n;W.typingPing(cw.w.id,'comment').catch(()=>{})}};$('ci').onkeydown=e=>{if(e.key==="Enter"&&!e.shiftKey&&!matchMedia('(pointer:coarse)').matches){e.preventDefault();send()}};

const reportChat=async b=>{if(!curChat||curChat.role!=='wisher'||curChat.search)return;try{if(b.getAttribute('aria-pressed')==='true'){await W.unreport(curChat.w.id);b.setAttribute('aria-pressed','false');toast('Report removed')}else{await W.report(curChat.w.id);b.setAttribute('aria-pressed','true');toast('Report sent. Tap again to undo it.')}}catch(e){toast(/duplicate/.test(e.message)?'You already reported this':'You can report only after you both have chatted')}};


const sendChat=async()=>{if(!curChat||chSending)return;let v=$('ch-txt').value.trim();if(!v&&!chMediaList.length)return;chSending=1;try{let media=await sendMedia(chMediaList);if(curChat.edit>=0){await W.editMsg(curChat.msgs[curChat.edit].id,v,media);curChat.edit=-1;$('ch-txt').value='';chMediaList=[];pvChat();curChat.msgs=await W.messages(curChat.w.id);drawChat()}else{let tmp={id:'t'+Date.now(),sender_id:acc.uid,body:v,media,created_at:new Date().toISOString()};curChat.msgs.push(tmp);$('ch-txt').value='';chMediaList=[];pvChat();drawChat();try{Object.assign(tmp,await W.sendMsg(curChat.w.id,v,media));curChat.sig=chSig(curChat.msgs);drawChat()}catch(e2){curChat.msgs=curChat.msgs.filter(x=>x!==tmp);drawChat();throw e2}}}catch(e){alert(friendly(e))}chSending=0};

const editChatMsg=idx=>{let m=curChat&&curChat.msgs[idx];if(!m||m.sender_id!==acc.uid)return;curChat.edit=idx;$('ch-txt').value=m.body||'';chMediaList=[...(m.media||[])];pvChat();$('ch-txt').focus()};

const delChatMsg=async idx=>{let m=curChat&&curChat.msgs[idx];if(!m||m.sender_id!==acc.uid)return;try{await W.delMsg(m.id);curChat.msgs.splice(idx,1);drawChat()}catch(e){alert(e.message)}};

$('file-chat').onchange = e => {
  let files = photoVideoFiles(e.target.files); e.target.value = '';
  if(!files.length) return;
  let curV = chMediaList.filter(m=>m.type==='video').length, curI = chMediaList.filter(m=>m.type==='image').length;
  for(let f of files) {
    let isV = f.type.startsWith('video'), isI = f.type.startsWith('image');
    if(isV) { if(curV>=1) { toast("Max 1 video allowed."); continue; } curV++; }
    else if(isI) { if(curI>=1) { toast("Max 1 photo allowed."); continue; } curI++; }
    
    let r = new FileReader();
    r.onload=x=>{chMediaList.push({url:x.target.result,type:isV?'video':'image'});pvChat()};
    r.readAsDataURL(f);
  }
};
const rmChatMedia=mi=>{chMediaList.splice(mi,1);pvChat()};

/* === SEARCH LOGIC === */
const openSearch = () => {
  go(9);
  $('se-in').value = '';
  $('se-default-area').style.display = 'block';
  $('se-list').innerHTML = '';
  setTimeout(() => $('se-in').focus(), 300);
};
$('search-open').addEventListener('click', openSearch);

$('se-in').oninput = () => {
  clearTimeout(searchTimeout);
  let q = $('se-in').value.trim();
  if(!q) {
    $('se-default-area').style.display = 'block';
    $('se-list').innerHTML = '';
    return;
  }
  $('se-default-area').style.display = 'none';
  $('se-list').innerHTML = '<div class="load-dots"><span></span><span></span><span></span></div>';
  searchTimeout = setTimeout(() => {
    renderSearch(q);
  }, 600);
};

async function renderSearch(q){if(!q)return;let results=[];try{results=(await W.search(q)).map(adapt);await hydrate(results)}catch(e){console.error(e)}

  if(!results.length) {
    $('se-list').innerHTML = '<div class="se-empty">No wishes found.</div>';
    return;
  }

  $('se-list').innerHTML = '';
  let grid = document.createElement('div');
  grid.className = 'se-results';
  results.forEach(w => {
    let d = document.createElement('div');
    d.className = 'se-item';
    d.setAttribute('role','button');
    d.setAttribute('tabindex','0');
    d.onclick = () => openFeed(results, w.id, true);
    d.onkeydown = e => { if(e.key==='Enter'||e.key===' '){e.preventDefault();openFeed(results,w.id,true)} };
    let file = (w.files || []).find(f => f.type.startsWith('video') || f.type.startsWith('image'));
    let media = document.createElement('div');
    media.className = 'se-thumb';
    if(file) {
      let isVideo = file.type.startsWith('video');
      let preview = document.createElement(isVideo?'video':'img');
      preview.src = blobUrl(file);
      if(isVideo){preview.muted=true;preview.loop=true;preview.playsInline=true;preview.autoplay=true;preview.preload='metadata'}
      else preview.decoding='async';
      media.append(preview);
    } else {
      let tx=document.createElement('div');tx.style.cssText='position:absolute;inset:0;padding:12px 10px 44px;font-size:.78rem;line-height:1.4;color:#0000a0;font-weight:600;overflow:hidden;background:linear-gradient(135deg,#e7e9f7,#cfd2eb);word-break:break-word';tx.textContent=(w.text||'').slice(0,160);media.append(tx);
    }
    let title = document.createElement('div');
    title.className = 'ttl';
    title.textContent = w.title || 'Untitled wish';
    d.append(media,title);
    grid.append(d);
  });
  $('se-list').append(grid);
}


/* === FULLSCREEN VIEWER === */
let vk=0,vn=0,vu=[],cv=null,tm,tc=0,pd=0,zs=1,zx=0,zy=0,d0=0,s0=1,p0={x:0,y:0},seekT=0,seekV=0;
const B=$('vbody'),flash=(h,c)=>{let f=$('fl');f.className='';f.innerHTML=h;void f.offsetWidth;f.className='go '+(c||'')},tick=m=>{let d=m.duration||0;$('pgi').style.width=d?m.currentTime/d*100+'%':'0';$('vt').textContent=fm(m.currentTime)+" / "+fm(d)},zel=()=>{let s=B.children[vk];return s&&s.firstChild},zap=()=>{let m=zel();if(!m)return;let lx=(zs-1)*innerWidth/2,ly=(zs-1)*innerHeight/2;zx=Math.max(-lx,Math.min(lx,zx));zy=Math.max(-ly,Math.min(ly,zy));m.style.transform=`translate(${zx}px,${zy}px) scale(${zs})`},zr=()=>{let m=zel();zs=1;zx=zy=0;if(m){m.style.transition='transform .25s';zap();setTimeout(()=>m.style.transition='',260)}},dist=t=>Math.hypot(t[0].clientX-t[1].clientX,t[0].clientY-t[1].clientY);

function buildSlides(items,start){
  document.querySelectorAll('#vw .evcap').forEach(x=>x.remove());
  B.innerHTML='';vu=[];vn=items.length;zs=1;zx=zy=0;
  items.forEach(f=>{
    let isBlob=f instanceof Blob;
    let isV2=isBlob?f.type.startsWith('video'):f.type==='video';
    let isA=isBlob?f.type.startsWith('audio'):f.type==='audio';
    let u=isBlob?blobUrl(f):f.url;vu.push(isBlob?u:null);
    let m=document.createElement(isV2?'video':isA?'audio':'img'),s=document.createElement('div');
    s.className='vs';s.dataset.url=u;
    if(isV2||isA){
      m.playsInline=true;if(isV2)m.loop=true;
      m.preload='metadata';
      m.dataset.src=u;
      m.ontimeupdate=()=>m===cv&&tick(m);
    }else{m.decoding='async';m.src=u}
    s.append(m);B.append(s);
  });
  vo=1;pauseAll(null);$('vw').classList.add('sh');
  B.scrollLeft=start*B.clientWidth;vk=-1;vsel(start);
}
function openMedia(list,idx){ let items=list.map(m=>m.file?m.file:{url:m.url,type:m.type}); buildSlides(items,idx); }
function vopen(fs,k){ buildSlides((fs||[]).map(f=>f),k); }

function vsel(k){
  let pk=vk;vk=k;cv=null;zs=1;zx=zy=0;
  [...B.children].forEach((s,j)=>{
    let m=s.firstChild;m.style.transform='';
    if(!m)return;
    if(m.pause){
      if(j==k){
        let src=m.dataset.src||m.currentSrc||m.src;
        if(!m.getAttribute('src')){m.setAttribute('src',src)}
        m.preload='auto';
        cv=m;
        if(pk!==k){try{m.currentTime=0}catch{}}
        pauseAll(m);m.muted=false;playSafe(m);
      } else {
        try{m.pause()}catch{}
        try{m.currentTime=0}catch{}
        if(Math.abs(j-k)>1){
          m.preload='none';
          m.removeAttribute('src');
          try{m.load()}catch{}
        } else {
          m.preload='metadata';
        }
      }
    }
  });
  $('vn').textContent=vn>1?`${k+1}/${vn}`:'';
  $('vw').classList.toggle('isv',!!cv);
  if(cv)tick(cv);
}
B.onscroll=()=>{clearTimeout(B.t);B.t=setTimeout(()=>{let k=Math.round(B.scrollLeft/(B.clientWidth||1));k!==vk&&vsel(k)},90)};
const one=s=>{if(cv&&s.firstChild===cv)cv.paused?(playSafe(cv),flash(PL)):(cv.pause(),flash(PA))};
B.onclick=e=>{let s=e.target.closest('.vs');if(!s)return;tc++;clearTimeout(tm);tm=setTimeout(()=>{let c=tc;tc=0;if(c==1){one(s)}},280)};
B.addEventListener('touchstart',e=>{if(e.touches.length==2){d0=dist(e.touches);s0=zs;e.preventDefault()}else if(e.touches.length==1)p0={x:e.touches[0].clientX-zx,y:e.touches[0].clientY-zy}},{passive:false});
B.addEventListener('touchmove',e=>{if(e.touches.length==2){e.preventDefault();zs=Math.min(5,Math.max(1,s0*dist(e.touches)/d0));zap()}else if(zs>1&&e.touches.length==1){e.preventDefault();zx=e.touches[0].clientX-p0.x;zy=e.touches[0].clientY-p0.y;zap()}},{passive:false});
B.addEventListener('touchend',e=>{if(e.touches.length==0){if(zs<1.08&&zs!=1)zr()}else if(e.touches.length==1)p0={x:e.touches[0].clientX-zx,y:e.touches[0].clientY-zy}});
const sk=e=>{if(!cv||!cv.duration)return;let r=$('pg').getBoundingClientRect();let t=cv.duration*Math.min(1,Math.max(0,(e.clientX-r.left)/r.width));$('pgi').style.width=(t/cv.duration*100)+'%';seekV=t;let now=performance.now();if(now-seekT>80){seekT=now;try{cv.currentTime=t}catch{}}};
$('pg').onpointerdown=e=>{$('pg').setPointerCapture(e.pointerId);pd=1;sk(e)};
$('pg').onpointermove=e=>{if(!pd)return;sk(e)};
$('pg').onpointerup=$('pg').onpointercancel=()=>{if(pd&&cv){try{cv.currentTime=seekV}catch{}}pd=0};
const vclose=()=>{document.querySelectorAll('#vw .evcap').forEach(x=>x.remove());$('vw').classList.remove('sh');clearTimeout(tm);tc=0;B.querySelectorAll('video,audio').forEach(m=>{m.ontimeupdate=null;try{m.pause()}catch{};m.removeAttribute('src');try{m.load()}catch{}});B.innerHTML='';cv=null;vo=0;zs=1;zx=zy=0;fd.querySelectorAll('.wi').forEach(e=>{upd(e);play(e)})};

let ig=0;addEventListener('pointerdown',e=>{let a=document.activeElement,b=e.target.closest('.back,.vq,.mo');if(!b||!a||!/^(INPUT|TEXTAREA)$/.test(a.tagName)||e.target.closest('input,textarea'))return;if(b.classList.contains('mo')&&e.target!==b)return;a.blur();ig=Date.now();b.click()},true);addEventListener('click',e=>{if(ig&&e.isTrusted&&Date.now()-ig<700){e.stopPropagation();e.preventDefault();ig=0}},true);

/* === SUPABASE CONNECTION === */
const ap=p=>p&&{uid:p.id,name:p.name,country:p.country,age:p.age,gender:p.gender,pic:p.pic_url};
const adapt=w=>{let o=w.owner||{};let x={id:w.id,granter_id:w.granter_id,done:w.done,ev:(w.evidence||[]).map(m=>({url:m.url,type:m.type})),evText:w.evidence_text||'',evAt:w.evidence_at?Date.parse(w.evidence_at):0,doneAt:Date.parse(w.done_changed_at),title:w.title,text:w.body,ts:Date.parse(w.created_at),files:(w.media||[]).map(m=>({url:m.url,type:m.type})),owner:{uid:o.id,name:o.name,country:o.country,age:o.age,gender:o.gender,pic:avatarFor(o),online:W.isOnline(o)}};wc[w.id]=x;rx[w.id]=rx[w.id]||{id:w.id,lk:[],cm:[]};rx[w.id].bg=w.background==='blue'?'bg-blue':null;return x};
const adaptC=c=>({id:c.id,u:c.user_id,n:c.author&&c.author.name,p:avatarFor(c.author||{}),s:c.supports,t:c.body,media:c.media||[],ts:Date.parse(c.created_at),ed:c.edited_at?Date.parse(c.edited_at):0});
async function hydrate(list){let ids=list.map(w=>w.id);if(!ids.length)return;let gi=[...new Set(list.filter(w=>w.done&&w.granter_id).map(w=>w.granter_id))];let [S,G]=await Promise.all([W.wishStats(ids),gi.length?W.grantersFor(gi):Promise.resolve([])]);S.forEach(s=>{let r=rx[s.wish_id];if(!r)return;let n=+s.likes,m=!!s.mine_like;r.lk=[...(m?[acc.uid]:[]),...Array(Math.max(0,n-(m?1:0))).fill('x')];if(acc&&acc.guest&&guestLikes().includes(s.wish_id))r.lk=[acc.uid,...r.lk];r.cm=Array(+s.comments).fill(0).map(()=>({u:'x',t:'',ts:0}))});list.forEach(w=>{w.granter=w.done?G.find(g=>g.user_id==w.granter_id):null})}
async function loadMine(){ws=(await W.myWishes()).map(adapt);try{await hydrate(ws)}catch(e){}draw();paintBadges();paintViews()}
async function loadSaves(){let r=await W.mySaves();sv().ids=r.map(x=>x.wish_id);r.forEach(x=>x.wish&&adapt(x.wish))}
const dbg=t=>{let d=$('dbg');if(d)d.textContent=t};
async function boot(){loading(1,'Opening Wigrante...');try{await boot0()}finally{loading(-1,'x')}}
async function boot0(){loadPins();window.__feedP=W.feed().then(r=>r.map(adapt)).catch(()=>null);try{dbg('Checking your account...');let u=await W.user();W.verify().then(v=>{if(!v&&u)location.reload()});if(!u)dbg('Not logged in on this phone yet. Tap LOG IN or Make a wish.');if(u){let p=await W.myProfile();if(!p)dbg('Logged in as '+(u.email||'guest')+', but the wishing account is not finished. Tap Make a wish.');if(p){dbg('Opening your scroll...');acc=ap(p);render();syncGuestLikes();await Promise.all([loadMine(),loadSaves().catch(()=>{})]);try{W.sb.channel("nt").on("postgres_changes",{event:"INSERT",schema:"public",table:"notifications",filter:"user_id=eq."+acc.uid},()=>{if($("s5").classList.contains("on"))checkNotifs();else $("nn").classList.add("sh")}).subscribe()}catch(e){}try{(await W.ownedBgs()).forEach(b=>{let i=b==='blue'?'bg-blue':b;if(!bt().ids.includes(i))bt().ids.push(i)})}catch(e){}drawSv();await openFeed(null,0,false,true);recoverPay();setTimeout(runCleanup,8000);feedEvents();liveMine();return}}}catch(e){console.error(e);dbg('Error: '+(e.message||e));go(1);toast('Could not open your account: '+(e.message||e));return}acc={uid:'guest',name:'',pic:'',guest:true};try{await openFeed(null,0,false,true);feedEvents()}catch(e){acc=null;go(1)}}
/* === CHAT (wisher + granter) === */
let curChat=null,chSending=0,lastT=0,typT,chPoll=0;
function esc(x){return String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function pvChat(){let pv=$('ch-pv');pv.innerHTML=chMediaList.map((m,i)=>`<div class="pv">${m.type==='video'?`<video src="${m.url}" muted style="width:100%;height:100%;object-fit:cover"></video>`:`<img src="${m.url}" style="width:100%;height:100%;object-fit:cover">`}<button onclick="rmChatMedia(${i})">x</button></div>`).join('');pv.classList.toggle('sh',chMediaList.length>0)}
async function paintBadges(){try{let a=await W.unread(),c={};a.forEach(x=>c[x.wish_id]=(c[x.wish_id]||0)+1);document.querySelectorAll('#wl .wr').forEach(r=>{let n=c[r.dataset.id]||0,b=r.querySelector('.w-badge');if(b)b.textContent=n+(n==1?' message':' messages')})}catch(e){}}
async function callWish(w){try{
  if(w.owner&&w.owner.uid===acc.uid)return openChat(w,'wisher');
  w.granter_id=await W.wishGranter(w.id);let g=await W.myGranter();gAcc=g;
  if(w.granter_id===acc.uid)return openChat(w,'granter');
  if(g&&g.frozen_until&&new Date(g.frozen_until)>new Date())return toast('Your account is frozen because of repeated reports of scam or fraud. ⚠️ You can lock wishes again when the freeze ends.');
  if(w.granter_id)return toast('Sorry, this wish has a Granter. Please check another wish.');
  pendingW=w;if(!g){resetG();go(11)}else await startLock(w)
}catch(e){alert(e.message)}}
async function openChat(w,role){try{
  if(role==='granter')clearNudge(w.id);
  if(chPoll){clearInterval(chPoll);chPoll=0}if(curChat&&curChat.ch)W.unsub(curChat.ch);
  let search=role==='wisher'&&!w.granter_id,oid=role==='wisher'?w.granter_id:w.owner.uid,o=search?{}:((role==='wisher'?await W.granterInfo(oid):await W.profileInfo(oid))||{}),ms=await W.messages(w.id);
  curChat={w,role,other:o,oid,search,msgs:ms,sig:chSig(ms),edit:-1};
  $('ch-flag').style.visibility=role==='wisher'&&!search?'visible':'hidden';$('ch-flag').setAttribute('aria-pressed',role==='wisher'&&!search&&await W.myReport(w.id)?'true':'false');$('ch-typing').innerHTML='';
  document.querySelector('.ch-more').innerHTML=(search?'<div class="shimmer"></div>':'')+'MORE';
  if(search)$('ch-av').innerHTML='<div class="shimmer"></div>';else{av($('ch-av'),{pic:avatarFor(o),name:o.name});let im=$('ch-av').querySelector('img');if(im)im.style.cssText='width:100%;height:100%;object-fit:cover'}
  $('ch-txt').disabled=false;$('ch-txt').placeholder=role==='wisher'?'Chat with granter . . .':'Chat with wisher . . .';chMediaList=[];pvChat();
  go(8);drawChat();if(search&&!ms.length)$('ch-list').innerHTML='<div class="em">Waiting for a granter.<br>When someone locks your wish, you will chat here.<br>You can write to them now.</div>';
  if(!search)W.markRead(w.id);
  curChat.ch=W.subscribe(w.id,()=>chTick(true),uid=>{if(curChat&&uid!==acc.uid)showTyping()});chPoll=setInterval(chTick,1500)
}catch(e){alert(e.message)}}
const chSig=ms=>ms.length+':'+ms.map(m=>(m.edited_at||'')+(m.read_at||'')).join('|');
async function chTick(force){let c=curChat;if(document.hidden||!c)return;try{
  c.n=(c.n||0)+1;let joined=c.ch&&c.ch.state==='joined';
  if(c.search){let g=await W.wishGranter(c.w.id);if(g){c.w.granter_id=g;return openChat(c.w,'wisher')}}
  if(force||!joined||c.n%4===0){let ms=await W.messages(c.w.id),s=chSig(ms);if(c!==curChat)return;if(s!==c.sig){c.sig=s;c.msgs=ms;drawChat();if(!c.search)W.markRead(c.w.id)}}
  if(c.n%4===1&&c.oid){let ls=await W.lastSeen(c.oid);c.live=!!(ls&&Date.now()-Date.parse(ls)<130000)}
  let tp=(!joined||c.n%3===0)?await W.typingNow(c.w.id,'chat'):false;if(c!==curChat)return;if(tp)showTyping();else if(!c.typ)$('ch-typing').innerHTML=c.live?'<span style="color:#22c55e">● Live</span>':''}catch(e){}}
function chatMore(){let o=curChat&&curChat.other;if(!o||!o.name)return;fillMore(o)}
function backFromChat(){if(curChat&&curChat.role==='granter'){$('gb').classList.add('sh');return}leaveChat()}
function leaveChat(){if(chPoll){clearInterval(chPoll);chPoll=0}if(curChat&&curChat.ch)W.unsub(curChat.ch);curChat=null;go(6);if(wcur)setTimeout(()=>{let el=[...fd.children].find(x=>x.w&&x.w.id==wcur.id);if(el)fd.scrollTop=el.offsetTop},50)}
function drawChat(){if(!curChat)return;let f=document.createDocumentFragment();curChat.msgs.forEach((m,i)=>{let mine=m.sender_id===acc.uid,d=document.createElement('div');d.className='ch-msg '+(mine?'me':'granter');d.innerHTML=(m.body?'<div class="ch-bubble">'+esc(m.body)+'</div>':'')+((m.media||[]).length?'<div class="ch-media">'+m.media.map((x,j)=>'<div class="mm '+(x.type==='video'?'v':'')+'" data-j="'+j+'">'+(x.type==='video'?'<video src="'+esc(x.url)+'" preload="metadata"></video>':'<img src="'+esc(x.url)+'">')+'</div>').join('')+'</div>':'')+'<div class="ch-meta"><div class="mt">'+chTime(m.created_at)+(m.edited_at?' · edited '+chTime(m.edited_at):'')+'</div>'+(mine?'<div class="ms2'+(m.read_at?' sn':'')+'">'+(String(m.id).startsWith('t')?'Sending...':m.read_at?'✓✓ Seen '+chTime(m.read_at):'✓ Sent')+'</div><div class="ma"><b onclick="editChatMsg('+i+')">Edit</b><b class="d" onclick="delChatMsg('+i+')">Delete</b></div>':'')+'</div>';d.querySelectorAll('.mm').forEach(el=>el.onclick=()=>openMedia(m.media,+el.dataset.j));f.append(d)});$('ch-list').replaceChildren(f);$('ch-list').scrollTop=$('ch-list').scrollHeight;if(curChat&&curChat.typ)chTyping(true)}
$('ch-txt').addEventListener('input',()=>{let n=Date.now();if(curChat&&n-lastT>1200){lastT=n;try{if(curChat.ch&&curChat.ch.state==='joined')W.typing(curChat.ch,acc.uid)}catch(e){}W.typingPing(curChat.w.id,'chat').catch(()=>{})}});
/* === EXAMPLES + COMPETITION === */
const EX={1:[['https://i.postimg.cc/52KCrTS9/IMG-20261127-115849-443.jpg','image'],['https://i.postimg.cc/tCC7HDTV/IMG-20261127-115859-266.jpg','image'],['https://files.catbox.moe/18r5of.mp4','video']],2:[['https://i.postimg.cc/FsRF6RWT/IMG-20261127-121335-141.jpg','image'],['https://i.postimg.cc/Y2XMQ7rf/IMG-20261127-121326-658.jpg','image'],['https://files.catbox.moe/rm5l80.mp4','video']],3:[['https://i.postimg.cc/W3NcJWxg/IMG-20261127-121319-427.jpg','image'],['https://i.postimg.cc/jdw0NJkY/IMG-20261127-121312-144.jpg','image'],['https://files.catbox.moe/ii9qga.mp4','video']]};
function loadPins(){document.querySelectorAll('.pin').forEach(p=>{let [n,i]=p.dataset.k.split('-'),m=EX[n]&&EX[n][+i];if(!m||p.dataset.ok)return;p.dataset.ok=1;p.innerHTML=m[1]==='video'?`<video src="${m[0]}" muted autoplay loop playsinline preload="metadata"></video>`:`<img src="${m[0]}" decoding="async">`;p.onclick=()=>openMedia(EX[n].map(x=>({url:x[0],type:x[1]})),+i)})}
let RK={};
function badge(p){if(p>92)return '';
 if(p===1)return `<svg class="b1" viewBox="0 0 48 48" width="46" height="46"><defs><radialGradient id="b1g" cx=".4" cy=".35" r=".8"><stop offset="0" stop-color="#fff7c2"/><stop offset=".55" stop-color="#ffd23f"/><stop offset="1" stop-color="#b8860b"/></radialGradient></defs><path d="M7 31C3 22 6 13 13 9M41 31c4-9 1-18-6-22" stroke="#b8860b" stroke-width="3" fill="none" stroke-linecap="round"/><circle cx="24" cy="27" r="15" fill="url(#b1g)" stroke="#8a5a00" stroke-width="2.5"/><path d="M13 21l5 5 6-9 6 9 5-5-2.5 12h-17z" fill="#fff" stroke="#8a5a00" stroke-width="1.3"/><circle class="b1r" cx="24" cy="27" r="11" fill="none" stroke="#fff" stroke-opacity=".7" stroke-dasharray="3 5"/><path d="M40 4l1.4 3.6L45 9l-3.6 1.4L40 14l-1.4-3.6L35 9l3.6-1.4z" fill="#ffd23f"/></svg>`;
 if(p<=30){let S='M20 3l14 5v10c0 9-6 15-14 19C12 33 6 27 6 18V8z',T=p===2?['#f4f6fa','#9aa3b2','#5b6575',S]:p===3?['#ffd9b0','#d98a4a','#7a4018',S]:p<=10?['#7fb2ff','#2f6bff','#10308f','M20 3l15 8.5v17L20 37 5 28.5v-17z']:p<=20?['#d9a8ff','#8a3ffc','#3d0f8a','M20 2l16 18-16 18L4 20z']:['#8ff0e0','#10b5a0','#0a5c52','M4 20a16 16 0 1 0 32 0a16 16 0 1 0-32 0z'];
  return `<svg viewBox="0 0 40 40" width="38" height="38"><defs><linearGradient id="bg${p}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${T[0]}"/><stop offset="1" stop-color="${T[1]}"/></linearGradient></defs><path d="${T[3]}" fill="url(#bg${p})" stroke="${T[2]}" stroke-width="2.2" stroke-linejoin="round"/><text x="20" y="25" text-anchor="middle" font-size="${p>9?13:15}" font-weight="800" fill="#fff" stroke="${T[2]}" stroke-width=".7" font-family="sans-serif">${p}</text></svg>`}
 let t=p<=61?['#c9ced6','#6b7280']:['#d9955a','#7a4a1a'];return `<svg viewBox="0 0 40 40" width="34" height="34"><circle cx="20" cy="20" r="17" fill="${t[0]}" stroke="${t[1]}" stroke-width="3"/><path d="M20 9l3 7 7 .6-5.3 4.7 1.6 7.2L20 24.8l-6.3 3.7 1.6-7.2L10 16.6l7-.6z" fill="#fff"/></svg>`}
async function renderRank(){let box=$('se-default-area');try{let rows=await W.ranking();RK={};let h='<div class="se-title">COMPETITION</div>';rows.forEach(r=>{RK[r.user_id]=r;h+=`<div class="se-comp-box"><div class="se-comp-left"><span class="se-comp-num">${r.position}.</span><div class="se-comp-circle">${avatarFor(r)?`<img src="${esc(avatarFor(r))}" style="width:100%;height:100%;object-fit:cover">`:''}</div><span style="font-size:.7rem;font-weight:700;color:#0000a0">${r.fulfilled} wishes done</span></div><div class="se-comp-more" onclick="rankMore('${r.user_id}')">MORE</div><div class="se-comp-right" style="border:none;overflow:visible;background:none;width:auto;height:auto">${badge(+r.position)}</div></div>`});if(!rows.length)h+='<div class="se-empty">No granters yet. Be the first.</div>';box.innerHTML=h}catch(e){console.error(e)}}
function rankMore(id){let r=RK[id];if(r)fillMore(r)}
async function showPos(){if(acc&&acc.guest)return gate('Create a free account to see your position.');try{let g=await W.myGranter();if(!g)return toast('Create a granter account first to see your position');let r=await W.myRank(acc.uid);$('pos-overlay').querySelector('.pos-num').textContent=r?r.position:'-';$('pos-overlay').classList.add('sh')}catch(e){}}
/* === GRANTER ACCOUNT + PAYMENTS === */
const PRICE_KES=52,PRICE_TXT='0.40$',FREE_LOCKS=3;
const PRICES={lock:{kes:52,txt:'0.40$'},wish_pack:{kes:260,txt:'2$'},background:{kes:100,txt:'0.77$'}};
$('pk').textContent=PRICE_KES;document.querySelectorAll('.ptxt').forEach(e=>e.textContent=PRICE_TXT);
let gAcc=null,gEdit=0,gpic=null,pendingW=null;
async function shrink(f,mx){try{let b=await createImageBitmap(f),k=Math.min(1,(mx||512)/Math.max(b.width,b.height)),c=document.createElement('canvas');c.width=Math.round(b.width*k);c.height=Math.round(b.height*k);c.getContext('2d').drawImage(b,0,0,c.width,c.height);return await new Promise(r=>c.toBlob(r,'image/jpeg',.85))}catch(e){return f}}
$('file-gpic').onchange=async e=>{let f=e.target.files[0];e.target.value='';if(!f)return;gpic=await shrink(f);let im=$('g-pic');im.src=URL.createObjectURL(gpic);im.style.display='block'};
function resetG(){gEdit=0;gpic=null;$('g-business').value='';$('g-h').textContent='CREATE A GRANTER ACCOUNT FIRST';$('g-del').style.display='none'}
function fillG(){let g=gAcc||{};$('g-business').value=g.business||'';gpic=null;$('g-h').textContent='EDIT YOUR GRANTER ACCOUNT';$('g-del').style.display='block'}
function gBack(){gEdit?go(8):go(6)}
function gbYes(){$('gb').classList.remove('sh');gEdit=1;fillG();go(11)}
function gbNo(){$('gb').classList.remove('sh');leaveChat()}
async function saveGranter(){let v=k=>$(k).value.trim(),a={name:acc.name||'New user',country:acc.country||null,age:acc.age||null,gender:acc.gender||null,business:v('g-business'),pic_url:acc.pic||null};if(!a.business)return alert('Please tell us what business you deal in.');try{gAcc=await W.saveGranter(a,null);gpic=null;liveGranter();if(gEdit){gEdit=0;go(8)}else{if(pendingW)await startLock(pendingW);else go(6)}}catch(e){alert(e.message)}}
const delG=()=>ask('This permanently deletes your granter account. Type DELETE to confirm.',1,async()=>{try{await W.deleteGranter()}catch(e){return alert(e.message)}gAcc=null;gEdit=0;leaveChat();toast('Granter account deleted')},'Delete');
function payBusy(x){let b=$('pay-btn');b.style.opacity=x?.6:1;b.style.pointerEvents=x?'none':'';b.textContent=x?'Processing...':PRICE_TXT}
async function payFor(kind,extra,done){try{let u=await W.user();if(!(await loadPaystack()))return alert('Payment could not load. Check your internet and try again.');let ref='wg-'+kind+'-'+Date.now()+'-'+Math.random().toString(36).slice(2,8);payBusy(1);PaystackPop.setup({key:W.PAYSTACK_PUBLIC_KEY,email:u.email||('wg-'+u.id.slice(0,8)+'@wigrante.app'),amount:PRICES[kind].kes*100,currency:'KES',ref,metadata:{uid:u.id,kind,...extra},callback:function(r){setPend({ref:r.reference,kind,wish_id:extra.wish_id,background:extra.background});confirmPay(r.reference,done)},onClose:function(){payBusy(0)}}).openIframe()}catch(e){payBusy(0);alert(e.message)}}
const getPend=()=>{try{return JSON.parse(localStorage.getItem('wgPending')||'null')}catch(e){return null}};
const setPend=p=>{try{p?localStorage.setItem('wgPending',JSON.stringify(p)):localStorage.removeItem('wgPending')}catch(e){}};
async function confirmPay(ref,done){loading(1,'Confirming your payment...');let err='';try{for(let i=0;i<4;i++){try{let r=await W.sb.functions.invoke('paystack',{body:{reference:ref}});if(r.error)throw r.error;let d=r.data;if(!d||!d.ok)throw new Error((d&&d.error)||'not confirmed');setPend(null);if(done)await done(d);return true}catch(e){err=e.message||String(e);if(/not successful/i.test(err))break;if(i<3)await new Promise(s=>setTimeout(s,2500))}}
  alert(/not successful/i.test(err)?'The payment did not complete, so you were not charged.':'Your payment went through, but we could not finish setting it up yet ('+err+'). Do NOT pay again. Tap "Already paid?" on the pay screen, or reopen the app, and it finishes automatically. Your reference: '+ref);return false}finally{loading(-1,'x');payBusy(0)}}
async function recoverPay(manual){let p=getPend();if(!p&&manual){let ref=prompt('Paste your payment reference (it starts with wg-). You can find it in your Paystack receipt or dashboard.');if(!ref)return;p={ref:ref.trim(),kind:'lock'}}if(!p)return;
  await confirmPay(p.ref,async d=>{if(p.kind==='lock'){if(!d.locked)return toast('That wish was taken by another granter. Your payment is being refunded.');let w=wc[d.wish_id]||adapt(ok(await sb.from('wishes').select(W.WISH_SELECT).eq('id',d.wish_id).single()));w.granter_id=acc.uid;await openChat(w,'granter')}else if(p.kind==='background'){bt().ids.push('bg-'+p.background);toast('Your background is ready')}else toast('Your 20 extra wishes are ready')})}
function payLock(){if(!pendingW)return;let w=pendingW;payFor('lock',{wish_id:w.id},async d=>{if(!d.locked){alert(({taken:'Sorry, another granter locked this wish first.',own:'You cannot lock your own wish.',frozen:'Your granter account is frozen right now.',no_granter:'Your granter account was not found.',missing:'This wish no longer exists.'})[d.reason||'taken']+' Your payment is being refunded.');return go(6)}w.granter_id=acc.uid;await openChat(w,'granter');toast('Payment confirmed. This wish is locked for you.')})}
/* === WISH DONE TICK + NOTIFICATIONS === */
const TICK_WAIT_MS=864000000,TICK_TXT='10 days';
async function tickWish(id){let w=wc[id];if(!w)return;if(!w.granter_id){try{let g=await W.wishGranter(id);if(g)w.granter_id=g}catch(e){}if(!w.granter_id)return toast('A granter must lock your wish first')}
  if(!w.done)return ask("Confirm that your wish has been granted? The granter earns 1 point, your wish gets a Wigrante stamp, and the call button disappears. You cannot undo this for "+TICK_TXT+". The wish stays visible with its stamp for one month, then it is removed. The granter keeps the point.",0,()=>doDone(id,true),'Confirm');
  if(Date.now()-w.doneAt<TICK_WAIT_MS)return toast('You can change this after '+TICK_TXT);
  ask('Remove the tick from this wish?',0,()=>doDone(id,false),'Confirm')}
async function doDone(id,d){try{await W.setDone(id,d);await loadMine();toast(d?'Marked as granted. The granter gets 1 point and a stamp on your wish.':'Tick removed.')}catch(e){toast(/WAIT/.test(e.message)?'You can change this after '+TICK_TXT:e.message)}}
let nSkip=0,NT={},NTF=[];
const leaveNotifs=()=>{nSkip=1;go(5)};
const ntCol=(o,k)=>{NT[k]=o;return `<div class="col"><div class="cir">${o.name||o.pic_url?`<img src="${esc(avatarFor(o))}">`:''}</div><div class="mb" onclick="ntMore('${k}')">MORE</div></div>`};
function ntMore(k){let o=NT[k];if(o)fillMore(o)}
async function ntDel(k,el){try{await W.delNotifs(k==='f'?NTF:[k])}catch(e){}el.closest('.nc').remove();if(!$('nt-grid').children.length)leaveNotifs()}
async function ntUnlock(id,el){try{await W.releaseLock(id);toast('Your wish is open to other granters again');el.closest('.nc').remove();await loadMine();if(!$('nt-grid').children.length)leaveNotifs()}catch(e){toast('You can unlock after 7 days without a reply')}}
async function checkNotifs(force){if(nSkip&&!force){nSkip=0;return}nSkip=0;try{
  let [n,u0]=await Promise.all([W.notifs(),W.unlockable()]);let dis={};try{dis=JSON.parse(localStorage.getItem('wgUnl')||'{}')}catch(e){}let u=u0.filter(id=>!(dis[id]>Date.now()-864e5));if(!n.length&&!u.length||(!force&&!$('s5').classList.contains('on')))return;
  let ful=n.filter(x=>x.kind==='fulfilled'),rem=n.filter(x=>x.kind==='removed'),f=ful.length||rem.length?await W.fulfilled():[],c=ful.length||rem.length?await W.pointCount():0,h='';NT={};NTF=ful.map(x=>x.id);
  if(ful.length)h+=`<div class="nc w"><span class="nx" onclick="ntDel('f',this)">X</span><div class="row">${f.map(x=>ntCol(x.owner||{},'f'+x.id)).join('')}</div><div style="text-transform:uppercase;font-size:1rem;font-weight:700">CONGRATULATIONS 🎉<br>YOU HAVE FULFILLED ${c} WISH${c==1?'':'ES'} .</div></div>`;
  for(const x of rem){let p=await W.profileInfo(x.payload.wisher_id)||{};h+=`<div class="nc"><span class="nx" onclick="ntDel('${x.id}',this)">X</span>${ntCol(p,'r'+x.id)}<div>A wisher has just removed you from wish done list . So now you have fulfilled ${c} wish${c==1?'':'es'} only .</div></div>`}
  for(const x of n.filter(x=>x.kind==='unlocked')){let p=await W.profileInfo(x.payload.wisher_id)||{};h+=`<div class="nc"><span class="nx" onclick="ntDel('${x.id}',this)">X</span>${ntCol(p,'u'+x.id)}<div>${esc(p.name||'A wisher')} unlocked you from the wish "${esc(x.payload.title||'')}" because you did not reply for 7 days. The wish is open to other granters again.</div></div>`}
  for(const x of n.filter(x=>x.kind==='wish_deleted'))h+=`<div class="nc"><span class="nx" onclick="ntDel('${x.id}',this)">X</span><div>${x.payload.account?'The wisher deleted their account, so the wish':'The wisher deleted the wish'} "${esc(x.payload.title||'')}" ${x.payload.account?'that you had locked is gone.':'that you had locked.'}</div></div>`;
  u.forEach(id=>{let w=wc[id];h+=`<div class="nc"><span class="nx" onclick="unlDismiss('${id}',this)">X</span><b>${esc(w?w.title:'')}</b><div style="color:#000;font-size:.72rem">If your current granter is not actively participating, you can release this lock.<br>Your wish will be re-opened to other granters who are ready and willing to fulfil your wish.</div><div class="ub" onclick="ntUnlock('${id}',this)">UNLOCK YOUR WISH</div></div>`});
  $('nt-grid').innerHTML=h;go(13);if(n.length)W.delNotifs(n.map(x=>x.id)).catch(()=>{})}catch(e){console.error(e)}}
/* === LOADING INDICATORS === */
let ldN=0,bzN=0;
let bzT=0;
function loading(d,msg){ldN=Math.max(0,ldN+d);$('ld').classList.toggle('on',ldN>0);if(msg){bzN=Math.max(0,bzN+d);$('bz').classList.toggle('sh',bzN>0);if(d>0)$('bz-t').textContent=msg;clearTimeout(bzT);if(bzN>0)bzT=setTimeout(()=>{ldN=0;bzN=0;$('ld').classList.remove('on');$('bz').classList.remove('sh');toast('This is taking long. Check your internet and try again.')},30000)}}
addEventListener('unhandledrejection',e=>{reportErr((e.reason&&e.reason.message)||e.reason);ldN=0;bzN=0;$('ld').classList.remove('on');$('bz').classList.remove('sh')});
const friendly=e=>/SLOW_DOWN/.test(e.message)?'Slow down a little. Try again in a few seconds.':/abort/i.test(e.message)?'This is taking too long. Check your internet and try again.':e.message;
(()=>{W._up=W.upload;const M={createWish:'Posting your wish...',editWish:'Saving your wish...',saveProfile:'Saving your account...',saveGranter:'Saving...',signUp:'Creating your account...',signIn:'Logging you in...',deleteAccount:'Deleting your account...',addComment:'Posting your comment...',editComment:'Saving...',deleteComment:'Deleting...',upload:'Uploading...',postEvidence:'Posting your proof...',deleteEvidence:'Removing...',releaseLock:'Unlocking your wish...',setDone:'Saving...',deleteWish:'Deleting your wish...'},READ=['wishStats','wishViewers','feed','myWishes','search','messages','comments','commentsFor','likesFor','mySaves','notifs','ranking','myProfile','myGranter','granterInfo','profileInfo','wishGranter','unlockable','fulfilled','pointCount','grantersFor','ownedBgs','lockCount','myReport'],skip=['wishRow','newerCount','verify','cleanup','_up','viewWish','myViewCounts','ping','isOnline','subscribe','typing','unsub','user','markRead','unread','messages','comments','typingPing','typingNow','lastSeen'];
Object.keys(W).forEach(k=>{let f=W[k];if(typeof f!=='function'||skip.includes(k))return;W[k]=async(...a)=>{loading(1,M[k]);try{for(let t=0;;t++){try{return await f.apply(W,a)}catch(e){if(READ.includes(k)&&t<2&&/fetch|network|load failed|timeout|abort/i.test(e.message||'')){await new Promise(s=>setTimeout(s,700*(t+1)));continue}throw e}}}finally{loading(-1,M[k])}}})})();
addEventListener('offline',()=>toast('You are offline. Check your internet.'));
async function doLogin(){try{let em=$('li-em').value.trim().toLowerCase(),p=$('li-pw').value;if(!em||!p)return alert('Enter your email and password.');await W.signIn(em,p);if(!(await W.myProfile())){toast('No wishing account yet. Tap Make a wish to create one.');return go(1)}await boot()}catch(e){alert(e.message)}}
function forgotPw(){alert('Message us on Instagram @wigrante with the email you signed up with, and we will reset your password for you.');window.open('https://www.instagram.com/wigrante','_blank')}
/* === FULFILLED STAMP + THUD === */
let AC=null;
const unlockAudio=()=>{try{AC=AC||new (window.AudioContext||window.webkitAudioContext)();if(AC.state==='suspended')AC.resume()}catch(e){}};
addEventListener('pointerdown',unlockAudio,{passive:true});addEventListener('touchend',unlockAudio,{passive:true});
function thud(){try{if(!AC||AC.state!=='running')return;let t=AC.currentTime,o=AC.createOscillator(),g=AC.createGain();o.type='sine';o.frequency.setValueAtTime(190,t);o.frequency.exponentialRampToValueAtTime(52,t+.22);g.gain.setValueAtTime(1,t);g.gain.exponentialRampToValueAtTime(.001,t+.5);o.connect(g);g.connect(AC.destination);o.start(t);o.stop(t+.55);
 let n=AC.createBuffer(1,Math.floor(AC.sampleRate*.14),AC.sampleRate),d=n.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/d.length,2.5);let s=AC.createBufferSource(),f=AC.createBiquadFilter(),g2=AC.createGain();s.buffer=n;f.type='lowpass';f.frequency.value=1500;g2.gain.value=.8;s.connect(f);f.connect(g2);g2.connect(AC.destination);s.start(t)}catch(e){}}
function stampIn(e){if(EV)return;let s=e&&e.querySelector&&e.querySelector('.stamp');if(!s)return;s.classList.remove('go');void s.offsetWidth;s.classList.add('go');setTimeout(()=>{thud();try{navigator.vibrate&&navigator.vibrate(40)}catch(x){}},230)}
function stampHTML(w){let g=w.granter,id='sp'+String(w.id).replace(/\W/g,''),n=esc((g.name||'').toUpperCase().slice(0,16)),b=esc((g.business||'').slice(0,24)),pic=`<image href="${esc(avatarFor(g))}" x="41" y="24" width="38" height="38" clip-path="url(#${id}c)" preserveAspectRatio="xMidYMid slice"/>`;
 return `<div class="stamp" onclick="bigStamp('${w.id}')"><svg viewBox="0 0 120 120"><defs><path id="${id}" d="M60,60 m-45,0 a45,45 0 1,1 90,0 a45,45 0 1,1 -90,0"/><clipPath id="${id}c"><circle cx="60" cy="43" r="19"/></clipPath></defs><circle cx="60" cy="60" r="58" fill="rgba(255,255,255,.9)"/><g fill="none" stroke="#0000a0"><circle cx="60" cy="60" r="56" stroke-width="3"/><circle cx="60" cy="60" r="34" stroke-width="1.6"/></g><text fill="#0000a0" font-family="sans-serif" font-weight="800" font-size="10.5" letter-spacing="1"><textPath href="#${id}">WIGRANTE ★ WISH FULFILLED ★ </textPath></text>${pic}<circle cx="60" cy="43" r="19" fill="none" stroke="#0000a0" stroke-width="1.6"/><text x="60" y="76" text-anchor="middle" fill="#0000a0" font-family="sans-serif" font-weight="800" font-size="9" textLength="${Math.min(56,n.length*6)}" lengthAdjust="spacingAndGlyphs">${n}</text><text x="60" y="87" text-anchor="middle" fill="#0000a0" font-family="sans-serif" font-weight="600" font-size="7.5" textLength="${Math.min(44,b.length*4.6)}" lengthAdjust="spacingAndGlyphs">${b}</text></svg></div>`}

let feedList=null,feedTop=0;
let cmPoll=0,cmSig='',lastCT=0;
const cmS=l=>l.length+':'+l.map(c=>(c.ed||'')+c.t).join('|');
async function cmTick(){if(document.hidden||!cw||!$('cm').classList.contains('sh'))return;try{let l=(await W.comments(cw.w.id)).map(adaptC),s=cmS(l);if(s!==cmSig&&!ec){cmSig=s;rx[cw.w.id].cm=l;drawCm()}let tp=await W.typingNow(cw.w.id,'comment');$('cm-typing').textContent=tp?'Someone is typing a comment . . .':''}catch(e){}}
document.querySelectorAll('textarea,input[type=text],input[type=number]').forEach(e=>{e.setAttribute('autocorrect','off');e.setAttribute('spellcheck','false')});
/* === FIRST-TIME GUIDE, WATCHDOG, ERROR LOG === */
const loadPaystack=()=>new Promise(res=>{if(window.PaystackPop)return res(true);let s=document.createElement('script');s.src='https://js.paystack.co/v1/inline.js';s.onload=()=>res(true);s.onerror=()=>res(false);document.head.append(s)});
let errN=0;
function reportErr(m){try{if(!m||errN++>=5)return;W.sb.from('client_errors').insert({msg:String(m).slice(0,400),page:location.pathname,ua:navigator.userAgent.slice(0,200)}).then(()=>{})}catch(e){}}
addEventListener('error',e=>reportErr(e.message));
setInterval(()=>{try{$('net').classList.toggle('sh',(W.bad||0)>=2||(W.lat||0)>6000)}catch(e){}},10000);
async function startLock(w){pendingW=w;let n=await W.lockCount();if(n<FREE_LOCKS){let r=await W.freeLock(w.id);if(r==='ok'){w.granter_id=acc.uid;setNudge(w.id);let left=FREE_LOCKS-n-1;await openChat(w,'granter');toast('Wish locked for free! You have '+left+' free lock'+(left==1?'':'s')+' left.');return}if(r==='taken')return toast('Sorry, this wish has a Granter. Please check another wish.');if(r==='own')return toast('You cannot lock your own wish.');if(r==='frozen')return toast('Your account is frozen right now. You can lock wishes again when the freeze ends.');if(r!=='pay')return toast('Could not lock this wish. Please try again.')}go(12)}
const EYE='<svg viewBox="0 0 24 24" fill="none" stroke="#0000a0" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const seenV=new Set();
function markView(w){if(!w||!acc||seenV.has(w.id)||(w.owner&&w.owner.uid===acc.uid))return;seenV.add(w.id);W.viewWish(w.id).catch(()=>{})}
async function paintViews(){try{(await W.myViewCounts()).forEach(r=>{let b=document.querySelector('.vws b[data-v="'+r.wish_id+'"]');if(b)b.textContent=r.n})}catch(e){}}
async function showViewers(id){try{let l=await W.wishViewers(id);$('vm-l').innerHTML=l.length?l.map(v=>`<div class="vr"><div class="vp">${avatarFor(v)?`<img src="${esc(avatarFor(v))}">`:''}</div><div><b>${esc(v.name||'')}</b><br><small>${esc(v.country||'')}${v.age?' · '+esc(v.age):''}${v.gender?' · '+esc(v.gender):''}</small></div><small class="vt">${dt(Date.parse(v.seen_at))}</small></div>`).join(''):'<div class="em" style="height:auto;padding:20px 0">Nobody has viewed this wish yet.</div>';$('vm').classList.add('sh')}catch(e){toast('Could not load viewers. Try again.')}}
function bigStamp(id){let w=wc[id];if(!w||!w.granter)return;let g=w.granter;$('sv-b').innerHTML=stampHTML(w)+`<p class="svt"><b>${esc(g.name||'')}</b><br>${esc(g.business||'')}</p><p class="svs">Wish fulfilled. It stays visible for one month. Tap anywhere to close.</p>`;$('sv').classList.add('sh')}
async function sendMedia(list){let done=list.filter(x=>!x.url.startsWith('data:')),need=list.filter(x=>x.url.startsWith('data:'));let blobs=await Promise.all(need.map(async x=>await (await fetch(x.url)).blob()));let up=await W.uploadAll(blobs,acc.uid);return [...done,...up]}
document.addEventListener('change',e=>{let t=e.target;if(t&&t.type==='file'&&t.files)for(const f of t.files)if(f.type.startsWith('video')&&f.size>35*1048576){alert('This video is too big. Please choose a shorter video (under 35 MB).');t.value='';e.stopImmediatePropagation();return}},true);
function runCleanup(){try{let t=+localStorage.getItem('wgClean')||0;if(Date.now()-t<6*3600*1000)return;localStorage.setItem('wgClean',Date.now());W.cleanup().catch(()=>{})}catch(e){}}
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
function evView(w){document.querySelectorAll('#fd video').forEach(v=>v.pause());if(w.ev&&w.ev.length){openMedia(w.ev,0);let vw=$('vw');if(vw){vw.querySelectorAll('.evcap').forEach(x=>x.remove());if(w.evText)vw.insertAdjacentHTML('beforeend','<div class="evcap">'+esc(w.evText)+'</div>')}}else{EV={w};$('ev-m').innerHTML='';$('ev-bar').innerHTML='';$('ev-t').textContent=w.evText||'';$('evw').classList.add('sh')}}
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
function goPost(){acc=null;go(1)}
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
function eye(id,b){let i=$(id);i.type=i.type==='password'?'text':'password';b.textContent=i.type==='password'?'SHOW':'HIDE'}
boot();
