const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const GRAVITY=14.31, BALL_RADIUS=.0292, NET_HEIGHT=.2226;
export const SHOTS={
 flat:{name:'Flat drive',speed:7.2,depth:1.3,top:0,side:0,description:'Direct, balanced drive'},
 top:{name:'Topspin',speed:6.8,depth:1.45,top:1,side:0,description:'Dips quickly, kicks forward'},
 back:{name:'Backspin',speed:4.8,depth:1.05,top:-1,side:0,description:'Floats and checks on the bounce'},
 side:{name:'Sidespin',speed:6.2,depth:1.25,top:0,side:1,description:'Curves sideways in flight'},
 power:{name:'Power shot',speed:10.2,depth:1.45,top:.45,side:0,description:'Fast, deep attacking shot'},
 slow:{name:'Slow shot',speed:3.8,depth:.95,top:0,side:0,description:'Gentle return with extra time'},
 lob:{name:'Lob',speed:4.6,depth:1.65,top:.4,side:0,description:'High arc to the far end'},
 drop:{name:'Drop shot',speed:3.1,depth:.32,top:-.8,side:0,description:'Short, soft return near the net'},
 block:{name:'Block',speed:5.5,depth:1.1,top:0,side:0,description:'Compact defensive return'},
 smash:{name:'Smash',speed:12,depth:1.65,top:.7,side:0,description:'Maximum pace on a high ball'}
};
export function shotType(value){return Object.hasOwn(SHOTS,value)?value:'flat'}
export function createGame(){return {
 players:[{x:0,z:2.22,stride:0,swingTime:0},{x:0,z:-2.22,stride:0,swingTime:0}],
 ball:{x:0,y:.2,z:2.25,vx:0,vy:0,vz:0},score:[0,0],server:0,phase:'ready',
 timer:0,last:0,expected:1,bounces:0,winner:-1,hit:0,stage:'idle',netTouched:false,notice:'',
 elapsed:0,expedite:false,receiverReturns:0
}}
export function serve(g,side=g.server){
 g.server=side;g.last=side;g.expected=1-side;g.bounces=0;g.phase='serve';g.timer=.65;
 g.winner=-1;g.stage='palm';g.netTouched=false;g.notice='Service';g.receiverReturns=0;
 let p=g.players[side],sign=side===0?1:-1;p.z=sign*2.28;
 g.ball={x:p.x,y:.18,z:sign*2.31,vx:0,vy:0,vz:0,top:0,side:0};
}
function point(g,side,reason){
 g.score[side]++;g.winner=side;g.phase='point';g.timer=1.6;g.notice=reason;
 const total=g.score[0]+g.score[1];
 if(g.expedite)g.server=1-g.server;
 else if(g.elapsed>=600&&Math.min(...g.score)<9){g.expedite=true;g.server=1-g.server;g.notice+=' · Expedite system'}
 else g.server=total<20?Math.floor(total/2)%2:(total-20)%2;
 if(g.score[side]>=11&&g.score[side]-g.score[1-side]>=2){g.phase='over';g.timer=0}
}
function replay(g){g.phase='let';g.timer=1.25;g.notice='Let · replay serve'}
function returnShot(b,p,side,type,aim){
 const shot=SHOTS[shotType(type)],dir=side===0?-1:1;
 const targetX=Number.isFinite(aim?.x)?clamp(aim.x,-.93,.93):clamp(-p.x*.72,-.82,.82);
 let depth=Number.isFinite(aim?.z)?clamp(aim.z*dir,.12,1.9):shot.depth;
 // Attacking shots need room beyond the net to retain their pace.
 if(type==='power')depth=Math.max(depth,1.4);
 if(type==='smash')depth=Math.max(depth,1.55);
 const dist=Math.abs(b.z)+depth;
 let speed=type==='smash'&&b.y<.48?7.8:shot.speed,vy=0;
 for(let i=0;i<50;i++){
   const t=dist/speed,netT=Math.abs(b.z)/speed;
   vy=(BALL_RADIUS-b.y+.5*GRAVITY*t*t)/t;
   if(b.y+vy*netT-.5*GRAVITY*netT*netT>=NET_HEIGHT+BALL_RADIUS+.025||speed<=1.1)break;
   speed*=.96;
 }
 b.vz=dir*speed;b.vy=vy;b.vx=(targetX-b.x)/(dist/speed);
 b.top=shot.top;b.side=shot.side*(p.x<0?-1:1);
 // Correct the launch velocity for drag and spin so the return still lands on target.
 const duration=dist/speed,dt=duration/48,start=[b.x,b.y,b.z],target=[targetX,BALL_RADIUS,dir*depth];
 for(let iteration=0;iteration<5;iteration++){
   let [x,y,z]=start,vx=b.vx,vy=b.vy,vz=b.vz,top=b.top,sideSpin=b.side;
   for(let i=0;i<48;i++){
     const drag=.012*Math.hypot(vx,vy,vz);
     vx-=vx*drag*dt;vz-=vz*drag*dt;vy-=vy*drag*dt;
     top*=Math.exp(-.25*dt);sideSpin*=Math.exp(-.25*dt);
     vx+=sideSpin*1.4*dt;vy+=(-GRAVITY-top*1.1)*dt;
     x+=vx*dt;y+=vy*dt;z+=vz*dt;
   }
   b.vx+=(target[0]-x)/duration;b.vy+=(target[1]-y)/duration;b.vz+=(target[2]-z)/duration;
 }
}
// Test the entire movement segment against the racket's reachable volume.
function reachesRacket(a,b,p){
 const center=[p.x+(p.reach||0),p.racketHeight??.575,p.z],radius=[.50,.55,.61];
 const start=a.map((v,i)=>(v-center[i])/radius[i]);
 const delta=b.map((v,i)=>(v-a[i])/radius[i]);
 const aa=delta.reduce((s,v)=>s+v*v,0);
 const bb=start.reduce((s,v,i)=>s+v*delta[i],0);
 const cc=start.reduce((s,v)=>s+v*v,0)-1;
 if(cc<=0)return 0;
 const disc=bb*bb-aa*cc;
 if(aa===0||disc<0)return null;
 const t=(-bb-Math.sqrt(disc))/aa;
 return t>=0&&t<=1?t:null;
}
function tick(g,dt,inputs){
 if(g.phase==='serve'||g.phase==='rally'||g.phase==='point')g.elapsed+=dt;
 for(let i=0;i<2;i++){
   const p=g.players[i],v=inputs[i]||{},ox=p.x,oz=p.z;
   if(p.contact){p.contact.life-=dt;if(p.contact.life<=0)p.contact=null}
   if((g.phase!=='serve'||i!==g.server)&&g.phase!=='let'){
     p.x=clamp(p.x+clamp(v.x||0,-1,1)*dt*3.2,-1.18,1.18);
     p.z=clamp(p.z+clamp(v.z||0,-1,1)*dt*2.7,i===0?1.3:-2.7,i===0?2.7:-1.3);
   }
   p.stride+=Math.hypot(p.x-ox,p.z-oz)*10;
   const moving=Math.hypot(p.x-ox,p.z-oz)>1e-7?1:0;
   p.lateral=(p.lateral||0)+(((p.x-ox)/dt)-(p.lateral||0))*(1-Math.exp(-dt*14));
   p.longitudinal=(p.longitudinal||0)+(((p.z-oz)/dt)-(p.longitudinal||0))*(1-Math.exp(-dt*14));
   p.activity=(p.activity||0)+(moving-(p.activity||0))*(1-Math.exp(-dt*12));
   const sign=i===0?1:-1;
   const look=clamp(Math.atan2(-sign*(g.ball.x-p.x),Math.max(.5,Math.abs(g.ball.z-p.z))),-.5,.5);
   p.look=(p.look||0)+(look-(p.look||0))*(1-Math.exp(-dt*7));
   const tracking=g.phase==='rally'&&g.expected===i&&g.ball.z*sign>0;
   const reach=tracking?clamp((g.ball.x-p.x)*.3,-.12,.12):0;
   p.reach=(p.reach||0)+(reach-(p.reach||0))*(1-Math.exp(-dt*16));
   const time=tracking&&g.ball.vz*sign>0?clamp((p.z-g.ball.z)/g.ball.vz,0,.22):0;
   const height=tracking?clamp(g.ball.y+g.ball.vy*time-.5*GRAVITY*time*time,.16,1.05):.575;
   p.racketHeight=(p.racketHeight??.575)+(height-(p.racketHeight??.575))*(1-Math.exp(-dt*18));
   p.swingTime=Math.max(0,(p.swingTime||0)-dt);
   if(v.leftHand!==undefined)p.leftHand=!!v.leftHand;
   if(v.swing&&p.swingTime===0){
     p.swingKind=shotType(v.shot);p.swingTime=.22;
     p.swingDir=(Math.sign((g.ball.x-p.x)*sign)||1)*(p.leftHand?-1:1);
   }
   // Keep a short swing window to account for frame timing and network delay.
   p.swingBuffer=v.swing ? .22 : Math.max(0,(p.swingBuffer||0)-dt);
 }
 if(g.phase==='ready'||g.phase==='over')return;
 if(g.phase==='point'||g.phase==='let'){g.timer-=dt;if(g.timer<=0)serve(g);return}
 if(g.phase==='serve'){
   const p=g.players[g.server],sign=g.server===0?1:-1,b=g.ball;
   if(g.stage==='palm'){
     g.timer-=dt;b.x=p.x;b.z=sign*2.31;b.y=.18;
     if(g.timer<=0){g.stage='toss';g.timer=2*Math.sqrt(2*.30/GRAVITY);b.vy=GRAVITY*g.timer/2}
     return
   }
   g.timer-=dt;b.y+=b.vy*dt-.5*GRAVITY*dt*dt;b.vy-=GRAVITY*dt;
   if(g.timer>0)return;
   // Strike the falling, spin-free toss behind the end line.
   b.y=.18;b.vy=0;b.vz=-sign*4.1;b.vx=-p.x*.55;
   const t=(2.31-.65)/4.1;
   b.vy=(BALL_RADIUS-b.y+.5*GRAVITY*t*t)/t;
   b.top=0;b.side=0;g.phase='rally';g.stage='serveOwn';g.bounces=0;
   p.swingTime=.22;g.notice='';return
 }
 const b=g.ball,oz=b.z,oy=b.y,ox=b.x;
 // Air resistance acts opposite the ball's velocity. Spin decays in flight.
 const drag=.012*Math.hypot(b.vx,b.vy,b.vz);
 b.vx-=b.vx*drag*dt;b.vz-=b.vz*drag*dt;b.vy-=b.vy*drag*dt;
 b.top=(b.top||0)*Math.exp(-.25*dt);b.side=(b.side||0)*Math.exp(-.25*dt);
 b.vx+=(b.side||0)*1.4*dt;
 b.vy+=(-GRAVITY-(b.top||0)*1.1)*dt;
 b.x+=b.vx*dt;b.z+=b.vz*dt;b.y+=b.vy*dt;
 // Interpolate at the net plane to avoid tunnelling at high speed.
 if(oz*b.z<=0&&oz!==b.z){
   const f=oz/(oz-b.z),ny=oy+(b.y-oy)*f,nx=ox+(b.x-ox)*f;
   if(Math.abs(nx)<=1.08&&ny-BALL_RADIUS<NET_HEIGHT&&ny+BALL_RADIUS>0){
     g.netTouched=true;
     if(ny>NET_HEIGHT-.045){
       b.z=Math.sign(b.vz)*BALL_RADIUS;b.vz*=.62;b.vy=Math.abs(b.vy)*.35+.35;
     }else{
       b.z=Math.sign(oz)*BALL_RADIUS;b.vz*=-.24;b.vy*=.45;b.vx*=.65;
     }
   }
 }
 if(b.vy<0&&oy>=BALL_RADIUS&&b.y<=BALL_RADIUS){
   const f=(oy-BALL_RADIUS)/(oy-b.y),x=ox+(b.x-ox)*f,z=oz+(b.z-oz)*f;
   if(Math.abs(x)<=1&&Math.abs(z)<=2){
     b.y=BALL_RADIUS;b.vy=Math.abs(b.vy)*(.88-(b.top||0)*.055);
     b.vz*=1+(b.top||0)*.11;b.vx+=(b.side||0)*.35;
     const half=z>=0?0:1;
     if(g.stage==='serveOwn'){
       if(half!==g.server){point(g,1-g.server,'Fault · serve missed own court');return}
       g.stage='serveReceive';return
     }
     if(g.stage==='serveReceive'){
       if(half!==g.expected){point(g,1-g.server,'Fault · serve missed receiver');return}
       if(g.netTouched){replay(g);return}
       g.stage='return';g.bounces=1;
     }else{
       if(half!==g.expected){point(g,g.expected,'Fault · wrong side');return}
       g.bounces++;
       if(g.bounces>1){point(g,g.last,'Double bounce');return}
       if(g.expedite&&g.last!==g.server){
         g.receiverReturns++;
         if(g.receiverReturns>=13){point(g,g.last,'Expedite · 13 returns');return}
       }
     }
   }else if(g.bounces===0&&g.stage!=='serveOwn'){
     point(g,g.expected,'Out');return
   }
 }
 const side=b.z>=0?0:1,p=g.players[side],inp=inputs[side]||{};
 const dz=Math.abs(b.z-p.z),dx=Math.abs(b.x-p.x);
 // A pre-bounce fault requires contact with the racket plane, not just a swing nearby.
 if(side===g.expected&&inp.swing&&g.bounces===0&&dz<.07&&dx<.27&&b.y>.25&&b.y<.90){
   point(g,g.last,'Volley · ball must bounce');return
 }
 // Allow the racket's swept reach and a buffered swing after a legal bounce.
 const contactT=side===g.expected&&p.swingBuffer>0&&g.bounces===1&&g.stage==='return'
   ?reachesRacket([ox,oy,oz],[b.x,b.y,b.z],p):null;
 if(contactT!==null){
   b.x=ox+(b.x-ox)*contactT;b.y=oy+(b.y-oy)*contactT;b.z=oz+(b.z-oz)*contactT;
   returnShot(b,p,side,inp.shot,inp.aim);g.lastShot=shotType(inp.shot);
   g.last=side;g.expected=1-side;g.bounces=0;g.netTouched=false;g.hit++;p.swingTime=.11;p.swingBuffer=0;p.swingKind=shotType(inp.shot);
   p.swingDir=(Math.sign((b.x-p.x)*(side===0?1:-1))||1)*(p.leftHand?-1:1);
   p.contact={x:b.x,y:b.y,z:b.z,life:.035};
 }
 // A missed first bounce, or a ball the receiver can no longer reach.
 if(b.y<-.65||Math.abs(b.z)>3.25||Math.abs(b.x)>2.1){
   if(g.stage==='serveOwn'||g.stage==='serveReceive')point(g,1-g.server,'Service fault');
   else point(g,g.bounces?g.last:g.expected,'Rally over');
 }
}
export function step(g,dt,inputs=[]){
 const n=Math.max(1,Math.ceil(dt*240)),h=dt/n;
 for(let i=0;i<n;i++)tick(g,h,inputs);
}
