// 通信。部屋の場所は rooms/<パスワードから作った文字>。
// 部屋: {host, at, p:{人のID:{name,on,j}}, seat:{w,k,p,b: 人のID}, g:{id,rev,s,ev,by}}
const roomKey=async pw=>{const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('maou:'+pw.trim()));return[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('').slice(0,40)};
const FirebaseNet=async cfg=>{
 const add=u=>new Promise((ok,ng)=>{const s=document.createElement('script');s.src=u;s.onload=ok;s.onerror=()=>ng(Error('通信の部品を読みこめなかった'));document.head.append(s)});
 const V='https://www.gstatic.com/firebasejs/10.12.2/';await add(V+'firebase-app-compat.js');await Promise.all([add(V+'firebase-auth-compat.js'),add(V+'firebase-database-compat.js')]);
 firebase.initializeApp(cfg);const uid=(await firebase.auth().signInAnonymously()).user.uid,db=firebase.database(),now=firebase.database.ServerValue.TIMESTAMP;
 let ref=null,me=null,offs=[];
 const listen=(name,cbR,cbG)=>{const room={host:'',p:{},seat:{}};let got=0;me=ref.child('p/'+uid);
  const on=(r,f,ty='value')=>{r.on(ty,f);offs.push(()=>r.off(ty,f))};
  on(db.ref('.info/connected'),async s=>{if(!s.val())return;await me.child('on').onDisconnect().set(false);me.child('on').set(true).catch(()=>{})});
  for(const k of['host','p','seat'])on(ref.child(k),s=>{room[k]=s.val()||(k==='host'?'':{});got|={host:1,p:2,seat:4}[k];if(got===7)cbR(room)});
  on(ref.child('g'),s=>s.val()&&cbG(s.val()))};
 return{uid,
  async create(pw,name,cbR,cbG){ref=db.ref('rooms/'+await roomKey(pw));const old=(await ref.get()).val();
   if(old&&old.host!==uid&&old.at>Date.now()-43200000)throw Error('そのパスワードの部屋はもうあるよ。別のパスワードにしてね');
   await ref.set({host:uid,at:now,p:{[uid]:{name,on:true,j:now}}});listen(name,cbR,cbG)},
  async join(pw,name,cbR,cbG){ref=db.ref('rooms/'+await roomKey(pw));const h=(await ref.child('host').get()).val();if(!h)throw Error('その部屋は見つからない。パスワードを確かめてね');
   const m=(await ref.child('p/'+uid).get()).val();await ref.child('p/'+uid).set({name,on:true,j:m?m.j:now});listen(name,cbR,cbG)},
  async seat(s,take){if(!take)return ref.child('seat/'+s).remove();const r=await ref.child('seat/'+s).transaction(v=>v===null?uid:undefined);return r.committed},
  takeHost:()=>ref.child('host').set(uid).catch(()=>{}),
  async push(p){const r=await ref.child('g').transaction(v=>v&&v.rev!==p.rev-1?undefined:p,undefined,false).catch(()=>({}));return!!r.committed},
  getG:async()=>(await ref.child('g').get()).val(),
  async leave(){offs.forEach(f=>f());offs=[];if(me){await me.child('on').onDisconnect().cancel().catch(()=>{});await me.child('on').set(false).catch(()=>{})}ref=me=null}}};
// 同じブラウザの別タブどうしでつなぐ、動作確認用の通信（アドレスの最後に #local をつけたとき）
const LocalNet=async()=>{
 const uid=sessionStorage.u||(sessionStorage.u='u'+Math.random().toString(36).slice(2,8));let key='',tm=0,lastR='',lastG=-1;
 const get=()=>JSON.parse(localStorage.getItem(key)||'null'),mod=f=>{const r=get();f(r);localStorage.setItem(key,JSON.stringify(r))};
 const listen=(cbR,cbG)=>{lastR='';lastG=-1;tm=setInterval(()=>{const r=get();if(!r)return;const{g,...x}=r,t=JSON.stringify(x);if(t!==lastR){lastR=t;cbR({host:x.host,p:x.p,seat:x.seat||{}})}if(g&&g.rev!==lastG){lastG=g.rev;cbG(g)}},60)};
 addEventListener('pagehide',()=>key&&get()&&mod(r=>r.p[uid]&&(r.p[uid].on=false)));
 return{uid,async create(pw,name,a,b){key='room'+await roomKey(pw);if(get())throw Error('そのパスワードの部屋はもうあるよ。別のパスワードにしてね');localStorage.setItem(key,JSON.stringify({host:uid,p:{[uid]:{name,on:true,j:Date.now()}},seat:{}}));listen(a,b)},
  async join(pw,name,a,b){key='room'+await roomKey(pw);if(!get())throw Error('その部屋は見つからない。パスワードを確かめてね');mod(r=>r.p[uid]={name,on:true,j:(r.p[uid]||{j:Date.now()}).j});listen(a,b)},
  async seat(s,t){let ok=true;mod(r=>{if(t){if(r.seat[s])ok=false;else r.seat[s]=uid}else delete r.seat[s]});return ok},
  async takeHost(){mod(r=>r.host=uid)},async push(p){let ok=true;mod(r=>{if(r.g&&r.g.rev!==p.rev-1)ok=false;else r.g=p});return ok},
  getG:async()=>get().g,async leave(){clearInterval(tm);mod(r=>r.p[uid].on=false);key=''}}};
