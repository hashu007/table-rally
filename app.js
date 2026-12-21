import {createGame,step,serve} from './physics.js?rev=reach-13';
import {drawPlayer} from './characters.js';
import {loadPlayerModel} from './model-player.js?rev=contact-11';
// Canvas lighting and contact effects for the court renderer.
function courtLight(ctx,project,w,h){
 const [x,y]=project(0,-1.11,0);
 const g=ctx.createRadialGradient(x,y,8,x,y,Math.max(w,h)*.58);
 g.addColorStop(0,'#f8caad24');g.addColorStop(.55,'#f0b4a00d');g.addColorStop(1,'#08132228');
 return g;
}
function drawContact(ctx,project,p,side){
 const c=p.contact;if(!c)return;
 const dir=side===0?-1:1,faceZ=c.z-dir*.033;
 // The paddle face is placed immediately behind the ball at impact.
 function shape(points,fill,stroke){
  ctx.beginPath();points.forEach((v,i)=>{let [x,y]=project(...v);i?ctx.lineTo(x,y):ctx.moveTo(x,y)});
  ctx.closePath();ctx.fillStyle=fill;ctx.fill();ctx.strokeStyle=stroke;ctx.lineWidth=1.3;ctx.stroke();
 }
 const hand=p.leftHand?-1:1,handleX=c.x+(side===0?1:-1)*hand*.045;
 shape([[c.x-.025,c.y-.08,faceZ],[c.x+.025,c.y-.08,faceZ],
   [handleX+.022,c.y-.22,faceZ],[handleX-.022,c.y-.22,faceZ]],'#a47548','#59351e');
 const rim=[];
 for(let i=0;i<40;i++){let a=i*Math.PI/20;rim.push([c.x+Math.cos(a)*.105,c.y+Math.sin(a)*.14,faceZ])}
 const [x,y]=project(c.x,c.y,faceZ);
 const g=ctx.createRadialGradient(x-4,y-5,1,x,y,22);
 g.addColorStop(0,'#ed6654');g.addColorStop(1,'#9d2924');
 shape(rim,g,'#e3b57c');
}

const $=id=>document.getElementById(id), canvas=$('court'),ctx=canvas.getContext('2d');
let game=createGame(),mode='solo',running=false,session=null,events=null,keys=new Set(),swingUntil=0,swingRemaining=0,acc=0,prev=performance.now(),sendAt=0,remoteReady=false;
let activeShot='flat',aim={x:0,z:-1.3},lastPointer=null;
let playerModel=null;
loadPlayerModel().then(m=>{playerModel=m;$('model-status').textContent='Player model loaded · 17-joint generated rig'}).catch(e=>{
 $('model-status').textContent='Procedural player fallback · '+e.message;
});
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function pointOnPlane(px,py,y,view){
 const {cam,forward,right,up,scale,w,h}=view;
 const u=(px-w*.5)/scale,v=-(py-h*.54)/scale;
 const ray=forward.map((n,i)=>n+right[i]*u+up[i]*v);
 const t=(y-cam[1])/ray[1];
 if(!Number.isFinite(t)||t<=0)return null;
 return {x:(cam[0]+ray[0]*t)/1.113,z:cam[2]+ray[2]*t};
}
function setMode(m){if(mode===m)return;leave();mode=m;running=false;game=createGame();$('solo').classList.toggle('active',m==='solo');$('online').classList.toggle('active',m==='online');$('roombox').hidden=m==='solo';$('difficulty-box').hidden=m==='online';$('start').hidden=m==='online';$('label1').textContent=m==='solo'?'CPU':'RIVAL';update()}
function leave(){if(events){events.close();events=null}if(session){fetch('/api/leave?'+new URLSearchParams(session),{method:'POST'}).catch(()=>{});session=null}remoteReady=false;$('copy').hidden=true;$('roominfo').textContent=''}
$('solo').onclick=()=>setMode('solo');$('online').onclick=()=>setMode('online');
function start(){
 const player=game.players[0];
 game=createGame();Object.assign(game.players[0],{x:player.x,stride:player.stride,look:player.look});
 cpuReaction=0;
 serve(game);running=true;update();
}
$('start').onclick=start;
$('reset').onclick=()=>{if(mode==='online'){leave();running=false;game=createGame();update()}else if(running)start();else{game=createGame();update()}};
async function connect(code){try{const res=await fetch('/api/join',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(code?{code}:{})});const data=await res.json();if(!res.ok)throw Error(data.error||'Unable to join');leave();sideIndex=data.side;session={code:data.code,id:data.id};$('roominfo').textContent='Room '+data.code+' · Waiting for player';$('copy').hidden=false;events=new EventSource('/api/events?'+new URLSearchParams(session));events.onmessage=e=>{let d=JSON.parse(e.data);game=d.game;remoteReady=d.ready;running=d.ready;$('roominfo').textContent='Room '+data.code+(d.ready?' · Connected':' · Waiting for player');update()};events.onerror=()=>{if(session){running=false;remoteReady=false;$('roominfo').textContent='Connection interrupted. Create or join a room again.';events?.close();update()}};update()}catch(e){$('roominfo').textContent=e.message}}
$('create').onclick=()=>connect();$('join').onclick=()=>{let c=$('code').value.trim().toUpperCase();if(c.length!==5){$('roominfo').textContent='Enter a 5-character room code.';return}connect(c)};
$('copy').onclick=async()=>{let url=location.origin+'/?room='+session.code;try{await navigator.clipboard.writeText(url);$('roominfo').textContent='Invite link copied · '+session.code}catch{$('roominfo').textContent=url}};
const initialCode=new URLSearchParams(location.search).get('room');if(initialCode){setMode('online');$('code').value=initialCode.toUpperCase()}
function triggerSwing(shot){activeShot=shot;swingUntil=performance.now()+180;swingRemaining=.18}
const map={ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',ArrowUp:'up',KeyW:'up',ArrowDown:'down',KeyS:'down'};
window.addEventListener('keydown',e=>{
 if(e.target instanceof HTMLInputElement)return;
 if(e.code==='KeyQ'&&!e.repeat){$('hand').value=$('hand').value==='left'?'right':'left';return}
 if(e.code==='Space'){if(!running&&e.target instanceof HTMLButtonElement)return;e.preventDefault();if(!e.repeat)triggerSwing('flat');return}
 let k=map[e.code];if(k){e.preventDefault();keys.add(k)}
});
window.addEventListener('keyup',e=>{let k=map[e.code];if(k)keys.delete(k)});window.addEventListener('blur',()=>keys.clear());
function pointerAt(e){
 if(!Number.isFinite(e.clientX)||!Number.isFinite(e.clientY))return;
 lastPointer={clientX:e.clientX,clientY:e.clientY};
 if(!forward||!scale||!W||!H)return;
 const r=canvas.getBoundingClientRect(),px=e.clientX-r.left,py=e.clientY-r.top;
 const view={cam,forward,right,up,scale,w:W,h:H};
 // Work in the local view of the table for both players.
 const corners=[[-.93,-1.9],[.93,-1.9],[.93,-.12],[-.93,-.12]];
 const oldView=worldView;worldView=true;
 const screen=corners.map(([x,z])=>project(x,.02,z));worldView=oldView;
 let table=pointOnPlane(px,py,.02,view);
 if(!table||table.x<-.93||table.x>.93||table.z< -1.9||table.z>-.12){
   let best=Infinity,closest=null;
   for(let i=0;i<4;i++){
     const a=screen[i],b=screen[(i+1)%4],dx=b[0]-a[0],dy=b[1]-a[1];
     const t=clamp(((px-a[0])*dx+(py-a[1])*dy)/(dx*dx+dy*dy||1),0,1);
     const x=a[0]+t*dx,y=a[1]+t*dy,d=(px-x)**2+(py-y)**2;
     if(d<best){best=d;closest=[x,y]}
   }
   table=pointOnPlane(...closest,.02,view);
 }
 if(table)aim={x:clamp(table.x,-.93,.93),z:clamp(table.z,-1.9,-.12)};
}
// Track the page, including areas outside the table and arena.
window.addEventListener('pointermove',pointerAt,{capture:true,passive:true});
window.addEventListener('pointerdown',pointerAt,{capture:true,passive:true});
window.addEventListener('scroll',()=>{if(lastPointer)pointerAt(lastPointer)},{capture:true,passive:true});
window.addEventListener('resize',()=>{if(lastPointer)pointerAt(lastPointer)});
canvas.addEventListener('mousedown',e=>{if(e.button===0||e.button===2){e.preventDefault();triggerSwing(e.button===2?'power':'slow')}});
canvas.addEventListener('pointerdown',e=>{if(e.pointerType==='touch'){e.preventDefault();triggerSwing('slow')}});
canvas.addEventListener('contextmenu',e=>e.preventDefault());
document.querySelectorAll('[data-key]').forEach(b=>{let k=b.dataset.key;b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);keys.add(k);if(k==='swing')triggerSwing(b.dataset.shot||'flat')};b.onpointerup=b.onpointercancel=()=>keys.delete(k)});
function input(){
 let x=+keys.has('right')-keys.has('left'),z=+keys.has('down')-keys.has('up');
 return {x,z,leftHand:$('hand').value==='left',swing:mode==='solo'?swingRemaining>0:performance.now()<swingUntil,shot:activeShot,aim:{x:aim.x,z:aim.z}};
}
// Read-only snapshot for automated browser checks.
export function getGameSnapshot(){return {running,mode,game:structuredClone(game),input:input()}}
function advanceSolo(dt){
 if(mode!=='solo'||(!running&&game.phase!=='ready'))return;
 acc+=dt;
 while(acc>=1/120){step(game,1/120,[input(),running?ai():{}]);swingRemaining=Math.max(0,swingRemaining-1/120);acc-=1/120}
 update();
}
// Advance the same simulation used by the animation loop in browser tests.
export function advanceGameForTest(seconds){advanceSolo(clamp(seconds,0,2))}
let cpuReaction=0;
const levels={
 easy:{delay:.28,speed:.57,error:.42,shot:'slow'},
 medium:{delay:.12,speed:.82,error:.20,shot:'flat'},
 hard:{delay:.035,speed:1,error:.055,shot:'power'}
};
function ai(){
 let p=game.players[1],b=game.ball,level=levels[$('difficulty').value]||levels.medium;
 const incoming=game.expected===1&&game.phase==='rally'&&b.z<.5;
 cpuReaction=incoming?cpuReaction+1/120:0;
 if(incoming&&cpuReaction>=level.delay){
   let t=b.vz<-.01?clamp((-2.1-b.z)/b.vz,0,.3):0;
   let targetX=clamp(b.x+b.vx*t+Math.sin(game.hit*2.31)*level.error,-1.1,1.1);
   return {x:clamp((targetX-p.x)*5,-level.speed,level.speed),
     z:clamp((-2.1-p.z)*4,-level.speed,level.speed),
     swing:game.bounces===1&&b.z< -1.05,shot:level.shot};
 }
 return {x:clamp(-p.x*2,-level.speed,level.speed),z:clamp((-2.15-p.z)*3,-level.speed,level.speed),swing:false};
}
function update(){let side=session&&gameSide()===1?1:0;$('score0').textContent=game.score[side];$('score1').textContent=game.score[1-side];$('label0').textContent='YOU';$('label1').textContent=mode==='solo'?'CPU':'RIVAL';$('status').textContent=mode==='solo'?(running?'MATCH LIVE':'PRACTICE COURT'):(remoteReady?'MATCH LIVE':'ONLINE ROOM');$('start').innerHTML=running?'Restart match <span>↻</span>':'Start match <span>→</span>';
let msg=!running?(mode==='solo'?'Start a match to play':'Create or join a room'):game.phase==='point'?((game.winner===side?'Point to you':'Point to rival')+' · '+game.notice):game.phase==='let'?game.notice:game.phase==='over'?(game.winner===side?'You win! Reset to play again':'Match over'):game.phase==='serve'?(game.stage==='toss'?'Ball toss':'Service'):'';
$('message').textContent=msg}
let sideIndex=0;
function gameSide(){return sideIndex}
$('fullscreen').onclick=()=>{if(document.fullscreenElement)document.exitFullscreen();else document.querySelector('.arena').requestFullscreen?.()};
let W,H,scale,cam,worldView=false;
function dot(a,b){return a[0]*b[0]+a[1]*b[1]+a[2]*b[2]}
function sub(a,b){return a.map((v,i)=>v-b[i])}
function norm(a){let l=Math.hypot(...a);return a.map(v=>v/l)}
function cross(a,b){return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]}
function project(x,y,z){let s=!worldView&&mode==='online'&&sideIndex===1?-1:1;let v=sub([x*s*1.113,y,z*s],cam);let depth=dot(v,forward);return [W*.5+dot(v,right)*scale/depth,H*.54-dot(v,up)*scale/depth,depth]}
let forward,right,up;
function poly(points,fill,stroke,width=1){let a=points.map(p=>project(...p));ctx.beginPath();a.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));ctx.closePath();ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke()}}
function line(a,b,color,width=1){let p=project(...a),q=project(...b);ctx.beginPath();ctx.moveTo(p[0],p[1]);ctx.lineTo(q[0],q[1]);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()}
function drawAim(){
 const oldView=worldView;worldView=true;
 const ring=(radius,color,width)=>{
   ctx.beginPath();
   for(let i=0;i<=48;i++){
     const a=i*Math.PI/24,p=project(aim.x+Math.cos(a)*radius,.018,aim.z+Math.sin(a)*radius);
     if(i)ctx.lineTo(p[0],p[1]);else ctx.moveTo(p[0],p[1]);
   }
   ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
 };
 ring(.075,'#102d30',4);ring(.075,'#65f3c1',2);
 ring(.025,'#d8fff1',2);
 worldView=oldView;
}
function renderPlayer(p,side,ball=null){
 let sign=mode==='online'&&sideIndex===1?-1:1;
 if(playerModel){
   let s=side===0?1:-1,x=p.x-s*.35,z=p.z+s*.86,shadow=[];
   for(let i=0;i<32;i++){let a=i*Math.PI/16;shadow.push([x+Math.cos(a)*.55,-1.105,z+Math.sin(a)*.48])}
   poly(shadow,'#07132165');
   if(playerModel.draw(p,side,{cam,forward,right,up,scale,w:W,h:H,pixelW:canvas.width,pixelH:canvas.height,sign},ctx,ball))return;
   if(ball)drawBall();
 }
 drawPlayer(p,side,project,poly,line,game);
}
function box(x,y,z,a,b,c,colors){let X=x+a,Y=y+b,Z=z+c;poly([[x,y,z],[X,y,z],[X,Y,z],[x,Y,z]],colors[0]);poly([[X,y,z],[X,y,Z],[X,Y,Z],[X,Y,z]],colors[1]);poly([[x,Y,z],[X,Y,z],[X,Y,Z],[x,Y,Z]],colors[2]);poly([[x,y,Z],[X,y,Z],[X,Y,Z],[x,Y,Z]],colors[0])}
function drawBall(){
 let b=game.ball;if(!b||b.y<=-.5)return;
 let shadow=project(b.x,.012,b.z);
 if(Math.abs(b.x)<=1&&Math.abs(b.z)<=2){
   ctx.fillStyle='#071f2560';ctx.beginPath();ctx.ellipse(shadow[0],shadow[1],Math.max(3,10-b.y*3),Math.max(2,4-b.y),0,0,Math.PI*2);ctx.fill();
 }
 if(Math.abs(b.vz)>5.8&&game.phase==='rally'){
   for(let i=7;i>=1;i--){let t=i*.009,q=project(b.x-b.vx*t,b.y-b.vy*t-7.155*t*t,b.z-b.vz*t);
     ctx.fillStyle='rgba(130,255,211,'+(.035*(8-i))+')';ctx.beginPath();ctx.arc(q[0],q[1],Math.max(1,scale*.028/q[2]),0,Math.PI*2);ctx.fill();
   }
 }
 let p=project(b.x,b.y,b.z),r=clamp(scale*.036/p[2],2,18);
 let g=ctx.createRadialGradient(p[0]-r*.35,p[1]-r*.4,r*.05,p[0],p[1],r);
 g.addColorStop(0,'#fff');g.addColorStop(.6,'#fff2d7');g.addColorStop(1,'#b79c79');
 ctx.fillStyle=g;ctx.beginPath();ctx.arc(p[0],p[1],r,0,Math.PI*2);ctx.fill();
}
function draw(now){let rect=canvas.getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,2);W=rect.width;H=rect.height;if(!W||!H)return;
if(canvas.width!==Math.round(W*dpr)||canvas.height!==Math.round(H*dpr)){canvas.width=Math.round(W*dpr);canvas.height=Math.round(H*dpr)}ctx.setTransform(dpr,0,0,dpr,0,0);
let bg=ctx.createLinearGradient(0,0,0,H);bg.addColorStop(0,'#122033');bg.addColorStop(.48,'#26374b');bg.addColorStop(1,'#492c39');ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
let glow=ctx.createRadialGradient(W*.5,H*.42,5,W*.5,H*.42,W*.55);glow.addColorStop(0,'#47887955');glow.addColorStop(1,'#47887900');ctx.fillStyle=glow;ctx.fillRect(0,0,W,H);
cam=[4.1,3.9,8.8];forward=norm(sub([0,-.05,0],cam));right=norm(cross(forward,[0,1,0]));up=cross(right,forward);scale=Math.min(W*1.48,H*1.92);
worldView=true;
poly([[-5,-1.12,-5.6],[5,-1.12,-5.6],[5,-1.12,5],[-5,-1.12,5]],'#843f49');
poly([[-5,-1.115,-5.6],[5,-1.115,-5.6],[5,-1.115,5],[-5,-1.115,5]],courtLight(ctx,project,W,H));
poly([[-5,-1.12,-5.6],[5,-1.12,-5.6],[5,4,-5.6],[-5,4,-5.6]],'#1b2b40');
for(let row=0;row<4;row++){
 let y=-.12+row*.42,z=-5.42-row*.025;
 line([-5,y,z],[5,y,z],'#465b70',2);
 for(let k=0;k<32;k++){
   let x=-4.9+k*.31;
   poly([[x,y+.04,z+.01],[x+.23,y+.04,z+.01],[x+.23,y+.23,z+.01],[x,y+.23,z+.01]],(k+row)%4===0?'#367c84':'#30485d');
 }
}
for(let x=-5;x<=5;x+=.5){line([x,-1.115,-5.6],[x,-1.115,5],'#e8a0a022');line([x,-1.1,-5.58],[x,3.8,-5.58],'#42566a55')}
for(let z=-5;z<=5;z+=.5)line([-5,-1.115,z],[5,-1.115,z],'#e8a0a022');
for(let x of [-2.7,2.7])line([x,-1.105,-4.3],[x,-1.105,4.3],'#ffd6c18a',1.5);
for(let z of [-4.3,4.3])line([-2.7,-1.105,z],[2.7,-1.105,z],'#ffd6c18a',1.5);
for(let i=0;i<5;i++){
 let x=-4.5+i*1.8;
 poly([[x,-1.1,-4.7],[x+1.72,-1.1,-4.7],[x+1.72,-.42,-4.7],[x,-.42,-4.7]],i%2?'#163e58':'#14546a','#427788',1);
 line([x,-.42,-4.7],[x+1.72,-.42,-4.7],'#5ce1c2',2);
 let a=project(x+.15,-.55,-4.68),b=project(x+1.55,-.55,-4.68),c=project(x+.15,-.9,-4.68);
 ctx.save();ctx.transform((b[0]-a[0])/140,(b[1]-a[1])/140,(c[0]-a[0])/35,(c[1]-a[1])/35,a[0],a[1]);ctx.fillStyle='#a8e8e0';ctx.font='bold 18px Arial';ctx.fillText('TABLE RALLY',0,22);ctx.restore();
}
worldView=false;
const near=mode==='online'?sideIndex:0;
const far=1-near,fp=game.players[far],fs=far===0?1:-1,b=game.ball;
const ballVisible=b&&b.y>-.5;
const behindFar=ballVisible&&project(b.x,b.y,b.z)[2]>project(fp.x-fs*.35,0,fp.z+fs*.86)[2];
if(behindFar&&!playerModel)drawBall();
renderPlayer(fp,far,behindFar?b:null);
drawContact(ctx,project,fp,far);
poly([[-1.35,-1.15,-2.5],[1.4,-1.15,-2.5],[1.55,-1.15,2.5],[-1.35,-1.15,2.5]],'#0b17224d');
let metal=['#152b38','#0d202b','#385465'];for(let z of [-1.55,1.35])for(let x of [-.78,.64])box(x,-1.12,z,.14,1.05,.16,metal);
for(let z of [-1.55,1.35])box(-.78,-.92,z,1.56,.09,.13,metal);
box(-1,-.13,-2,2,.13,4,['#103e50','#103445','#1a655e']);
let table=ctx.createLinearGradient(W*.2,H*.22,W*.8,H*.85);table.addColorStop(0,'#2778af');table.addColorStop(.55,'#1b6098');table.addColorStop(1,'#164777');
poly([[-1,.004,-2],[1,.004,-2],[1,.004,2],[-1,.004,2]],table);
let white='#d0f4e8';for(let x of [-.976,.976])line([x,.009,-1.98],[x,.009,1.98],white,2);for(let z of [-1.976,1.976])line([-.98,.009,z],[.98,.009,z],white,2);line([0,.01,-1.98],[0,.01,1.98],'#bce8d9',1.3);
drawAim();
for(let z of [-.015,.015])line([-1.07,.01,z],[1.07,.01,z],'#112f37',3);
for(let i=0;i<=32;i++){let x=-1.04+i*2.08/32;line([x,0,0],[x,.22,0],'#a8c5c5a0',.8)}
for(let y=.025;y<.22;y+=.03)line([-1.04,y,0],[1.04,y,0],'#b1cccc80',.8);
line([-1.06,.22,0],[1.06,.22,0],'#e0e9dd',2.4);for(let x of [-1.06,1.06])line([x,-.09,0],[x,.24,0],'#273e49',4);
if(!behindFar&&!playerModel)drawBall();
renderPlayer(game.players[near],near,ballVisible&&!behindFar?b:null);
drawContact(ctx,project,game.players[near],near);
}
export function renderGameForTest(){draw(performance.now())}
export function checkBallOcclusionForTest(){
 if(!playerModel||!W||!H)throw Error('Player renderer is not ready');
 const surface=document.createElement('canvas');surface.width=Math.round(W);surface.height=Math.round(H);
 const out=surface.getContext('2d',{willReadFrequently:true}),p=game.players[0];
 const view={cam,forward,right,up,scale,w:W,h:H,pixelW:surface.width,pixelH:surface.height,sign:1};
 const chest=[p.x-.351,.622,p.z+.62],eye=[cam[0]/1.113,cam[1],cam[2]];
 const along=t=>chest.map((v,i)=>v+(v-eye[i])*t);
 const read=ball=>{out.clearRect(0,0,W,H);playerModel.draw(p,0,view,out,ball);return out.getImageData(0,0,surface.width,surface.height).data};
 const base=read(null),behind=read(Object.fromEntries(['x','y','z'].map((k,i)=>[k,along(.2)[i]])));
 const front=read(Object.fromEntries(['x','y','z'].map((k,i)=>[k,along(-.15)[i]])));
 const [x,y]=project(...chest);
 function changed(a){let n=0;for(let yy=Math.round(y)-2;yy<=Math.round(y)+2;yy++)for(let xx=Math.round(x)-2;xx<=Math.round(x)+2;xx++){
  let i=(yy*surface.width+xx)*4;
  if(Math.abs(a[i]-base[i])+Math.abs(a[i+1]-base[i+1])+Math.abs(a[i+2]-base[i+2])+Math.abs(a[i+3]-base[i+3])>90)n++;
 }return n}
 return {behind:changed(behind),front:changed(front)};
}
function frame(now){let dt=Math.min(.05,(now-prev)/1000);prev=now;advanceSolo(dt);
if(session&&remoteReady&&now-sendAt>35){sendAt=now;let v=input();if(sideIndex===1){v.x*=-1;v.z*=-1;v.aim.x*=-1;v.aim.z*=-1}fetch('/api/input?'+new URLSearchParams(session),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(v)}).catch(()=>{})}
draw(now);requestAnimationFrame(frame)}
update();requestAnimationFrame(frame);
