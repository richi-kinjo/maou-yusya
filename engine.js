// ルールの処理。画面のことは何も知らない。状態 G はただのデータなので、あとで通信対戦にも使える。
const Engine=(CARD,DECKS,TOOLS,JOBS,rnd=Math.random)=>{
const d6=()=>1+Math.floor(rnd()*6), pick=a=>a[Math.floor(rnd()*a.length)];
const shuffle=a=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const build=l=>shuffle(l.flatMap(c=>Array(c[1]).fill(c[0])));
const B=3;                                   // 魔王の番号。0〜2は勇者の席A〜C
const ev=(G,k,o={})=>G.ev.push({k,...o});
const say=(G,t)=>{G.log.push(t);ev(G,'say',{t})};
const nm=(G,i)=>G.u[i].job;
const alive=G=>[0,1,2].filter(i=>G.u[i].hp>0);
const foes=(G,i)=>i===B?alive(G):[B];
const allies=(G,i)=>i===B?[B]:alive(G);
const ghosts=G=>[0,1,2].filter(i=>G.u[i].hp<=0);

const bossMax=l=>JOBS['魔王'].max+l.reduce((a,j)=>a+(JOBS[j].up||0),0);   // 魔王の体力はチームで変わる
const create=seats=>{                        // seats: {heroes:[{job,human}]×3, boss, order}。order が true なら並べた順に席A・B・C、なければ混ぜる
 const mk=(job,human)=>{const deck=build(DECKS[job].map(c=>[c[0],c[4]]));const n=job==='魔王'?7:5;return{job,human,hp:job==='魔王'?bossMax(seats.heroes.map(x=>x.job)):JOBS[job].max,max:job==='魔王'?bossMax(seats.heroes.map(x=>x.job)):JOBS[job].max,hand:deck.splice(0,n),deck,disc:[],fx:[],hit:false,ghost:false}};
 const h=(seats.order?seats.heroes:shuffle(seats.heroes.slice())).map(s=>mk(s.job,s.human));
 const G={u:[...h,mk('魔王',seats.boss)],tools:build(TOOLS.map(t=>[t[0],t[3]])),tdisc:[],cur:0,round:1,phase:'',dice:[],spent:0,plus:0,acts:0,draws:0,used:{},pend:null,win:'',log:[],ev:[]};
 begin(G,0);return G};

/* ---------- 効果の置き場所 ----------
 fx: {n:名前,k:種類,v:強さ,by:使った人,t:残り（使った人の番がくるたびに1減る）,once:1回で消える,turn:持ち主の番の終わりに消える,bad:妨害,g:守りカード} */
const put=(G,i,f)=>{const u=G.u[i];u.fx=u.fx.filter(x=>x.n!==f.n);u.fx.push(f)};
const sum=(u,k)=>u.fx.filter(f=>f.k===k).reduce((a,f)=>a+f.v,0);
const has=(u,k)=>u.fx.some(f=>f.k===k);
const avail=G=>Math.max(0,G.dice.reduce((a,b)=>a+b,0)+G.plus+G.u[G.cur].fx.filter(f=>f.k==='plus'&&!f.next).reduce((a,f)=>a+f.v,0)-sum(G.u[G.cur],'cost'))-G.spent;

const check=G=>{if(!G.win){if(G.u[B].hp<=0)G.win='h';else if(!alive(G).length)G.win='b';if(G.win){G.phase='over';say(G,G.win==='h'?'魔王を倒した！ 勇者の勝ち':'勇者が全員倒れた… 魔王の勝ち')}}return G.win};
const lose=(G,i,n)=>{const u=G.u[i];if(u.hp<=0)return;u.hp=Math.max(0,u.hp-n);u.hit=true;ev(G,'dmg',{u:i,n});if(!u.hp){u.fx=[];if(i!==B){u.ghost=true;say(G,`${u.job}が倒れて幽霊になった`);ev(G,'down',{u:i})}check(G)}};
const heal=(G,i,n,src,card)=>{const u=G.u[i];if(u.hp<=0)return;if(card&&G.u[src].job==='僧侶')n+=2;if(has(u,'half'))n=Math.floor(n/2);n=Math.min(n,u.max-u.hp);u.hp+=n;ev(G,'heal',{u:i,n})};
const draw=(G,i,n,tool)=>{const u=G.u[i],d=tool?G.tools:u.deck;let c=0;while(n-->0&&d.length){u.hand.push(d.pop());c++}return c};
const trash=(G,i,h)=>{const u=G.u[i],[c]=u.hand.splice(h,1);(CARD[c].tool?G.tdisc:u.disc).push(c);return c};
const revive=(G,i,hp)=>{const u=G.u[i];u.hp=hp;u.ghost=false;u.fx=[];u.hit=false;ev(G,'rev',{u:i});say(G,`${u.job}が体力${hp}で復活した`)};

// ダメージ1回分。かばう → 減らす → 最低1
const dmg=(G,src,i,n,o={})=>{
 if(G.win||G.u[i].hp<=0)return;
 let cov=0;
 if(src===B&&i!==B){const p=alive(G).find(a=>a!==i&&G.u[a].fx.some(f=>f.k==='cover'&&(f.who==='all'||f.who===i)));
  if(p!==undefined){cov=Math.max(...G.u[p].fx.filter(f=>f.k==='cover'&&(f.who==='all'||f.who===i)).map(f=>f.v));say(G,`${nm(G,p)}が${nm(G,i)}をかばった`);i=p}}
 const u=G.u[i];
 const sm=u.fx.find(f=>f.k==='smoke');
 if(o.atk&&sm){u.fx=u.fx.filter(f=>f!==sm);const r=d6();if(r>=sm.v){say(G,`「${sm.n}」の出目は${r}。${u.job}は攻撃をかわした`);ev(G,'miss',{u:i});return}say(G,`「${sm.n}」の出目は${r}。かわせなかった`)}
 const safe=u.fx.some(f=>f.novuln);
 n+=safe?0:sum(u,'vuln');
 if(!o.ignore){
  n-=cov+sum(u,'red')+sum(u,'ward');
  if(u.job==='騎士'&&n>1){const lim=1+sum(u,'extra');if((u.ab||0)<lim){u.ab=(u.ab||0)+1;const r=d6();say(G,`騎士の能力で${r}減らした`);n-=r}}
 }
 n=Math.max(1,n);
 const grit=u.fx.some(f=>f.grit);
 u.fx=u.fx.filter(f=>!(f.once&&(f.k==='ward'||f.k==='vuln')));
 if(grit&&n>=u.hp){n=u.hp-1;u.fx=u.fx.filter(f=>f.k!=='grit');say(G,`${u.job}は体力1で耐えた`)}
 if(n>0)lose(G,i,n);
 if(src===B&&i!==B&&u.hp>0&&has(u,'pain'))venom(G,sum(u,'pain'));
 if(src===B&&i!==B&&u.hp>0&&has(u,'thorn'))dmg(G,i,B,sum(u,'thorn'));
};
const star=(G,i,n,k)=>{const d=G.u[i].deck,l=d.splice(Math.max(0,d.length-n));if(l.length)G.pend={type:'star',who:i,left:Math.min(k,l.length),title:`手札に加えるカードを${Math.min(k,l.length)}枚選ぶ`,from:l}};
// 攻撃1回分（カードか通常攻撃）。hits: [[相手,ダメージ],…]
const attack=(G,src,hits,o={})=>{
 const u=G.u[src];let add=u.fx.filter(f=>f.k==='atk'&&!(f.card&&o.normal)).reduce((a,f)=>a+f.v,0);
 if(u.job==='呪術師')add+=bads(G);
 if(o.all)add=Math.floor(add/2);
 const ignore=o.ignore||has(u,'ignore'),crit=Math.max(1,o.crit||0,sum(u,'crit'));let m=1;
 const rage=()=>u.job==='狂戦士'?u.hp<=u.max/3?1.5:1:1;
 hits.forEach(([t,n],j)=>{if(t===undefined||G.win)return;
  if(u.job==='狩人'&&(!j||o.each)){const r=d6();m=r<=crit?2:1;say(G,m>1?`狩人の能力の出目は${r}。攻撃力2倍！`:`狩人の能力の出目は${r}`)}
  dmg(G,src,t,Math.floor((n+(j===0||o.all?add:0))*m*rage()),{atk:true,ignore})});
 u.fx=u.fx.filter(f=>!(f.once&&(f.k==='ignore'||f.k==='crit'||f.k==='atk'&&!(f.card&&o.normal))));
 if(src===B&&!G.win&&has(u,'trap')){const v=sum(u,'trap');u.fx=u.fx.filter(f=>f.k!=='trap');say(G,'魔王がワナにかかった');dmg(G,0,B,v)}
 if(src!==B&&!G.win&&u.hp>0&&has(G.u[B],'spike'))dmg(G,B,src,sum(G.u[B],'spike'));
};
// 魔王の攻撃が当たる相手。挑発中はその人だけ。one=1人を選ぶ攻撃なら、精神統一で隠れている人は外す（ほかにいなければ選べる）
const aim=(G,one=1)=>{let a=alive(G);const o=a.filter(i=>!has(G.u[i],'hide'));if(one&&o.length)a=o;const t=a.filter(i=>has(G.u[i],'taunt'));return t.length?t:a};
const weakest=(G,l)=>l.reduce((a,b)=>G.u[b].hp<G.u[a].hp?b:a);

const cold=(G,i,n,v)=>G.u[B].hp>0&&put(G,B,{n,k:'cost',v,by:i,turn:1,bad:1}),poison=(G,i,n,v)=>G.u[B].hp>0&&put(G,B,{n,k:'poison',v,by:i,bad:1});
const dodge=(G,i,t,n,v)=>put(G,t,{n,k:'smoke',v,by:i,g:1}),roll=(G,n=1)=>{if(forced){const l=forced;forced=null;return l}const l=Array.from({length:n},d6);say(G,`出目は${l.join('と')}`);return l};
const dump=(G,i)=>{let n=0;while(G.u[i].hand.length){trash(G,i,0);n++}return n};
// ギャンブラーがカードで振るサイコロ: [個数, 出目のよさ]。振ったらいったん止まって、振り直すか選ぶ
let forced=null;
const DICE={g1:[1,a=>a%2?2:6],g3:[1,a=>a+3],g4:[1,a=>a>3?10:5],g7:[2,(a,b)=>a+b+7],g8:[2,(a,b)=>a===b?30:12],g10:[1,a=>a+2],g12:[1,a=>a],g13:[1,a=>a+1],t18:[1,a=>a%2?0:6]};
// 毒: 魔王の番のはじめに、たまっている数だけダメージ。そのあと1つ減る
const ven=G=>sum(G.u[B],'venom');
const venom=(G,n)=>{if(G.win||G.u[B].hp<=0)return;const f=G.u[B].fx.find(f=>f.k==='venom');if(f)f.v+=n;else G.u[B].fx.push({n:'毒',k:'venom',v:n,bad:1});say(G,`魔王に毒がたまった（${ven(G)}つ）`)};
// 魔王にかかっているデバフの数
const bads=G=>G.u[B].fx.filter(f=>f.bad||f.k==='vuln'||f.k==='trap').length;
const PLAY={
 f1:(G,i)=>attack(G,i,[[B,3]]),f2:(G,i)=>attack(G,i,[[B,5]]),f3:(G,i)=>{attack(G,i,[[B,2]]);draw(G,i,1)},f4:(G,i)=>attack(G,i,[[B,3],[B,3]]),
 f5:(G,i)=>attack(G,i,[[B,G.used.n>1?7:3]]),f6:(G,i)=>attack(G,i,[[B,9]]),f7:(G,i)=>attack(G,i,[[B,13]]),f8:(G,i)=>attack(G,i,[[B,3],[B,3],[B,3],[B,3],[B,3]]),
 f9:(G,i)=>put(G,i,{n:'気をためる',k:'atk',v:3,once:1,by:i}),f10:(G,i)=>put(G,i,{n:'受け流し',k:'ward',v:3,once:1,by:i,g:1}),f11:(G,i)=>put(G,i,{n:'鉄の体',k:'red',v:2,by:i,t:1,g:1}),
 f12:(G,i)=>dodge(G,i,i,'心の目',3),f13:(G,i,t)=>put(G,t,{n:'仲間をはげます',k:'plus',v:2,by:i,next:1}),f14:(G,i)=>heal(G,i,4,i,1),f15:(G,i)=>draw(G,i,3),
 j1:(G,i)=>{attack(G,i,[[B,2]]);venom(G,1)},j2:(G,i)=>{attack(G,i,[[B,1]]);venom(G,2)},j3:(G,i)=>venom(G,3),
 j4:(G,i)=>attack(G,i,[[B,4+Math.min(6,ven(G))]]),j5:(G,i)=>{attack(G,i,[[B,7]]);venom(G,2)},j6:(G,i)=>{attack(G,i,[[B,11]]);if(!G.win)heal(G,i,3,i)},
 j7:(G,i)=>{const v=ven(G);attack(G,i,[[B,8+3*v]]);G.u[B].fx=G.u[B].fx.filter(f=>f.k!=='venom')},j8:(G,i)=>{venom(G,4);const f=G.u[B].fx.find(f=>f.k==='venom');if(f)f.hold=1},
 j9:(G,i)=>{if(ven(G)){say(G,`毒が回って${ven(G)}ダメージ`);lose(G,B,ven(G))}else say(G,'毒がたまっていなかった')},
 j10:(G,i)=>put(G,B,{n:'力を奪う',k:'atk',v:-2,by:i,bad:1,turn:2}),j11:(G,i)=>put(G,B,{n:'わら人形',k:'trap',v:5,by:i}),j12:(G,i)=>put(G,i,{n:'いたみ分け',k:'pain',v:2,by:i,t:1,g:1}),
 j13:(G,i,t)=>put(G,t,{n:'身代わりの札',k:'ward',v:4,once:1,by:i,g:1}),j14:(G,i,t)=>heal(G,t,4,i,1),j15:(G,i)=>draw(G,i,2),
 n1:(G,i)=>attack(G,i,[[B,3]]),n2:(G,i)=>attack(G,i,[[B,4]]),n3:(G,i)=>{attack(G,i,[[B,3]]);G.u[B].hp>0&&put(G,B,{n:'影ぬい',k:'notool',v:1,by:i,turn:2,bad:1})},n4:(G,i)=>attack(G,i,[[B,G.used.rest?11:6]]),
 n5:(G,i)=>attack(G,i,[[B,4],[B,4]]),n6:(G,i)=>attack(G,i,[[B,10]]),n7:(G,i)=>attack(G,i,[[B,14]]),n8:(G,i)=>attack(G,i,[[B,G.used.rest?20:12]]),
 n9:(G,i)=>put(G,i,{n:'精神統一',k:'hide',v:1,by:i,t:1,g:1}),n10:(G,i)=>dodge(G,i,i,'変わり身の術',3),n11:(G,i)=>put(G,i,{n:'かくれ身',k:'red',v:2,by:i,t:1,g:1}),
 n12:(G,i)=>put(G,B,{n:'まきびし',k:'trap',v:3,by:i}),n13:(G,i)=>put(G,i,{n:'巻物',k:'atk',v:3,once:1,by:i}),n14:(G,i)=>heal(G,i,4,i,1),n15:(G,i)=>draw(G,i,2),
 m1:(G,i)=>attack(G,i,[[B,4]]),m2:(G,i)=>{attack(G,i,[[B,3]]);cold(G,i,'氷のつぶて',1)},m3:(G,i)=>attack(G,i,[[B,6]],{ignore:1}),
 m4:(G,i)=>attack(G,i,[[B,8]]),m5:(G,i)=>attack(G,i,[[B,10]]),m6:(G,i)=>attack(G,i,[[B,14]]),m7:(G,i)=>attack(G,i,[[B,18]]),
 m8:(G,i)=>put(G,i,{n:'魔力をためる',k:'plus',v:4,by:i,next:1}),m9:(G,i)=>put(G,i,{n:'魔法の盾',k:'ward',v:6,once:1,by:i,g:1}),
 m10:(G,i)=>dodge(G,i,i,'幻の分身',3),m11:(G,i)=>cold(G,i,'眠りの霧',3),m12:(G,i,t)=>put(G,t,{n:'魔力わけ',k:'plus',v:3,by:i,next:1}),
 m13:(G,i,t)=>heal(G,t,5,i,1),m14:(G,i)=>draw(G,i,2,true),m15:(G,i)=>draw(G,i,2),
 z1:(G,i)=>attack(G,i,[[B,3]]),z2:(G,i)=>{attack(G,i,[[B,3]]);cold(G,i,'頭突き',1)},
 z3:(G,i)=>{attack(G,i,[[B,6]]);if(!G.win)lose(G,i,1)},z4:(G,i)=>{attack(G,i,[[B,8]]);if(!G.win)lose(G,i,3)},
 z5:(G,i)=>{attack(G,i,[[B,5]]);if(!G.win)heal(G,i,3,i)},z6:(G,i)=>attack(G,i,[[B,3],[B,3],[B,3]]),
 z7:(G,i)=>attack(G,i,[[B,ghosts(G).length?11:7]]),z8:(G,i)=>{attack(G,i,[[B,12]]);if(!G.win)lose(G,i,4)},z9:(G,i)=>attack(G,i,[[B,15]]),
 z10:(G,i)=>{put(G,i,{n:'血をたぎらせる',k:'atk',v:5,once:1,by:i});lose(G,i,3)},z11:(G,i)=>put(G,i,{n:'猛牛のかまえ',k:'red',v:2,by:i,t:1,g:1}),
 z12:(G,i)=>put(G,i,{n:'不屈',k:'grit',grit:1,v:0,by:i,g:1}),z13:(G,i)=>heal(G,i,4,i,1),z14:(G,i)=>cold(G,i,'にらみつける',2),z15:(G,i)=>draw(G,i,2),
 h1:(G,i)=>attack(G,i,[[B,3]]),h2:(G,i)=>attack(G,i,[[B,4]]),h3:(G,i)=>attack(G,i,[[B,3],[B,3]],{each:1}),
 h4:(G,i)=>{attack(G,i,[[B,2]]);poison(G,i,'毒矢',4)},h5:(G,i)=>attack(G,i,[[B,7]],{ignore:1}),h6:(G,i)=>attack(G,i,[[B,7]],{crit:2}),
 h7:(G,i)=>attack(G,i,[[B,4],[B,4],[B,4]],{each:1}),h8:(G,i)=>attack(G,i,[[B,15]]),
 h9:(G,i)=>put(G,B,{n:'ワナ',k:'trap',v:5,by:i}),h10:(G,i)=>cold(G,i,'足止め',2),h11:(G,i)=>dodge(G,i,i,'かくれる',3),
 h12:(G,i)=>put(G,i,{n:'森の身のこなし',k:'red',v:2,by:i,t:1,g:1}),h13:(G,i)=>put(G,i,{n:'集中',k:'atk',v:4,once:1,by:i}),
 h14:(G,i,t)=>heal(G,t,4,i,1),h15:(G,i)=>draw(G,i,2),
 u1:(G,i)=>attack(G,i,[[B,4]]),u2:(G,i)=>attack(G,i,[[B,6]]),u3:(G,i)=>attack(G,i,[[B,roll(G)[0]+5]]),u4:(G,i)=>attack(G,i,[[B,10]]),
 u5:(G,i)=>{if(G.u[B].hand.length)G.pend={type:'discard',who:i,tgt:B,title:'捨てさせるカードを1枚選ぶ',from:G.u[B].hand.slice()}},
 u6:(G,i)=>cold(G,i,'未来を変える',3),u7:(G,i)=>put(G,B,{n:'時を止める',k:'slow',v:1,by:i,turn:1,bad:1}),
 u8:(G,i,t)=>dodge(G,i,t,'危険を知らせる',3),u9:(G,i)=>alive(G).forEach(a=>put(G,a,{n:'守りの星',k:'ward',v:4,once:1,by:i,g:1})),
 u10:(G,i,t)=>put(G,t,{n:'幸運の星',k:'plus',v:4,by:i,next:1}),u11:(G,i,t)=>put(G,t,{n:'勝利の導き',k:'atk',v:7,once:1,by:i}),
 u12:(G,i,t)=>heal(G,t,6,i,1),u13:(G,i)=>{alive(G).forEach(a=>a!==i&&put(G,a,{n:'みんなの運勢',k:'plus',v:2,by:i,next:1}));heal(G,i,3,i)},
 u15:(G,i)=>star(G,i,4,2),
 r1:(G,i)=>attack(G,i,[[B,3]]),r2:(G,i)=>attack(G,i,[[B,4]]),r3:(G,i)=>attack(G,i,[[B,7]]),
 r4:(G,i)=>{attack(G,i,[[B,4]]);draw(G,i,1,true)},r5:(G,i)=>{attack(G,i,[[B,2]]);poison(G,i,'毒のナイフ',4)},
 r6:(G,i)=>attack(G,i,[[B,G.used.tool?8:5]]),r7:(G,i)=>attack(G,i,[[B,5],[B,5]]),r8:(G,i)=>attack(G,i,[[B,12]]),
 r9:(G,i)=>{draw(G,i,1);draw(G,i,1,true);G.acts++},
 r10:(G,i)=>put(G,i,{n:'道具の達人',k:'atk',v:Math.min(6,2*G.u[i].hand.filter(c=>CARD[c].tool).length),once:1,by:i}),
 r11:(G,i)=>dodge(G,i,i,'煙にまく',4),r12:(G,i)=>put(G,i,{n:'逃げ足',k:'red',v:3,by:i,t:1,g:1}),
 r13:(G,i)=>heal(G,i,4,i,1),r14:(G,i)=>draw(G,i,2,true),r15:(G,i)=>draw(G,i,2),
 g1:(G,i)=>attack(G,i,[[B,roll(G)[0]%2?2:6]]),g2:(G,i)=>attack(G,i,[[B,5]]),g3:(G,i)=>attack(G,i,[[B,roll(G)[0]+3]]),
 g4:(G,i)=>attack(G,i,[[B,roll(G)[0]>3?10:5]]),g5:(G,i)=>attack(G,i,[[B,G.used.rr?11:7]]),
 g6:(G,i)=>attack(G,i,[[B,5+Math.min(10,2*dump(G,i))]]),g7:(G,i)=>{const[a,b]=roll(G,2);attack(G,i,[[B,a+b+7]])},
 g8:(G,i)=>{const[a,b]=roll(G,2);attack(G,i,[[B,a===b?30:12]])},
 g9:(G,i)=>put(G,i,{n:'イカサマ',k:'xdie',v:1,by:i}),g10:(G,i)=>put(G,i,{n:'運まかせの盾',k:'ward',v:roll(G)[0]+2,once:1,by:i,g:1}),
 g11:(G,i)=>dodge(G,i,i,'ポーカーフェイス',3),g12:(G,i,t)=>put(G,t,{n:'幸運のおすそわけ',k:'plus',v:roll(G)[0],by:i,next:1}),
 g13:(G,i,t)=>heal(G,t,roll(G)[0]+1,i,1),g14:(G,i)=>draw(G,i,dump(G,i)+1),g15:(G,i)=>{draw(G,i,3);lose(G,i,2)},
 w1:(G,i)=>attack(G,i,[[B,3]]),w2:(G,i)=>attack(G,i,[[B,4]]),w3:(G,i)=>attack(G,i,[[B,5]]),
 w4:(G,i)=>{attack(G,i,[[B,3]]);put(G,i,{n:'見切り斬り',k:'ward',v:3,once:1,by:i})},
 w5:(G,i)=>{attack(G,i,[[B,8]]);if(!G.win)lose(G,i,2)},
 w6:(G,i)=>attack(G,i,[[B,G.u[i].hp<=15?9:5]]),
 w7:(G,i)=>attack(G,i,[[B,4],[B,4]]),w8:(G,i)=>attack(G,i,[[B,11]]),w9:(G,i)=>attack(G,i,[[B,15]]),
 w10:(G,i)=>put(G,i,{n:'盾をかまえる',k:'red',v:3,by:i,t:1,g:1}),
 w11:(G,i,t)=>put(G,i,{n:'仲間をかばう',k:'cover',v:2,who:t,by:i,t:1,g:1}),
 w12:(G,i)=>heal(G,i,5,i,1),
 w13:(G,i)=>put(G,i,{n:'気合いため',k:'atk',v:5,once:1,by:i}),
 w14:(G,i)=>alive(G).forEach(a=>a!==i&&put(G,a,{n:'雄たけび',k:'atk',v:3,by:i,t:1})),
 w15:(G,i)=>draw(G,i,2),
 k1:(G,i)=>{attack(G,i,[[B,2]]);put(G,i,{n:'盾打ち',k:'ward',v:2,once:1,by:i})},
 k2:(G,i)=>attack(G,i,[[B,3]]),k3:(G,i)=>attack(G,i,[[B,4]]),
 k4:(G,i)=>attack(G,i,[[B,G.u[i].washit?8:5]]),k5:(G,i)=>attack(G,i,[[B,7]]),
 k6:(G,i)=>{attack(G,i,[[B,10]]);heal(G,i,3,i)},
 k7:(G,i)=>put(G,i,{n:'かまえ直し',k:'extra',v:1,by:i,t:2,g:1}),
 k8:(G,i)=>put(G,i,{n:'大盾',k:'red',v:3,by:i,t:2,g:1}),
 k9:(G,i,t)=>put(G,i,{n:'身代わり',k:'cover',v:2,who:t,by:i,t:2,g:1}),
 k10:(G,i)=>put(G,i,{n:'挑発',k:'red',v:1,by:i,t:2,g:1})||put(G,i,{n:'挑発（ねらわれる）',k:'taunt',v:1,by:i,t:2,g:1}),
 k11:(G,i)=>alive(G).forEach(a=>put(G,a,{n:'盾の壁',k:'red',v:2,by:i,t:2,g:1})),
 k12:(G,i)=>put(G,i,{n:'全員守護',k:'cover',v:3,who:'all',by:i,t:2,g:1}),
 k13:(G,i)=>put(G,i,{n:'いばらの鎧',k:'thorn',v:3,by:i,t:1}),
 k14:(G,i,t)=>heal(G,t,4,i,1),k15:(G,i)=>draw(G,i,2),
 p1:(G,i,t)=>heal(G,t,3,i,1),p2:(G,i,t)=>heal(G,t,5,i,1),
 p3:(G,i,t)=>{heal(G,t,4,i,1);put(G,t,{n:'いやしの祝福',k:'regen',v:3,by:i})},
 p4:(G,i)=>alive(G).forEach(a=>heal(G,a,2,i,1)),p5:(G,i,t)=>heal(G,t,10,i,1),
 p6:(G,i)=>alive(G).forEach(a=>heal(G,a,6,i,1)),p7:(G,i,t)=>revive(G,t,10),
 p8:(G,i)=>attack(G,i,[[B,3]]),p9:(G,i)=>attack(G,i,[[B,4]]),
 p10:(G,i,t)=>{attack(G,i,[[B,4]]);if(!G.win)heal(G,t,2,i)},p11:(G,i)=>attack(G,i,[[B,8]]),
 p12:(G,i,t)=>put(G,t,{n:'守りのいのり',k:'ward',v:5,once:1,by:i,g:1}),
 p13:(G,i)=>alive(G).forEach(a=>put(G,a,{n:'聖なる結界',k:'red',v:2,by:i,t:1,g:1})),
 p14:(G,i,t)=>put(G,t,{n:'はげまし',k:'atk',v:4,once:1,by:i}),p15:(G,i)=>draw(G,i,2),
 b1:(G,i,t)=>attack(G,i,[[t,7]]),b2:(G,i,t)=>attack(G,i,[[t,9]]),
 b3:(G,i)=>attack(G,i,aim(G,0).map(a=>[a,4]),{all:1}),
 b4:(G,i,t)=>{attack(G,i,[[t,8]]);if(!G.win)heal(G,i,3,i)},b5:(G,i,t)=>attack(G,i,[[t,14]]),
 b6:(G,i)=>attack(G,i,[[weakest(G,aim(G)),12]]),
 b7:(G,i)=>{const u=G.u[B],ig=has(u,'ignore');for(let j=0;j<3&&!G.win;j++){if(j&&ig)put(G,B,{n:'ねらいメガネ',k:'ignore',v:1,once:1,turn:1,by:B});attack(G,i,[[pick(aim(G)),5]])}},
 b8:(G,i)=>attack(G,i,aim(G,0).map(a=>[a,6]),{all:1}),b9:(G,i,t)=>attack(G,i,[[t,19]]),
 b10:(G,i)=>attack(G,i,aim(G,0).map(a=>[a,10]),{all:1}),b11:(G,i)=>attack(G,i,aim(G,0).map(a=>[a,13]),{all:1}),
 b12:(G,i,t)=>attack(G,i,[[t,28]]),
 b13:(G,i)=>put(G,i,{n:'闇の衣',k:'red',v:2,by:i,t:1}),b14:(G,i)=>put(G,i,{n:'とげの結界',k:'spike',v:2,by:i,t:1}),
 b15:(G,i)=>heal(G,i,6,i,1),b16:(G,i)=>heal(G,i,12,i,1),
 b17:(G,i,t)=>{const h=G.u[t].hand;if(h.length)say(G,`${nm(G,t)}は「${CARD[trash(G,t,Math.floor(rnd()*h.length))].n}」を捨てた`)},
 b18:(G,i,t)=>put(G,t,{n:'呪い',k:'cost',v:3,by:i,turn:1,bad:1}),
 b19:(G,i,t)=>{G.u.forEach(u=>u.fx=u.fx.filter(f=>!(f.g&&f.by===t)));dmg(G,i,t,4)},
 b20:(G,i,t)=>put(G,t,{n:'武器封じ',k:'noatk',v:1,by:i,turn:1,bad:1}),
 b21:(G,i)=>alive(G).forEach(a=>put(G,a,{n:'いやし封じ',k:'half',v:1,by:i,t:1,bad:1})),
 b22:(G,i)=>alive(G).forEach(a=>put(G,a,{n:'まどわしの霧',k:'cost',v:2,by:i,turn:1,bad:1})),
 b23:(G,i)=>put(G,i,{n:'魔王の怒り',k:'atk',v:4,once:1,turn:1,card:1,by:i}),b24:(G,i)=>draw(G,i,2),
 // 道具。p=得意な職業が使った
 t1:(G,i,t,p)=>put(G,i,{n:'といし',k:'atk',v:p?3:2,once:1,turn:1,by:i}),
 t2:(G,i,t,p)=>put(G,i,{n:'身がわり人形',k:'ward',v:2,once:1,by:i,novuln:p}),
 t3:(G,i,t,p)=>G.plus+=p?4:2,
 t4:(G,i,t)=>{const u=G.u[i],c=u.disc.splice(t,1)[0];u.hand.push(c);say(G,`「${CARD[c].n}」を手札に戻した`)},
 t5:(G,i,t,p)=>{put(G,i,{n:'怒りの酒',k:'atk',v:p?6:4,once:1,turn:1,by:i});lose(G,i,3)},
 t6:(G,i,t,p)=>put(G,i,{n:'背水のお守り',k:'ward',v:G.u[i].hp<=G.u[i].max/2?4:2,once:1,by:i,grit:p}),
 t7:(G,i,t,p)=>{put(G,i,{n:'ねらいメガネ',k:'ignore',v:1,once:1,turn:1,by:i});if(p)put(G,i,{n:'ねらいメガネ（2倍の力）',k:'crit',v:3,once:1,turn:1,by:i})},
 t8:(G,i,t,p)=>{dmg(G,i,t,p?3:1);if(G.u[t].hp>0)put(G,t,{n:'しびれ矢',k:'cost',v:p?2:1,by:i,turn:1,bad:1})},
 t9:(G,i,t,p)=>put(G,i,{n:'小さな盾',k:'red',v:p?2:1,by:i,t:p?2:1}),
 t10:(G,i,t,p)=>(p?allies(G,i):[t]).forEach(a=>put(G,a,{n:'守りの旗',k:'ward',v:3,once:1,by:i})),
 t11:(G,i,t,p)=>heal(G,t,p?5:3,i),
 t12:(G,i,t,p)=>{if(p)allies(G,i).forEach(a=>G.u[a].fx=G.u[a].fx.filter(f=>!f.bad));else{const u=G.u[t],f=u.fx.find(f=>f.bad);u.fx=u.fx.filter(x=>x!==f)}heal(G,t,2,i)},
 t13:(G,i,t,p)=>{if(p)return PLAY.u5(G,i);const h=shuffle(G.u[t].hand.slice()).slice(0,2);if(G.u[i].human)G.pend={type:'show',who:i,title:`${nm(G,t)}の手札`,from:h}},
 t14:(G,i,t,p)=>star(G,i,3,p?2:1),
 t15:(G,i,t,p)=>{const h=G.u[t].hand,l=h.map((c,j)=>CARD[c].tool?j:-1).filter(j=>j>=0);if(p)draw(G,i,1,true);if(!l.length){const g=draw(G,i,1,true);return say(G,g?'相手は道具を持っていなかったから、山札から1枚引いた':'相手も道具の山札も、道具が0枚だった')};if(p){G.pend={type:'steal',who:i,tgt:t,title:'もらう道具カードを選ぶ',from:l.map(j=>h[j])};return}const c=h.splice(pick(l),1)[0];G.u[i].hand.push(c);say(G,`道具カード「${CARD[c].n}」をもらった`)},
 t16:(G,i,t,p)=>put(G,i,{n:'けむり玉',k:'smoke',v:p?4:5,by:i}),
 t17:(G,i,t,p)=>{G.dice[t]=p?6:d6();ev(G,'dice',{one:t})},
 t18:(G,i,t,p)=>{const r=roll(G)[0];if(r%2===0)dmg(G,i,t,p?6:4);else if(!p)lose(G,i,2)},
 t19:(G,i,t,p)=>{(p?foes(G,i):[t]).forEach(a=>dmg(G,i,a,p?2:1));if(!G.win)heal(G,i,p?2:1,i)},
 t20:(G,i,t,p)=>put(G,t,{n:'黒い鎖',k:'cost',v:p?3:2,by:i,turn:1,bad:1}),
 t21:(G,i)=>{heal(G,i,2,i);draw(G,i,1)},t22:(G,i,t)=>dmg(G,i,t,2),t23:(G,i)=>draw(G,i,2,true),
 t24:(G,i,t)=>{dmg(G,i,t,5);if(!G.win)lose(G,i,2)},
 t25:(G,i,t)=>i===B?heal(G,i,5,i):revive(G,t,5)};

// 選べる相手。null=選ばなくていい
const targets=(G,i,key)=>{const c=CARD[key];let tg=c.tg;
 if(key==='t25'&&i===B)return null;
 if(c.tool&&c.job===G.u[i].job&&(key==='t10'||key==='t19'))return null;
 if(!tg)return null;
 if(tg==='foe')return i===B?(c.t==='攻撃'?aim(G):alive(G)):[B];
 if(tg==='ally')return allies(G,i);
 if(tg==='other')return allies(G,i).filter(a=>a!==i);
 if(tg==='ghost')return ghosts(G);
 if(tg==='die')return G.dice.map((_,j)=>j);
 if(tg==='tool')return G.u[i].hand.map((c,j)=>CARD[c].tool?j:-1).filter(j=>j>=0);
 if(tg==='disc')return G.u[i].disc.map((_,j)=>j)};
// 使えない理由。使えるなら ''
const why=(G,key)=>{const i=G.cur,u=G.u[i],c=CARD[key];
 if(G.phase!=='main'||G.pend)return'今は使えない';
 const t=targets(G,i,key);
 if(t&&!t.length)return c.tg==='ghost'?'幽霊の仲間がいない':c.tg==='tool'?'道具カードを持っていない':c.tg==='disc'?'捨て札がない':'選べる相手がいない';
 if(c.tool)return has(u,'notool')?'影ぬいで、道具カードを使えない':'';
 if(!G.acts)return'この番の行動は終わった';
 if(G.used.small&&c.c>3)return'2枚目に使えるのは、コスト3以下のカードだけ';
 if(c.t==='攻撃'&&has(u,'noatk'))return'武器封じで攻撃カードを使えない';
 if(c.c>avail(G))return`コストが足りない（あと${c.c-avail(G)}）`;
 return''};

const begin=(G,i)=>{
 G.cur=i;G.spent=G.plus=0;G.dice=[];G.acts=i===B?2:1;G.used={};const u=G.u[i];if(u.rest&&u.hp>0){G.acts=2;G.used.rest=1;say(G,`${u.job}は前の番に力をためていたから、2回行動できる。サイコロも3個`)}u.rest=0;
 if(i===0&&G.log.length)G.round++;
 if(i===0)G.ghostUsed={};
 // この人が使った効果の残りを減らす
 G.u.forEach(x=>x.fx=x.fx.filter(f=>!(f.by===i&&f.t&&--f.t<=0)));
 G.u.forEach(x=>x.ab=0);
 if(u.hp<=0){G.phase='ghost';return end(G)}
 u.washit=u.hit;u.hit=false;
 ev(G,'turn',{u:i});
 const rg=u.fx.filter(f=>f.k==='regen');if(rg.length){u.fx=u.fx.filter(f=>f.k!=='regen');rg.forEach(f=>heal(G,i,f.v,i))}
 if(!u.deck.length){say(G,`${u.job}の山札が0枚。2ダメージ`);lose(G,i,2);if(G.win)return;if(u.hp<=0)return end(G)}
 const ps=u.fx.filter(f=>f.k==='poison');if(ps.length){u.fx=u.fx.filter(f=>f.k!=='poison'||(f.left||0)>1&&--f.left);for(const f of ps){say(G,`${f.n}の毒で${f.v}ダメージ`);lose(G,i,f.v);if(G.win)return}}
 const vf=u.fx.find(f=>f.k==='venom');if(vf){say(G,`毒で${vf.v}ダメージ`);lose(G,i,vf.v);if(G.win)return;if(vf.hold)delete vf.hold;else if(--vf.v<=0)u.fx=u.fx.filter(f=>f!==vf)}
 if(i===B)G.acts-=sum(u,'slow')?1:0;
 u.fx.forEach(f=>{if(f.next){delete f.next;f.turn=1}});
 const xd=sum(u,'xdie');u.fx=u.fx.filter(f=>f.k!=='xdie');
 G.dice=Array.from({length:(i===B||G.used.rest?3:2)+xd},d6);ev(G,'dice');
 G.draws=i===B?2:1;G.phase=u.deck.length||G.tools.length?'draw':'main'};
const end=G=>{const u=G.u[G.cur];u.fx=u.fx.filter(f=>!(f.turn&&--f.turn<=0));if(G.win)return;begin(G,(G.cur+1)%4)};

// 魔法使いの能力: まねできる仲間のカード
const copies=(G,i)=>G.u[i].hand.some(c=>CARD[c].tool)?alive(G).filter(a=>a!==i).flatMap(a=>G.u[a].hand.map(c=>({u:a,c}))).filter(o=>{const c=CARD[o.c];if(c.tool||o.c==='p7'||c.c>avail(G)||c.tg==='disc'||c.tg==='tool'||c.t==='攻撃'&&has(G.u[i],'noatk'))return false;const l=targets(G,i,o.c);return!l||l.length}).filter((o,j,l)=>l.findIndex(x=>x.c===o.c)===j):[];
const copy=(G,c,tg)=>{const i=G.cur,t=G.u[i].hand.filter(c=>CARD[c].tool);if(t.length>1){G.pend={type:'copytool',who:i,title:'捨てる道具カードを選ぶ',from:t,c,tg};return''}return doCopy(G,c,tg,G.u[i].hand.indexOf(t[0]))};
const doCopy=(G,c,tg,j)=>{const i=G.cur;trash(G,i,j);G.acts--;G.spent+=CARD[c].c;ev(G,'card',{u:i,c});say(G,`魔法使いが仲間の「${CARD[c].n}」をまねした`);PLAY[c](G,i,tg);check(G);if(!G.win&&G.u[i].hp<=0)end(G);return''};
// 操作。うまくいったら ''、だめなら理由を返す
const act=(G,a)=>{
 const i=G.cur,u=G.u[i];if(G.win)return'もう決着がついた';
 if(G.pend){if(a.t!=='pick')return'先に選んでね';const p=G.pend;G.pend=null;
  if(p.type==='star'){const c=p.from.splice(a.i,1)[0];if(c===undefined){G.pend=p;return'選べない'}u.hand.push(c);if(--p.left>0){p.title=`あと${p.left}枚選ぶ`;G.pend=p}else u.deck.unshift(...p.from)}
  else if(p.type==='discard'||p.type==='steal'){const c=p.from[a.i],h=G.u[p.tgt].hand,j=h.indexOf(c);if(j<0){G.pend=p;return'選べない'}if(p.type==='discard'){trash(G,p.tgt,j);say(G,`${nm(G,p.tgt)}の「${CARD[c].n}」を捨てさせた`)}else{h.splice(j,1);u.hand.push(c);say(G,`道具カード「${CARD[c].n}」をもらった`)}}
  else if(p.type==='copy'){const o=p.opts[a.i];if(!o){say(G,'まねするのをやめた');return''}const l=targets(G,i,o.c);if(l&&l.length>1){G.pend={type:'copytg',who:i,title:`「${CARD[o.c].n}」を誰に使う？`,opts:l,c:o.c,from:[]};return''}return copy(G,o.c,l?l[0]:undefined)}
  else if(p.type==='roll'){
   if(a.i===-1){forced=p.dice;PLAY[p.key](G,i,p.tgt,true);forced=null;check(G);if(!G.win&&u.hp<=0)end(G);return''}
   const v=p.dice[a.i];if(!v){G.pend=p;return'選べない'}
   G.used.rr=1;say(G,`ギャンブラーが${v}の目を振り直した`);lose(G,i,v);if(G.win)return'';if(u.hp<=0){end(G);return''}
   p.dice[a.i]=d6();say(G,`出目は${p.dice.join('と')}`);G.pend=p;return''}
  else if(p.type==='copytg'){if(!p.opts.includes(a.i)){G.pend=p;return'選べない'}return copy(G,p.c,a.i)}
  else if(p.type==='copytool'){const j=u.hand.indexOf(p.from[a.i]);if(j<0){G.pend=p;return'選べない'}return doCopy(G,p.c,p.tg,j)}
  return''}
 if(a.t==='sink'){const l=a.from==='tool'?G.tools:u.deck,k=a.from==='tool'?'sTool':'sOwn';if(u.job!=='占い師'||G.phase!=='draw')return'今は使えない';if(G.used[k])return'新しい一番上のカードは見られない';if(l.length<2)return'送っても同じカードになる';
  G.used[k]=1;l.unshift(l.pop());say(G,`占い師が${a.from==='tool'?'道具':'自分'}の山札の一番上を、一番下に送った`);return''}
 if(a.t==='draw'){if(G.phase!=='draw')return'今は引けない';
  // 勇者が道具を引くときは2枚、魔王は1枚
  const tl=a.from==='tool',got=draw(G,i,tl&&i!==B?2:1,tl),sum2=G.dice.reduce((a,b)=>a+b,0);if(!got){if(u.deck.length||G.tools.length)return'その山札は空'}else say(G,`${u.job}は${tl?'道具カード':'カード'}を${got}枚引いた`);
  if(u.job==='盗賊'&&got&&!tl)say(G,sum2%2?`盗賊の能力：合計${sum2}で奇数。道具は引けない`:`盗賊の能力：合計${sum2}で偶数。${draw(G,i,1,true)?'道具カードも1枚引いた':'でも道具の山札が0枚だった'}`);
  if(--G.draws<=0||!(u.deck.length||G.tools.length))G.phase='main';return''}
 if(G.phase!=='main')return'先にカードを引いてね';
 if(a.t==='play'){const key=u.hand[a.h];if(!key)return'カードがない';const w=why(G,key);if(w)return w;
  const c=CARD[key],l=targets(G,i,key);let t=a.tg;if(l){if(l.length===1&&t===undefined)t=l[0];if(!l.includes(t))return'相手を選んでね'}
  const who=l&&!['die','disc','tool'].includes(c.tg)?t:undefined;
  if(c.tg==='tool'){const tc=u.hand[t];trash(G,i,a.h);trash(G,i,u.hand.indexOf(tc))}else trash(G,i,a.h);if(c.tool)G.used.tool=1;if(!c.tool){G.acts--;G.spent+=c.c;G.used.n=(G.used.n||0)+1;if(u.job==='武闘家'&&c.c<=3&&!G.used.small){G.used.small=1;G.acts++}}
  ev(G,'card',{u:i,c:key,tg:who});say(G,`${u.job}が「${c.n}」を使った${who!==undefined&&who!==i&&c.tg!=='foe'||i===B&&who!==undefined&&who!==i?`（${nm(G,who)}へ）`:''}`);
  if(key==='t4'||key==='u14'){u.hand.push(u.disc.splice(t,1)[0]);if(key==='u14')G.acts++;if(key==='t4'&&u.job==='魔法使い')G.used.even=1;say(G,`「${CARD[u.hand[u.hand.length-1]].n}」を手札に戻した`)}
  else if(u.job==='ギャンブラー'&&DICE[key]){G.pend={type:'roll',who:i,key,tgt:t,title:`「${c.n}」の出目`,dice:roll(G,DICE[key][0]),from:[]};return''}
  else PLAY[key](G,i,t,c.tool&&c.job===u.job);
  check(G);if(!G.win&&u.hp<=0)end(G);return''}
 if(a.t==='hit'){if(!G.acts)return'この番の行動は終わった';if(G.used.small)return'2枚目に使えるのは、コスト3以下のカードだけ';if(!u.hand[a.h])return'カードがない';const l=i===B?aim(G):[B];let t=a.tg===undefined&&l.length===1?l[0]:a.tg;if(!l.includes(t))return'相手を選んでね';
  const c=trash(G,i,a.h);G.acts--;G.used.n=(G.used.n||0)+1;ev(G,'hit',{u:i,tg:t});say(G,`${u.job}が「${CARD[c].n}」を捨てて通常攻撃`);attack(G,i,[[t,i===B?3:2]],{normal:1});check(G);if(!G.win&&u.hp<=0)end(G);return''}
 if(a.t==='mage'){if(u.job!=='魔法使い')return'使えない';if(G.used.ab)return'この番はもう使った';if(!G.acts)return'この番の行動は終わった';const o=copies(G,i);if(!o.length)return'道具カードか、まねできる仲間のカードがない';G.used.ab=1;
  const r=G.used.even?2:d6();say(G,G.used.even?'ふしぎな鏡の力で、能力は必ず成功':`魔法使いの能力の出目は${r}`);if(r%2)return'';G.pend={type:'copy',who:i,title:'どのカードの効果を使う？',opts:o,from:o.map(x=>x.c)};return''}
 if(a.t==='reroll'){if(u.job!=='ギャンブラー')return'使えない';if(G.spent)return'カードを使う前だけ振り直せる';const v=G.dice[a.die];if(!v)return'サイコロがない';G.used.rr=1;say(G,`ギャンブラーが${v}の目を振り直した`);lose(G,i,v);if(G.win)return'';if(u.hp<=0){end(G);return''}G.dice[a.die]=d6();ev(G,'dice',{one:a.die});return''}
 if(a.t==='ability'){if(u.job!=='戦士')return'自分で使う能力はない';if(G.used.ab)return'この番はもう使った';G.used.ab=1;
  put(G,i,{n:'戦士の力',k:'atk',v:2,turn:1,by:i});put(G,i,{n:'力の反動',k:'vuln',v:2,once:1,by:i});say(G,'戦士が能力で攻撃力+2');ev(G,'power',{u:i});return''}
 if(a.t==='ghost'){if(i===B)return'仲間の番だけ使える';if(!G.u[a.g].ghost||G.ghostUsed[a.g])return'この周はもう使った';if(G.spent)return'カードを使う前だけ振り直せる';G.ghostUsed[a.g]=1;G.dice[a.die]=d6();ev(G,'dice',{one:a.die});say(G,`幽霊の${nm(G,a.g)}がサイコロを振り直した`);return''}
 if(a.t==='end'){if(u.job==='忍者'&&G.acts===1&&!G.used.rest&&!G.used.n){u.rest=1;say(G,'忍者は行動しないで、力をためた')}end(G);return''}
 return'わからない操作'};

/* ---------- CPU ---------- 1回呼ぶと1つだけ行動する */
const need=(G,i)=>G.u[i]?G.u[i].max-G.u[i].hp:0;
const red=(G,i)=>sum(G.u[i],'red')+sum(G.u[i],'ward')+(G.u[i].job==='騎士'?3:0);
const EST={f1:3,f2:5,f3:3,f4:6,f5:3,f6:9,f7:13,f8:15,n1:3,n2:4,n3:3,n4:6,n5:8,n6:10,n7:14,n8:12,m1:4,m2:3.9,m3:6,m4:8,m5:10,m6:14,m7:18,z1:3,z2:3.9,z3:5.6,z4:7,z5:5,z6:9,z7:7,z8:10.5,z9:15,h1:3.5,h2:4.7,h3:7,h4:6.2,h5:8.1,h6:9.3,h7:14,h8:17.5,u1:4,u2:6,u3:8.5,u4:10,r1:3,r2:4,r3:6.5,r4:5.5,r5:6,r6:5,r7:10,r8:12,g1:4,g2:5,g3:6.5,g4:7.5,g5:7,g6:9,g7:14,g8:15};
const SUP={f9:3.2,f10:2.6,f11:3.2,f12:4.5,f13:3.2,j10:5,j11:4.6,j12:4,j13:3.4,n9:4.2,n10:4.5,n11:3.2,n12:3,n13:3.4,m8:4.5,m9:3.8,m10:4.5,m11:5.5,m12:4.5,m14:3,z10:4,z11:3.2,z12:3,z14:3.6,h9:4.6,h10:3.6,h11:4.5,h12:3.2,h13:4,u5:5,u6:5,u7:10,u8:5,u9:7,u10:5.5,u11:6.3,u13:6.5,r11:3.8,r12:4,g9:4,g10:4,g11:4.5,g12:5};
const HEAL={f14:4,j14:4,n14:4,m13:5,z13:4,h14:4,u12:6,r13:4,g13:4.5};
const value=(G,i,key,t)=>{const u=G.u[i],c=CARD[key],al=allies(G,i),thr=x=>Math.min(1,.45+.55*(1-G.u[x].hp/G.u[x].max));
 if(i!==B){const add=sum(u,'atk'),bd=has(u,'ignore')?0:sum(G.u[B],'red');const hit=n=>Math.max(1,n+add-bd);
  const A={w1:3,w2:4,w3:5,w4:5,w5:7.2,w6:u.hp<=15?9:5,w7:8-bd,w8:11,w9:15,k1:3,k2:3,k3:4,k4:u.washit?8:5,k5:7,k6:10+Math.min(3,need(G,i)),p8:3,p9:4,p10:4+Math.min(2,need(G,t)),p11:8};
  if(EST[key]){let v=EST[key];if(key==='f5'&&G.used.n)v=7;if(key==='n4'&&G.used.rest)v=11;if(key==='n8'&&G.used.rest)v=20;if(u.job==='呪術師')v+=bads(G);if(key==='z7'&&ghosts(G).length)v=11;if(key==='r6'&&G.used.tool)v=8;if(key==='g5'&&G.used.rr)v=11;if(key==='g6')v=5+Math.min(10,2*(u.hand.length-1))-1.2*Math.max(0,u.hand.length-3);
   if(['z3','z4','z8'].includes(key)&&u.hp<=5)return 0;const f=(v+add)*(u.job==='狂戦士'&&u.hp<=10?1.5:1);return f>=G.u[B].hp?99:Math.max(1,f-(key==='m3'||key==='h5'?0:bd))}
  if(HEAL[key]){const x=t===undefined?i:t;return Math.min(HEAL[key],need(G,x))*(.6+thr(x)*.6)}
  if(SUP[key]!==undefined){if(G.u.some(x=>x.fx.some(f=>f.n===c.n)))return 0;if(key==='z10')return u.hp>8&&!add?4:0;if((key==='h13'||key==='n13')&&add)return 0;if(c.tg==='other'&&G.u[t].job==='僧侶'&&key==='u11')return 2;return SUP[key]}
  if(u.job==='呪術師'||/^j[1-9]$/.test(key)){const p=ven(G),T=Math.min(5,G.u[B].hp/13),pv=n=>n*Math.min(T,p+(n+1)/2),D={j1:[2,1],j2:[1,2],j3:[0,3],j4:[4+Math.min(6,p),0],j5:[7,2],j6:[12,0],j7:[8+3*p,0],j8:[0,4.5]}[key];if(key==='j9')return p>=G.u[B].hp?99:p;if(D){const b=u.job==='呪術師'?bads(G):0,d=D[0]?Math.max(1,D[0]+add+b-bd):0;return d>=G.u[B].hp?99:d+pv(D[1])-(key==='j7'?p*Math.min(T,p/2)*.8:0)}}
  if(key==='r9'){const l=avail(G)-3;return 2+Math.max(2,...u.hand.map(k=>{const c=CARD[k];if(c.tool||c.c>l||k==='r9'||c.t==='攻撃'&&has(u,'noatk'))return 0;const g=targets(G,i,k);return g&&!g.length?0:Math.max(...(g||[undefined]).map(x=>value(G,i,k,x)))}))}
  if(key==='u14'){const l=avail(G)-3,r=u.disc[t];const f=k=>{const c=CARD[k];if(c.tool||c.c>l||k==='u14'||c.tg==='disc'||c.t==='攻撃'&&has(u,'noatk'))return 0;const g=targets(G,i,k);return g&&!g.length?0:Math.max(...(g||[undefined]).map(x=>value(G,i,k,x)))};return r?Math.max(2,f(r),...u.hand.map(f))+1.5:0}if(key==='g14')return u.hand.length<2?3:1;if(['f15','j15','n15','u15','g15'].includes(key))return u.hand.length<4&&u.deck.length?4.5:1;
  if(A[key])return A[key]+add>=G.u[B].hp?99:hit(A[key]);
  const H={w12:5,k14:4,p1:5,p2:7,p3:9,p5:12};if(H[key]){const x=t===undefined?i:t;return Math.min(H[key],need(G,x))*(.6+thr(x)*.6)}
  if(key==='p4'||key==='p6')return al.reduce((a,x)=>a+Math.min(key==='p4'?4:8,need(G,x))*(.6+thr(x)*.6),0);
  if(key==='p7')return 18;
  const on=n=>G.u.some(x=>x.fx.some(f=>f.n===n));
  if(on(c.n))return 0;
  const S={w10:3.5,w11:t!==undefined&&G.u[t].hp<14&&u.hp>14?5:1,w13:add?0:4.2,w14:al.length>2?5:2.5,k7:3.5,k8:4.5,k9:t!==undefined&&G.u[t].hp<18?6:3.5,k10:u.hp>18?6.5:1,k11:3.2*al.length,k12:u.hp>20&&al.length>1?8:1,k13:5,p12:4.5*(.6+thr(t??i)*.5),p13:2.3*al.length,p14:t!==undefined&&G.u[t].job!=='僧侶'?3.9:2};
  if(S[key]!==undefined)return S[key];
  return u.hand.length<4&&u.deck.length?4:1}
 const add=sum(u,'atk'),ig=has(u,'ignore'),ta=aim(G),on=(x,n)=>{const r=ig?0:red(G,x),v=Math.max(1,n-r);return v>=G.u[x].hp?G.u[x].hp+7:v};
 const one={b1:7,b2:9,b4:8,b5:14,b9:19,b12:28};
 if(one[key])return on(t,one[key]+add)+(key==='b4'?Math.min(3,need(G,B)):0);
 const all={b3:4,b8:6,b10:10,b11:13};if(all[key])return aim(G,0).reduce((a,x)=>a+on(x,all[key]+Math.floor(add/2)),0);
 if(key==='b6')return on(weakest(G,ta),12+add);
 if(key==='b7')return 3*Math.max(1,5-(ig?0:ta.reduce((a,x)=>a+red(G,x),0)/ta.length))+add;
 if(key==='b15'||key==='b16')return Math.min(key==='b15'?6:12,need(G,B))*.9;
 if(key==='b19')return 3+4*G.u.reduce((a,x)=>a+x.fx.filter(f=>f.g&&f.by===t).length,0);
 if(key==='b23')return G.acts>1&&!add&&avail(G)>=9&&u.hand.some(k=>one[k])?6:0;
 const S={b13:has(u,'red')?0:5,b14:has(u,'spike')?0:4,b17:G.u[t]&&G.u[t].hand.length?4.6:0,b18:3.5,b20:G.u[t]&&G.u[t].job==='戦士'?5.5:3,b21:al&&alive(G).some(x=>G.u[x].job==='僧侶')?4:1,b22:1.9*alive(G).length,b24:u.hand.length<6&&u.deck.length?4:1};
 return S[key]??1};
const toolWish=(G,i,key)=>{const u=G.u[i],al=allies(G,i),hurt=al.reduce((a,b)=>need(G,b)/G.u[b].max>need(G,a)/G.u[a].max?b:a),weak=i===B?(alive(G).length?weakest(G,alive(G)):undefined):B;
 const canHit=G.acts>0&&!has(u,'noatk')&&u.hand.some(k=>CARD[k].t==='攻撃'&&CARD[k].c<=avail(G));
 switch(key){
 case't1':case't7':return canHit?{}:null;case't5':return canHit&&u.hp>12?{}:null;
 case't2':case't6':case't9':case't16':return u.fx.some(f=>f.n===CARD[key].n)?null:{};
 case't3':return G.acts&&u.hand.some(k=>!CARD[k].tool&&CARD[k].c>avail(G)&&CARD[k].c<=avail(G)+2)?{}:null;
 case't4':{const l=u.disc.map((k,j)=>[CARD[k].c,j]).filter(x=>x[0]<=8).sort((a,b)=>b[0]-a[0]);return l.length?{tg:l[0][1]}:null}
 case't10':return{tg:hurt};case't11':return need(G,hurt)>=3?{tg:hurt}:null;
 case't12':{const b=al.find(x=>G.u[x].fx.some(f=>f.bad));return b!==undefined?{tg:b}:need(G,hurt)>=8?{tg:hurt}:null}
 case't13':return null;case't14':return u.deck.length?{}:null;
 case't15':return G.u[weak]&&(G.tools.length||G.u[weak].hand.some(k=>CARD[k].tool))?{tg:weak}:null;
 case't17':{const m=Math.min(...G.dice);return G.acts&&!G.spent&&m<=2?{tg:G.dice.indexOf(m)}:null}
 case't18':case't24':return u.hp>6?{tg:weak}:null;
 case't21':return{};case't23':return G.tools.length?{}:null;
 case't25':return i===B?(need(G,B)>=5?{}:null):ghosts(G).length?{tg:ghosts(G)[0]}:null;
 default:return{tg:weak}}};
const cpu=G=>{const i=G.cur,u=G.u[i];
 if(G.pend){const p=G.pend,best=(l,f)=>l.reduce((a,x,j)=>f(x)>f(l[a])?j:a,0);
  if(p.type==='copy')return{t:'pick',i:best(p.opts,o=>Math.max(...(targets(G,i,o.c)||[undefined]).map(t=>value(G,i,o.c,t))))};
  if(p.type==='roll'){const f=DICE[p.key][1],g=l=>p.key==='g13'?Math.min(f(...l),need(G,p.tgt)):f(...l),now=g(p.dice);let bj=-1,bg=.01;if(CARD[p.key].t==='攻撃'&&now>=G.u[B].hp)return{t:'pick',i:-1};
   p.dice.forEach((v,j)=>{if(u.hp<=v+4)return;let e=0;for(let x=1;x<7;x++){const l=p.dice.slice();l[j]=x;e+=g(l)/6}if(e-now-v>bg){bg=e-now-v;bj=j}});return{t:'pick',i:bj}}
  if(p.type==='copytg')return{t:'pick',i:p.opts[best(p.opts,t=>value(G,i,p.c,t))]};
  return{t:'pick',i:best(p.from,k=>p.type==='discard'?CARD[k].tool?4:CARD[k].c>13?3:CARD[k].c:CARD[k].tool?1:CARD[k].c>8?2:CARD[k].c)}}
 if(G.phase==='main'&&u.job==='ギャンブラー'&&!G.spent&&G.acts&&u.hp>10){const m=Math.min(...G.dice);if(m<=2)return{t:'reroll',die:G.dice.indexOf(m)}}
 if(G.phase==='draw'&&u.job==='占い師'){const o=u.deck[u.deck.length-1],t=G.tools[G.tools.length-1],mx=k=>Math.max(0,...(targets(G,i,k)||[undefined]).map(x=>value(G,i,k,x))),sO=G.used.sOwn,sT=G.used.sTool;
  const bh=Math.max(0,...u.hand.filter(k=>!CARD[k].tool&&CARD[k].c<=avail(G)).map(mx)),so=!o?-1:sO?2.8:Math.max(0,(CARD[o].c<=avail(G)?mx(o):0)-bh)+.35*mx(o),st=!t?-1:sT?3.6:(toolWish(G,i,t)?3.2:1.5)+2.2;
  if(!sO&&u.deck.length>1&&(Math.max(so,st)<2.8||so<st&&mx(o)<5))return{t:'sink',from:'own'};if(!sT&&st<4&&G.tools.length>1)return{t:'sink',from:'tool'};return{t:'draw',from:so>=st?'own':'tool'}}
 if(G.phase==='draw'&&i!==B){const jc=u.hand.filter(k=>!CARD[k].tool),ev2=u.job==='盗賊'&&G.dice.reduce((a,b)=>a+b,0)%2===0;
  return{t:'draw',from:!u.deck.length||G.tools.length>1&&jc.some(k=>CARD[k].c<=avail(G))&&jc.length>=(ev2?5:3)?'tool':'own'}}
 if(G.phase==='draw')return{t:'draw',from:!u.deck.length||G.tools.length&&!has(u,'notool')&&u.hand.length>=(i===B?6:4)&&rnd()<.7?'tool':'own'};
 if(i!==B&&!G.spent&&G.acts){const g=ghosts(G).find(x=>!G.ghostUsed[x]),m=Math.min(...G.dice);if(g!==undefined&&m<=3)return{t:'ghost',g,die:G.dice.indexOf(m)}}
 for(let h=0;h<u.hand.length;h++){const k=u.hand[h];if(!CARD[k].tool||why(G,k))continue;const w=toolWish(G,i,k);if(w&&w.tg===undefined){const l=targets(G,i,k);if(l)w.tg=l[0]}if(w)return{t:'play',h,...w}}
 if(G.acts){let best=null,bv=(i===B?3:2)+sum(u,'atk')+.3;
  u.hand.forEach((k,h)=>{if(CARD[k].tool||why(G,k))return;(targets(G,i,k)||[undefined]).forEach(t=>{let v=value(G,i,k,t);if(i===B&&G.acts>1)v-=CARD[k].c*.35;if(v>bv){bv=v;best={t:'play',h,tg:t}}})});
  if(u.job==='魔法使い'&&!G.used.ab){const o=copies(G,i),v=Math.max(0,...o.map(o=>Math.max(...(targets(G,i,o.c)||[undefined]).map(t=>value(G,i,o.c,t)))));if(v>bv+.5)return{t:'mage'}}
  if(u.job==='戦士'&&!G.used.ab&&(best?CARD[u.hand[best.h]].t==='攻撃':true)&&u.hp>8)return{t:'ability'};
  if(u.job==='忍者'&&!G.used.rest&&!G.used.n&&bv<99&&(best?bv<6.2:true)&&u.hand.length>2&&u.hp>6)return{t:'end'};
  if(G.used.small&&!best)return{t:'end'};
  if(u.job==='武闘家'&&!G.used.n&&best&&CARD[u.hand[best.h]].c>3){   // 軽い2枚と重い1枚を比べる
   const l=u.hand.map((k,h)=>({h,k,c:CARD[k].c})).filter(x=>!CARD[x.k].tool&&x.c<=3&&!why(G,x.k)).map(x=>{const t=(targets(G,i,x.k)||[undefined]).map(t=>({t,v:value(G,i,x.k,t)})).reduce((a,b)=>b.v>a.v?b:a);return{...x,...t}}).sort((a,b)=>b.v-a.v);
   for(let a=0;a<l.length;a++)for(let b=a+1;b<l.length;b++)if(l[a].c+l[b].c<=avail(G)&&l[a].v+l[b].v>bv+.5){const[x]=l[a].k==='f5'||CARD[l[b].k].t==='強化'?[l[b]]:[l[a]];return{t:'play',h:x.h,tg:x.t}}}
  if(best)return best;
  if(u.hand.length){const s=k=>CARD[k].tool?3:CARD[k].c>8?0:CARD[k].c>7?2:5-CARD[k].c/2;let h=0;u.hand.forEach((k,j)=>{if(s(k)<s(u.hand[h]))h=j});return{t:'hit',h,tg:i===B?weakest(G,aim(G)):B}}}
 return{t:'end'}};
return{copies:G=>copies(G,G.cur),bossMax,create,act,cpu,targets,why,avail,ghosts,alive,aim,has,B}};
if(typeof module!=='undefined')module.exports=Engine;
