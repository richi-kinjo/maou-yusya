// 3Dの部屋と卓。Scene(canvas) が返すものだけを画面側から使う
const Scene=cv=>{
const gl=cv.getContext('webgl',{antialias:true});if(!gl)return null;
const still=matchMedia('(prefers-reduced-motion:reduce)').matches;
const FONT='"Zen Maru Gothic","Hiragino Maru Gothic ProN","Noto Sans CJK JP",sans-serif';
/* ---------- 行列 ---------- */
const R=Math.PI/180;
const mul=(a,b)=>{const o=new Float32Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)for(let k=0;k<4;k++)o[c*4+r]+=a[k*4+r]*b[c*4+k];return o};
const T=(x,y,z)=>new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,x,y,z,1]);
const S=(x,y,z)=>new Float32Array([x,0,0,0,0,y,0,0,0,0,z,0,0,0,0,1]);
const RX=d=>{const c=Math.cos(d*R),s=Math.sin(d*R);return new Float32Array([1,0,0,0,0,c,s,0,0,-s,c,0,0,0,0,1])};
const RY=d=>{const c=Math.cos(d*R),s=Math.sin(d*R);return new Float32Array([c,0,-s,0,0,1,0,0,s,0,c,0,0,0,0,1])};
const RZ=d=>{const c=Math.cos(d*R),s=Math.sin(d*R);return new Float32Array([c,s,0,0,-s,c,0,0,0,0,1,0,0,0,0,1])};
const M=(...m)=>m.reduce(mul);
const sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const norm=a=>{const l=Math.hypot(...a);return a.map(v=>v/l)};
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const look=(e,t)=>{const z=norm(sub(e,t)),x=norm(cross([0,1,0],z)),y=cross(z,x);return new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,e),-dot(y,e),-dot(z,e),1])};
const persp=(t,as)=>{const n=.1,f=40;return new Float32Array([1/(t*as),0,0,0,0,1/t,0,0,0,0,(f+n)/(n-f),-1,0,0,2*f*n/(n-f),0])};
const mix=(a,b,t)=>a+(b-a)*t, ease=t=>1-(1-t)**3;
const hex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255);

/* ---------- 描画の準備 ---------- */
const sh=(t,s)=>{const o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(o));gl.attachShader(pr,o)};
const pr=gl.createProgram();
sh(gl.VERTEX_SHADER,`attribute vec3 p,n;attribute vec2 u;uniform mat4 m,vp;uniform vec4 r;varying vec3 w,q;varying vec2 v;varying vec2 l;
void main(){vec4 a=m*vec4(p,1.);w=a.xyz;mat3 k=mat3(m);q=vec3(dot(k[0],k[0]),dot(k[1],k[1]),dot(k[2],k[2]));q=k*(n/q);l=u;v=r.xy+u*r.zw;gl_Position=vp*a;}`);
sh(gl.FRAGMENT_SHADER,`precision mediump float;varying vec3 w,q;varying vec2 v,l;uniform vec3 c;uniform sampler2D t;uniform float k,al;
void main(){if(k>1.5&&k<2.5){float d=length(l-.5)*2.;gl_FragColor=vec4(.06,.01,.02,.55*smoothstep(1.,.15,d));return;}
vec4 b=vec4(c,1.);if(k>.5&&k<1.5){b=texture2D(t,v);if(b.a<.5)discard;}
if(k>2.5){gl_FragColor=vec4(c,al);return;}
vec3 N=normalize(q);if(!gl_FrontFacing)N=-N;vec3 L=vec3(0.,3.3,0.)-w;float d=length(L);
float s=max(dot(N,L/d),0.)*.85+.15;float a=1./(1.+d*d*.05);
vec3 warm=vec3(1.5,1.24,.95)*s*a;vec3 cool=vec3(.19,.17,.23)*(N.y*.4+.8);
vec3 o=b.rgb*(warm+cool);gl_FragColor=vec4(o/(o*.22+.92),al);}`);
gl.linkProgram(pr);if(!gl.getProgramParameter(pr,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(pr));gl.useProgram(pr);
const U={};for(const n of['m','vp','r','c','t','k','al'])U[n]=gl.getUniformLocation(pr,n);
const mesh=v=>{const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(v),gl.STATIC_DRAW);return{b,n:v.length/8}};
const quadV=(f,tile)=>{const o=[];for(const[x,y]of[[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]]){const[p,n]=f(x/2,y/2);o.push(...p,...n,tile+(x+1)/2,(1-y)/2)}return o};
const quad=mesh(quadV((x,y)=>[[x,y,0],[0,0,1]],0));
// サイコロの面: 1と6、2と5、3と4が向かい合う
const boxV=[...quadV((x,y)=>[[x,.5,-y],[0,1,0]],0),...quadV((x,y)=>[[x,-.5,y],[0,-1,0]],5),...quadV((x,y)=>[[x,y,.5],[0,0,1]],1),...quadV((x,y)=>[[-x,y,-.5],[0,0,-1]],4),...quadV((x,y)=>[[.5,y,-x],[1,0,0]],2),...quadV((x,y)=>[[-.5,y,x],[-1,0,0]],3)];
const box=mesh(boxV);
const lathe=(pts,seg=48)=>{const o=[],P=(i,j)=>{const[r,y]=pts[i],a=j/seg*2*Math.PI,q=pts[Math.min(i+1,pts.length-1)],s=pts[Math.max(i-1,0)],dr=q[0]-s[0],dy=q[1]-s[1],l=Math.hypot(dr,dy)||1;return[r*Math.sin(a),y,r*Math.cos(a),dy/l*Math.sin(a),-dr/l,dy/l*Math.cos(a),0,0]};
 for(let i=0;i<pts.length-1;i++)for(let j=0;j<seg;j++)o.push(...P(i,j),...P(i,j+1),...P(i+1,j+1),...P(i,j),...P(i+1,j+1),...P(i+1,j));return mesh(o)};
const ball=lathe(Array.from({length:33},(_,i)=>{const a=(i/32-.5)*Math.PI;return[Math.cos(a),Math.sin(a)]}));
const torso=lathe([[.5,-1.3],[.56,-.6],[.6,.1],[.57,.42],[.44,.64],[.2,.78],[.16,.95]]);
const shade=lathe([[.95,0],[.82,.2],[.5,.46],[.16,.62],[.05,.7]]);
const horn=lathe([[.15,0],[.13,.18],[.09,.38],[.04,.56],[.005,.68]],16);
const flat=mesh(quadV((x,y)=>[[x,y,0],[0,0,1]],0));
// 半円の卓。まっすぐな側が魔王、丸い側が勇者
const CZ=-.6,tableMesh=(r,top,h)=>{const P=[];for(let i=0;i<=48;i++){const a=(-115+230*i/48)*R;P.push([r*Math.sin(a),CZ+r*Math.cos(a)])}const o=[],v=(p,y,n)=>o.push(p[0],y,p[1],...n,0,0);
 P.forEach((p,i)=>{const q=P[(i+1)%P.length];v([0,CZ+.3],top,[0,1,0]);v(p,top,[0,1,0]);v(q,top,[0,1,0]);const l=Math.hypot(q[0]-p[0],q[1]-p[1]),n=[-(q[1]-p[1])/l,0,(q[0]-p[0])/l];for(const[a,y]of[[p,top],[p,top-h],[q,top-h],[p,top],[q,top-h],[q,top]])v(a,y,n)});return mesh(o)};
const tWood=tableMesh(2.72,-.01,.28),tFelt=tableMesh(2.5,0,.02);
const tex=()=>{const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);return t};
const upload=(t,c)=>{gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,c);gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);for(const w of[gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,w,gl.CLAMP_TO_EDGE)};
const canvas=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h});
const backT=tex(),faceT=tex(),diceT=tex();
{const a=canvas(256,256),g=a.getContext('2d');g.beginPath();g.roundRect(4,4,248,248,22);g.fillStyle='#fff3dc';g.fill();g.beginPath();g.roundRect(20,18,216,220,14);g.fillStyle='#22757a';g.fill();g.clip();g.strokeStyle='#4fd0c0';g.lineWidth=5;for(let i=-256;i<512;i+=34){g.beginPath();g.moveTo(i,0);g.lineTo(i+256,256);g.moveTo(i,0);g.lineTo(i-256,256);g.stroke()}upload(backT,a)}
{const a=canvas(1024,128),g=a.getContext('2d');g.fillStyle='#fff8ea';g.fillRect(0,0,1024,128);[[4],[0,8],[0,4,8],[0,2,6,8],[0,2,4,6,8],[0,2,3,5,6,8]].forEach((p,i)=>p.forEach(k=>{g.fillStyle=i?'#2a1a1e':'#d8434e';g.beginPath();g.arc(i*128+32+k%3*32,32+(k/3|0)*32,i?11:18,0,7);g.fill()}));upload(diceT,a)}
const face=(name,cost,color)=>{const a=canvas(256,256),g=a.getContext('2d');g.beginPath();g.roundRect(4,4,248,248,20);g.fillStyle='#fffaf0';g.fill();g.save();g.clip();g.fillStyle=color;g.fillRect(0,0,256,160);g.restore();g.textAlign='center';g.textBaseline='middle';g.fillStyle='#fffaf0';g.save();g.translate(128,84);g.scale(1.35,1);g.font=`900 96px ${FONT}`;g.fillText(cost,0,0);g.restore();g.fillStyle='#2a1a1e';const s=Math.min(60,226/name.length);g.save();g.translate(128,206);g.scale(1,.8);g.font=`900 ${s}px ${FONT}`;g.fillText(name,0,0);g.restore();upload(faceT,a)};
face('','','#22757a');
let bound;const C={'':[1,1,1]};
const draw=(ms,m,c,k=0,r=[0,0,1,1],al=alpha)=>{
 if(bound!==ms){gl.bindBuffer(gl.ARRAY_BUFFER,ms.b);[['p',3,0],['n',3,12],['u',2,24]].forEach(([a,s,o])=>{const l=gl.getAttribLocation(pr,a);gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,s,gl.FLOAT,false,32,o)});bound=ms}
 gl.uniformMatrix4fv(U.m,false,m);gl.uniform3fv(U.c,C[c]||(C[c]=hex(c)));gl.uniform1f(U.k,k);gl.uniform1f(U.al,al);gl.uniform4fv(U.r,r);gl.drawArrays(gl.TRIANGLES,0,ms.n)};
let alpha=1;
const quadCard=(m,t,s=1)=>{gl.bindTexture(gl.TEXTURE_2D,t);draw(quad,M(m,S(.62*s,.87*s,1)),'',1)};
// 席: 勇者A・B・Cは左から、3は魔王
const SEAT=[-52,0,52].map(a=>({x:3.3*Math.sin(a*R),z:CZ+3.3*Math.cos(a*R),yaw:a+180,a})).concat({x:0,z:-2.75,yaw:0,a:180});
const LOOK={'戦士':['#c8453d','#7a2f1e','#f0c19c'],'騎士':['#4f78ad','#b9c4cf','#f3c9a6'],'僧侶':['#efe2c0','#fff4d6','#f6d3b5'],'魔法使い':['#4a3f9e','#2f2a6b','#f3c9a6'],'狂戦士':['#8a4a2b','#d98a1f','#dca57c'],'狩人':['#4f7d3a','#6b4a2a','#f0c19c'],'占い師':['#2f7f86','#5b2f6b','#f6d3b5'],'盗賊':['#3a3f46','#23262b','#dca57c'],'ギャンブラー':['#b8323c','#1c1a22','#f3c9a6'],'武闘家':['#e07b2e','#2a1c18','#f0c19c'],'呪術師':['#4a2f5e','#2b1c38','#d9c2a8'],'忍者':['#26324a','#1a2233','#f0c19c'],'魔王':['#43265a','#20142b','#9a87bd']};
const st={units:[],cur:0,view:0,mode:2,dice:[],pile:false,n:[5,5,5,7]};let fly=null,shake=[0,0,0,0],diceAt=[];
const room=()=>{
 draw(box,M(T(0,4.6,0),S(17,14,17)),'#5a3742');draw(box,M(T(0,-2.35,0),S(16.9,.1,16.9)),'#3d2426');
 for(const y of[.3,1.55,2.8])draw(box,M(T(0,y,-7.7),S(7.4,.12,1)),'#8c5a3a');
 for(const x of[-3.7,3.7])draw(box,M(T(x,.3,-7.7),S(.14,5.2,1)),'#8c5a3a');
 for(let i=0;i<44;i++){const row=i/22|0,x=-3.3+(i%22)*.3;if((i*7)%11<2)continue;const h=.62+(i*37%10)*.035;draw(box,M(T(x,.36+row*1.25+h/2,-7.5),S(.24,h,.6)),['#d8434e','#2f7fc1','#e5a02c','#3d9a87','#e9dcc3'][(i*13)%5])}
 draw(tWood,T(0,0,0),'#7a4326');draw(tFelt,T(0,.01,0),'#a3303a');draw(box,M(T(0,-1.3,.2),S(.9,2.1,.9)),'#57301d')};
const person=(i,t)=>{
 const s=SEAT[i],u=st.units[i],[body,hair,skin]=LOOK[u.job],boss=i===3,idle=still?0:Math.sin(t*1.3+i*2)*.02,gh=u.ghost;
 const sh=shake[i]>0?Math.sin(t*60)*shake[i]*.12:0,lift=gh?.4+(still?0:Math.sin(t*1.6)*.08):0,turn=st.cur===i&&!still?Math.sin(t*3)*.03+.03:0;
 const b=M(T(s.x+sh,lift+turn,s.z),RY(s.yaw),boss?S(1.28,1.28,1.28):S(1,1,1));
 if(!gh)draw(box,M(b,T(0,boss?.25:-.1,-.72),S(boss?1.6:1.25,boss?2.9:2.1,.14)),boss?'#2c1a33':'#5b3322');
 draw(torso,M(b,T(0,idle*.5,0),S(1,1,.72)),body);
 const h=M(b,T(0,1.38+idle,.04),RX(8));
 draw(ball,M(h,S(.44,.47,.43)),skin);
 if(u.job==='騎士'){draw(ball,M(h,T(0,.1,-.05),S(.5,.5,.47)),hair);draw(box,M(h,T(0,.02,.42),S(.07,.3,.06)),hair);draw(ball,M(h,T(0,.66,-.1),S(.09,.22,.28)),'#c8453d');
  draw(ball,M(b,T(.72,.1,.45),RY(20),S(.42,.5,.08)),'#b9c4cf');draw(ball,M(b,T(.735,.1,.5),RY(20),S(.2,.25,.08)),'#4f78ad')}
 else if(u.job==='僧侶'){draw(ball,M(h,T(0,.1,-.08),S(.51,.52,.47)),hair);draw(box,M(h,T(0,.44,.33),RX(-25),S(.06,.22,.04)),'#d9a531');draw(box,M(h,T(0,.47,.34),RX(-25),S(.17,.06,.04)),'#d9a531');
  draw(box,M(b,T(-.78,.55,.2),RZ(6),S(.06,2.5,.06)),'#8c5a3a');draw(ball,M(b,T(-.92,1.85,.2),S(.15,.15,.15)),'#4fd0c0',3)}
 else if(boss){draw(ball,M(h,T(0,.12,-.08),S(.5,.48,.46)),hair);for(const x of[-1,1]){draw(horn,M(h,T(x*.36,.34,0),RZ(-x*42),S(1,1.1,1)),'#e9dcc3')}draw(ball,M(b,T(0,.72,-.12),S(.62,.24,.42)),'#8f1f33')}
 else if(u.job==='魔法使い'){draw(ball,M(h,T(0,.1,-.09),S(.48,.44,.44)),'#d9d2c4');draw(ball,M(h,T(0,.3,0),S(.78,.05,.74)),hair);draw(horn,M(h,T(0,.3,-.04),RX(-10),S(3,1.35,3)),hair);draw(ball,M(h,T(0,.4,.36),S(.07,.07,.04)),'#ffd84a',3);
  draw(box,M(b,T(-.8,.5,.2),RZ(6),S(.06,2.4,.06)),'#8c5a3a');draw(ball,M(b,T(-.93,1.78,.2),S(.14,.2,.14)),'#a98bff',3)}
 else if(u.job==='狂戦士'){draw(ball,M(h,T(0,.1,-.09),S(.52,.5,.48)),hair);for(const x of[-1,1]){draw(horn,M(h,T(x*.4,.28,0),RZ(-x*62),S(.9,.75,.9)),'#e9dcc3');draw(ball,M(h,T(x*.16,-.3,.3),S(.19,.2,.14)),hair)}
  draw(box,M(b,T(.5,.9,-.5),RZ(-24),S(.08,2,.08)),'#6b4a2a');draw(ball,M(b,T(.92,1.72,-.5),RZ(-24),S(.34,.3,.05)),'#b9c4cf')}
 else if(u.job==='狩人'){draw(ball,M(h,T(0,.1,-.08),S(.5,.48,.46)),hair);draw(ball,M(h,T(0,.3,-.02),S(.56,.07,.52)),'#3d5f2c');draw(ball,M(h,T(0,.4,-.05),S(.42,.24,.4)),'#4f7d3a');draw(box,M(h,T(.36,.56,-.1),RZ(-24),S(.04,.5,.1)),'#c8453d');
  draw(box,M(b,T(.42,.75,-.5),RZ(-18),S(.26,.95,.18)),'#6b4a2a');for(const x of[-.07,.07])draw(box,M(b,T(.58+x,1.32,-.5),RZ(-18),S(.05,.3,.05)),'#efe2c0')}
 else if(u.job==='占い師'){draw(ball,M(h,T(0,.08,-.1),S(.52,.54,.47)),hair);draw(ball,M(h,T(0,.3,.36),S(.06,.06,.04)),'#ffd84a',3);draw(ball,M(b,T(0,.16,1.12),S(.17,.17,.17)),'#8fe9ff',3)}
 else if(u.job==='盗賊'){draw(ball,M(h,T(0,.12,-.08),S(.51,.5,.47)),hair);draw(ball,M(h,T(0,-.2,.05),S(.47,.2,.42)),'#8f1f33');draw(ball,M(b,T(0,.74,0),S(.4,.16,.36)),'#8f1f33')}
 else if(u.job==='ギャンブラー'){draw(ball,M(h,T(0,.08,-.08),S(.49,.46,.45)),hair);draw(ball,M(h,T(0,.34,-.02),S(.62,.05,.58)),'#f4ead6');draw(ball,M(h,T(0,.46,-.04),S(.42,.2,.4)),'#f4ead6');draw(ball,M(h,T(0,.4,-.03),S(.435,.07,.415)),'#1c1a22');draw(box,M(b,T(0,.5,.44),S(.3,.12,.08)),'#1c1a22')}
 else if(u.job==='武闘家'){draw(ball,M(h,T(0,.11,-.07),S(.49,.47,.46)),hair);draw(ball,M(h,T(0,.17,-.02),S(.5,.07,.475)),'#d8434e');for(const x of[-1,1])draw(box,M(h,T(x*.1,.08,-.62),RX(-50),RZ(x*12),S(.1,.5,.03)),'#d8434e');draw(ball,M(h,T(0,.56,-.16),S(.15,.15,.15)),hair);draw(ball,M(b,T(0,-.25,0),S(.62,.09,.47)),'#1c1a22')}
 else if(u.job==='呪術師'){draw(ball,M(h,T(0,.1,-.1),S(.53,.55,.48)),hair);draw(horn,M(h,T(0,.5,-.16),RX(-24),S(1.6,.9,1.6)),hair);draw(ball,M(h,T(0,.32,.36),S(.06,.06,.04)),'#9be36b',3);
  draw(box,M(b,T(-.8,.5,.2),RZ(6),S(.07,2.4,.07)),'#3a2a22');draw(ball,M(b,T(-.93,1.78,.2),S(.17,.17,.17)),'#9be36b',3);for(let k=0;k<3;k++)draw(ball,M(b,T(-.93+Math.cos(t*1.2+k*2.1)*.3,1.78+Math.sin(t*1.7+k)*.1,.2+Math.sin(t*1.2+k*2.1)*.3),S(.05,.05,.05)),'#c48bff',3)}
 else if(u.job==='忍者'){draw(ball,M(h,T(0,.12,-.07),S(.51,.5,.47)),hair);draw(ball,M(h,T(0,-.19,.05),S(.47,.22,.43)),hair);draw(box,M(h,T(0,.2,.4),S(.34,.13,.06)),'#c9d2da');draw(ball,M(b,T(0,.74,0),S(.42,.17,.38)),'#c8453d');draw(box,M(b,T(.3,.5,-.62),RZ(18),S(.16,1,.04)),'#c8453d');
  draw(box,M(b,T(-.1,.7,-.52),RZ(38),S(.1,1.9,.06)),'#12161f')}
 else{draw(ball,M(h,T(0,.11,-.07),S(.49,.47,.46)),hair);draw(ball,M(h,T(-.12,.34,.24),RZ(14),S(.34,.15,.2)),hair);draw(ball,M(h,T(0,.17,-.02),S(.5,.07,.475)),'#fff3dc');
  draw(box,M(b,T(.25,.75,-.5),RZ(-32),S(.13,1.9,.05)),'#c9d2da');draw(box,M(b,T(.52,1.17,-.5),RZ(-32),S(.5,.08,.1)),'#d9a531')}
 for(const x of[-1,1]){if(boss)draw(ball,M(h,T(x*.16,-.01,.4),RZ(x*18),S(.085,.045,.03)),'#ffd84a',3);else{draw(ball,M(h,T(x*.15,-.02,.4),S(.045,.066,.03)),'#241518');draw(ball,M(h,T(x*.25,-.15,.35),S(.07,.04,.03)),'#e88f7c')}
  draw(ball,M(b,T(x*.56,.1,.32),RX(-62),RZ(x*16),S(.17,.5,.17)),body);draw(ball,M(b,T(x*.37,.33,.78),S(.13,.13,.13)),skin)}
 draw(ball,M(h,T(0,-.2,.395),S(boss?.12:.07,.022,.02)),boss?'#3d1a33':'#a8483f');
 if(gh)return;const n=Math.min(8,st.n[i]);for(let k=0;k<n;k++){const d=k-(n-1)/2;quadCard(M(b,T(d*.12,.52-Math.abs(d)*.02,.86-k*.006),RX(-16),RZ(-d*8)),backT,.72)}};
const shadow=(x,z,w,y=.02)=>draw(quad,M(T(x,y,z),RX(-90),S(w,w,1)),'#000000',2);
const FACE=[null,RX(0),RX(-90),RZ(90),RZ(-90),RX(90),RX(180)];
const DP=n=>n>3?[[-.6,.1,15],[-.15,-.15,-30],[.3,.12,40],[.7,-.1,10]]:n===3?[[-.5,.1,15],[0,-.15,-30],[.5,.12,40]]:[[-.28,0,20],[.3,-.08,-35]];
// いつも真上から見る
const cam=as=>({e:[0,as<1.3?Math.max(7.9,6.3/as):7.4,3.1],t:[0,0,as<1.3?.3:.2]});
let E,G,last=0,VP;
const project=i=>{const s=i===3?SEAT[3]:{x:SEAT[i].x*1.02,z:SEAT[i].z+.75},y=i===3?2.95:-.5,c=[0,1,3].map(r=>VP[r]*s.x+VP[4+r]*y+VP[8+r]*s.z+VP[12+r]);return c[2]<.3?null:[(c[0]/c[2]*.5+.5)*cv.clientWidth,(.5-c[1]/c[2]*.5)*cv.clientHeight]};
const api={st,face,project,onframe:null,reset(){},
 throwDice(v,one){const p=DP(v.length);diceAt=v.map((n,j)=>({v:n,p:p[j],t:still||one!==undefined&&one!==j?1:-j*.08}))},
 fly(i){st.pile=true;fly={i,t:still?1:0}},shake(i){if(!still)shake[i]=1}};
const frame=ms=>{
 const t=ms/1000,dt=Math.min(.05,t-last);last=t;requestAnimationFrame(frame);
 const dpr=Math.min(2,devicePixelRatio||1),W=cv.clientWidth,H=cv.clientHeight;if(!W||!H)return;
 if(cv.width!==Math.round(W*dpr)||cv.height!==Math.round(H*dpr)){cv.width=Math.round(W*dpr);cv.height=Math.round(H*dpr)}
 const as=W/H,K=cam(as),k=still||!E?1:1-Math.exp(-dt*4.5);E=E?E.map((v,i)=>mix(v,K.e[i],k)):K.e;G=G?G.map((v,i)=>mix(v,K.t[i],k)):K.t;
 shake=shake.map(s=>Math.max(0,s-dt*2.4));
 VP=M(persp(Math.max(.52,.8/as),as),look(E,G));
 gl.viewport(0,0,cv.width,cv.height);gl.clearColor(.11,.07,.086,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);gl.uniformMatrix4fv(U.vp,false,VP);bound=null;alpha=1;
 room();
 if(E[1]<4.6){draw(shade,T(0,3.9,0),'#e0503f',3);draw(ball,M(T(0,3.92,0),S(.28,.2,.28)),'#fff0c4',3);draw(box,M(T(0,8,0),S(.04,7,.04)),'#2a1a1e')}
 const vis=st.units.map((u,i)=>i).filter(i=>i!==st.view||st.mode);
 vis.forEach(i=>{if(!st.units[i].ghost)person(i,t)});
 gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
 diceAt.forEach(d=>shadow(d.p[0],d.p[1]+.15,.62));shadow(-1.45,-.55,1.2);if(st.pile)shadow(0,-.95,1.1);
 if(st.units.length&&st.cur!==st.view){const s=SEAT[st.cur];draw(quad,M(T(s.x*.68,.03,CZ+(s.z-CZ)*.68),RX(-90),S(1.5,1.5,1)),'#000000',2)}
 gl.depthMask(true);gl.disable(gl.BLEND);
 for(let j=0;j<5;j++)quadCard(M(T(-1.45,.03+j*.025,-.55),RY(14),RX(-90)),backT,.9);
 if(st.pile&&!(fly&&fly.t<1))quadCard(M(T(0,.03,-.95),RY(-6),RX(-90)),faceT,1.05);
 if(fly&&fly.t<1){fly.t=Math.min(1,fly.t+dt/.6);const q=ease(fly.t),s=SEAT[fly.i];quadCard(M(T(mix(s.x*.8,0,q),mix(.8,.04,q)+Math.sin(q*Math.PI)*.5,mix(CZ+(s.z-CZ)*.8,-.95,q)),RY(mix(s.a,-6,q)),RX(mix(-15,-90,q))),faceT,1.05)}
 gl.bindTexture(gl.TEXTURE_2D,diceT);
 diceAt.forEach((d,i)=>{d.t=Math.min(1,d.t+dt/.9);const q=Math.max(0,d.t),r=(1-q)**2,y=Math.abs(Math.cos(q*Math.PI*2.5))*(1-q)*1.5;
  draw(box,M(T(d.p[0]+r*(i?.9:-.9),.19+y,d.p[1]+.15+r*1.5),RY(d.p[2]+r*300),RX(r*900),RZ(r*620),FACE[d.v],S(.36,.36,.36)),'',1,[0,0,1/8,1])});
 const gs=vis.filter(i=>st.units[i].ghost);if(gs.length){gl.enable(gl.BLEND);alpha=.38;gs.forEach(i=>person(i,t));alpha=1;gl.disable(gl.BLEND)}
 if(api.onframe)api.onframe()};
requestAnimationFrame(frame);return api};
