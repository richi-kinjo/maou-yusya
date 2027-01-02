// 通信。部屋の場所は rooms/<パスワードから作った文字>。
// 部屋: {host, at, p:{人のID:{name,on,j}}, seat:{w,k,p,b: 人のID}, pos:{a,b,c: 職業の文字}, g:{id,rev,s,ev,by}}
const roomKey=async pw=>{const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('maou:'+pw.trim()));return[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('').slice(0,40)};
const FirebaseNet=async cfg=>{
 const add=u=>new Promise((ok,ng)=>{const s=document.createElement('script');s.src=u;s.onload=ok;s.onerror=()=>ng(Error('通信の部品を読みこめなかった'));document.head.append(s)});
 const V='https://www.gstatic.com/firebasejs/10.12.2/';await add(V+'firebase-app-compat.js');await Promise.all([add(V+'firebase-auth-compat.js'),add(V+'firebase-database-compat.js')]);
 firebase.initializeApp(cfg);const uid=(await firebase.auth().signInAnonymously()).user.uid,db=firebase.database(),now=firebase.database.ServerValue.TIMESTAMP;
 let ref=null,me=null,offs=[],leaving=Promise.resolve();
 const listen=(name,cbR,cbG)=>{const room={host:'',p:{},seat:{},pos:{}};let got=0;me=ref.child('p/'+uid);
  const on=(r,f,ty='value')=>{r.on(ty,f);offs.push(()=>r.off(ty,f))};
  on(db.ref('.info/connected'),async s=>{if(!s.val()||!me)return;const m=me;if(!(await m.child('name').get().catch(()=>({exists:()=>false}))).exists()||m!==me)return;await me.child('on').onDisconnect().set(false);me.child('on').set(true).catch(()=>{})});
  for(const k of['host','p','seat','pos'])on(ref.child(k),s=>{room[k]=s.val()||(k==='host'?'':{});got|={host:1,p:2,seat:4,pos:8}[k];if(got===15)cbR(room)});
  on(ref.child('g'),s=>cbG(s.val()))};
 return{uid,
  async create(pw,name,cbR,cbG){await leaving;ref=db.ref('rooms/'+await roomKey(pw));const old=(await ref.get()).val();
   if(old&&old.at>Date.now()-43200000){
    if(Object.entries(old.p||{}).some(([k,x])=>k!==uid&&x.on))throw Error('そのパスワードの部屋は今使われているよ。「部屋に入る」で入るか、別のパスワードにしてね');
    if(old.host!==uid){await ref.child('p/'+uid).set({name,on:true,j:now});await ref.child('host').set(uid)}}   // 誰もいない部屋は引き取って建て直す
   await ref.set({host:uid,at:now,p:{[uid]:{name,on:true,j:now}}});listen(name,cbR,cbG)},
  async join(pw,name,cbR,cbG){await leaving;ref=db.ref('rooms/'+await roomKey(pw));const h=(await ref.child('host').get()).val();if(!h)throw Error('その部屋は見つからない。パスワードを確かめてね');
   const m=(await ref.child('p/'+uid).get()).val();await ref.child('p/'+uid).set({name,on:true,j:m?m.j:now});listen(name,cbR,cbG)},
  async seat(s,take){if(!take)return ref.child('seat/'+s).remove();const r=await ref.child('seat/'+s).transaction(v=>v===null?uid:undefined).catch(()=>({err:1}));return r.err?'deny':r.committed},
  // 席A〜C（a,b,c）に、自分の職業を座らせる。take が false なら空ける
  async pos(c,j,take){const r=ref.child('pos/'+c);if(!take)return r.remove().then(()=>true,()=>false);const t=await r.transaction(v=>v===null?j:undefined).catch(()=>({err:1}));return t.err?'deny':t.committed},
  takeHost:()=>ref.child('host').set(uid).catch(()=>{}),
  async push(p){const r=await ref.child('g').transaction(v=>(v?v.rev===p.rev-1:p.rev===1)?p:undefined,undefined,false).catch(()=>({}));return!!r.committed},
  getG:async()=>(await ref.child('g').get()).val(),
  // 役職を選ぶところからやり直す（部屋を建てた人だけ）
  reset:()=>ref.update({g:null,seat:null,pos:null,at:now}),
  // 部屋がなくなっていたとき。書きこまずに離れる
  drop(){offs.forEach(f=>f());offs=[];if(me)me.child('on').onDisconnect().cancel().catch(()=>{});ref=me=null},
  // 最後の1人なら部屋ごと消す。消したら true
  leave(){offs.forEach(f=>f());offs=[];const r=ref,m=me;ref=me=null;if(!m)return Promise.resolve(false);
   const go=async()=>{await m.child('on').onDisconnect().cancel().catch(()=>{});
    try{const v=(await r.get()).val();if(!v)return true;if(!Object.entries(v.p||{}).some(([k,x])=>k!==uid&&x.on)){if(v.host!==uid)await r.child('host').set(uid);await r.remove();return true}}catch(e){console.warn(e)}
    await m.child('on').set(false).catch(()=>{});return false};
   const q=go();leaving=Promise.race([q,new Promise(f=>setTimeout(f,6000))]);return q}}};
// 同じブラウザの別タブどうしでつなぐ、動作確認用の通信（アドレスの最後に #local をつけたとき）
const LocalNet=async()=>{
 const uid=sessionStorage.u||(sessionStorage.u='u'+Math.random().toString(36).slice(2,8));let key='',tm=0,lastR='',lastG='';
 const get=()=>JSON.parse(localStorage.getItem(key)||'null'),mod=f=>{const r=get();f(r);localStorage.setItem(key,JSON.stringify(r))};
 const listen=(cbR,cbG)=>{lastR='';lastG='';tm=setInterval(()=>{const r=get()||{host:'',p:{}};const{g,...x}=r,t=JSON.stringify(x);if(t!==lastR){lastR=t;cbR({host:x.host,p:x.p,seat:x.seat||{},pos:x.pos||{}})}const q=g?g.id+g.rev:'-';if(q!==lastG){lastG=q;cbG(g||null)}},60)};
 addEventListener('pagehide',()=>key&&get()&&mod(r=>r.p[uid]&&(r.p[uid].on=false)));
 return{uid,async create(pw,name,a,b){key='room'+await roomKey(pw);const o=get();if(o&&Object.entries(o.p).some(([k,x])=>k!==uid&&x.on))throw Error('そのパスワードの部屋は今使われているよ。「部屋に入る」で入るか、別のパスワードにしてね');localStorage.setItem(key,JSON.stringify({host:uid,p:{[uid]:{name,on:true,j:Date.now()}},seat:{}}));listen(a,b)},
  async join(pw,name,a,b){key='room'+await roomKey(pw);if(!get())throw Error('その部屋は見つからない。パスワードを確かめてね');mod(r=>r.p[uid]={name,on:true,j:(r.p[uid]||{j:Date.now()}).j});listen(a,b)},
  async seat(s,t){let ok=true;mod(r=>{if(t){if(r.seat[s])ok=false;else r.seat[s]=uid}else delete r.seat[s]});return ok},
  async pos(c,j,t){let ok=true;mod(r=>{r.pos=r.pos||{};if(!t)delete r.pos[c];else if(r.pos[c])ok=false;else r.pos[c]=j});return ok},
  async takeHost(){mod(r=>r.host=uid)},async push(p){let ok=true;mod(r=>{if(r.g?r.g.rev!==p.rev-1:p.rev!==1)ok=false;else r.g=p});return ok},
  getG:async()=>get().g,reset:async()=>mod(r=>{delete r.g;r.seat={};r.pos={}}),drop(){clearInterval(tm);key=''},
  async leave(){clearInterval(tm);const o=get();let gone=!o;if(o){if(Object.entries(o.p).some(([k,x])=>k!==uid&&x.on))mod(r=>r.p[uid].on=false);else{localStorage.removeItem(key);gone=true}}key='';return gone}}};
