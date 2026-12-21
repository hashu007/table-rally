export function drawPlayer(p,side,project,poly,line,game){
 const s=side===0?1:-1, x=p.x, z=s*Math.max(2.32,Math.abs(p.z)+.53);
 const swing=Math.sin(Math.PI*Math.min(1,(p.swingTime||0)/.22));
 const stride=Math.sin(p.stride||0)*.12;
 const skin=side===0?'#b87952':'#e1a77c',shirt=side===0?'#16bdab':'#ef754c',trim=side===0?'#a6ffdf':'#ffe1a2',shorts=side===0?'#163958':'#383052';
 const faces=[];
 const vec=(a,b)=>a.map((v,i)=>v-b[i]);
 const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 const norm=a=>{let n=Math.hypot(...a)||1;return a.map(v=>v/n)};
 function face(points,color){
   const n=norm(cross(vec(points[1],points[0]),vec(points[2],points[0])));
   const light=.59+.41*Math.abs(n[0]*-.35+n[1]*.8+n[2]*.47);
   let c=parseInt(color.slice(1),16),shade='#'+[c>>16,(c>>8)&255,c&255].map(v=>Math.round(Math.min(255,v*light)).toString(16).padStart(2,'0')).join('');
   faces.push({points,shade,depth:points.reduce((a,q)=>a+project(...q)[2],0)/points.length});
 }
 function egg(c,r,color,rows=7,cols=12){
   const at=(a,b)=>[c[0]+r[0]*Math.sin(a)*Math.cos(b),c[1]+r[1]*Math.cos(a),c[2]+r[2]*Math.sin(a)*Math.sin(b)];
   for(let j=0;j<rows;j++)for(let k=0;k<cols;k++){
     let a=j*Math.PI/rows,A=(j+1)*Math.PI/rows,b=k*2*Math.PI/cols,B=(k+1)*2*Math.PI/cols;
     face([at(a,b),at(A,b),at(A,B),at(a,B)],color)
   }
 }
 function limb(a,b,r1,r2,color){
   let d=norm(vec(b,a)),u=norm(cross(d,Math.abs(d[1])>.9?[1,0,0]:[0,1,0])),v=cross(d,u);
   const at=(c,r,t)=>c.map((n,i)=>n+r*(u[i]*Math.cos(t)+v[i]*Math.sin(t)));
   for(let k=0;k<14;k++){let t=k*Math.PI/7,T=(k+1)*Math.PI/7;face([at(a,r1,t),at(b,r2,t),at(b,r2,T),at(a,r1,T)],color)}
 }
 // Elliptical sections give the torso, jaw and clothing a shaped silhouette.
 function loft(rings,color,segments=20){
   const at=(r,t)=>{
     let dx=Math.cos(t)*r[1],dz=Math.sin(t)*r[2],turn=(r[0]>.2&&r[0]<.72)?(p.swingDir||s)*swing*.27:0;
     return [x+(r[3]||0)+dx*Math.cos(turn)-dz*Math.sin(turn),r[0],z+s*(r[4]||0)+dx*Math.sin(turn)+dz*Math.cos(turn)];
   };
   for(let j=1;j<rings.length;j++)for(let k=0;k<segments;k++){
     let a=k*Math.PI*2/segments,b=(k+1)*Math.PI*2/segments;
     face([at(rings[j-1],a),at(rings[j],a),at(rings[j],b),at(rings[j-1],b)],color);
   }
 }
 // Soft floor shadow
 let shadow=[];for(let i=0;i<32;i++){let t=i*Math.PI/16;shadow.push([x+Math.cos(t)*.47,-1.105,z+Math.sin(t)*.33])}poly(shadow,'#07132165');
 for(let k of [-1,1]){
   let hip=[x+k*.13,-.12,z],knee=[x+k*.22,-.61,z+s*(k*stride-.1)],ankle=[x+k*.26,-1.02,z+s*k*stride];
   limb(hip,knee,.14,.105,shorts);egg(knee,[.095,.1,.095],skin,5,9);
   limb([hip[0]+k*.11,hip[1]-.02,hip[2]],[knee[0]+k*.09,knee[1]+.1,knee[2]],.018,.013,trim);
   limb(knee,ankle,.087,.06,skin);
   limb([ankle[0],-.86,ankle[2]],ankle,.075,.071,'#dbe9e8');
   limb([ankle[0],-.87,ankle[2]],[ankle[0],-.89,ankle[2]],.077,.077,trim);
   egg([ankle[0],-1.084,ankle[2]-s*.075],[.108,.034,.195],'#304253',5,12);
   egg([ankle[0],-1.035,ankle[2]-s*.075],[.103,.072,.187],'#edf5ef',7,14);
   for(let j=0;j<3;j++)limb([ankle[0]-.056,-.973,ankle[2]-s*(.04+j*.032)],[ankle[0]+.056,-.973,ankle[2]-s*(.04+j*.032)],.009,.009,'#799ba6');
 }
 loft([[-.28,.21,.14],[-.13,.235,.16],[.02,.21,.14]],shorts);
 loft([[-.035,.214,.145],[.11,.205,.14],[.36,.25,.16,0,-.025*swing],[.57,.29,.155,0,-.04*swing],[.67,.23,.13,0,-.04*swing],[.71,.10,.09]],shirt);
 loft([[-.035,.218,.148],[.01,.215,.145]],trim);
 loft([[.674,.115,.10],[.707,.102,.092]],trim);
 limb([x,.67,z],[x,.85,z-s*.04],.084,.078,skin);
 loft([[.82,.078,.095,0,-.075],[.87,.119,.128,0,-.064],[.97,.154,.153,0,-.054],[1.08,.163,.158,0,-.045],[1.18,.155,.15,0,-.034],[1.245,.10,.10,0,-.02]],skin,24);
 // Hair follows the scalp and drops behind the ears.
 const hairAt=(t,a)=>{
   let end=1.46+.43*Math.sin(t)*s,ang=a*end;
   return [x+.17*Math.sin(ang)*Math.cos(t),1.075+.194*Math.cos(ang),z-s*.043+.169*Math.sin(ang)*Math.sin(t)];
 };
 for(let j=0;j<9;j++)for(let k=0;k<24;k++){
   let a=k*Math.PI/12,b=(k+1)*Math.PI/12;
   face([hairAt(a,j/9),hairAt(a,(j+1)/9),hairAt(b,(j+1)/9),hairAt(b,j/9)],k%5===0?'#342a2a':'#29232b');
 }
 egg([x,1.035,z-s*.204],[.035,.063,.047],skin,7,12);
 for(let k of [-1,1]){
   egg([x+k*.066,1.073,z-s*.19],[.037,.017,.015],'#e4c5ad',5,10);
   egg([x+k*.066,1.073,z-s*.202],[.016,.016,.012],'#302725',5,9);
   limb([x+k*.035,1.104,z-s*.198],[x+k*.101,1.109,z-s*.18],.012,.008,'#372a28');
   egg([x+k*.162,1.025,z-s*.025],[.03,.052,.036],skin,6,10);
   egg([x+k*.181,1.025,z-s*.03],[.012,.026,.018],'#a76d52',5,8);
 }
 limb([x-.04,.972,z-s*.18],[x+.04,.972,z-s*.18],.008,.008,'#925e50');
 // Headband
 limb([x,1.115,z-s*.025],[x,1.15,z-s*.025],.176,.177,trim);
 const serving=game?.phase==='serve'&&game.server===side;
 const swingDir=p.swingDir||s;
 let shoulder=[x+s*.22,.59,z],hand=[x+s*(.03+(serving?.25:0))+swingDir*.29*swing,.34+.12*swing,p.z-s*.17*swing];
 let elbow=[x+s*(.36+.08*swing),.32+.05*swing,z-s*.19];
 let sleeve=[shoulder[0]*.42+elbow[0]*.58,shoulder[1]*.42+elbow[1]*.58,shoulder[2]*.42+elbow[2]*.58];
 limb(shoulder,sleeve,.115,.096,shirt);limb(sleeve,elbow,.087,.073,skin);
 egg(elbow,[.074,.074,.074],skin,6,10);
 limb(elbow,hand,.076,.05,skin);egg(hand,[.065,.071,.055],skin,6,10);
 for(let j=0;j<4;j++){
   let fx=hand[0]+s*(j-1.5)*.022;
   limb([fx,hand[1]-.015,hand[2]-s*.03],[fx,hand[1]-.075,hand[2]-s*.046],.014,.011,skin);
 }
 limb([hand[0]-s*.055,hand[1]+.015,hand[2]],[hand[0]-s*.03,hand[1]-.025,hand[2]-s*.055],.022,.016,skin);
 let sh2=[x-s*.22,.59,z],el2=[x-s*.38,.3,z+s*.03],ha2=[x-s*(.4+.09*swing),.12,z-s*.16];
 if(serving&&game.stage==='palm'){el2=[x-s*.3,.26,z-s*.25];ha2=[x,.15,s*2.31]}
 if(serving&&game.stage==='toss'){ha2=[x-s*.42,.02,z-s*.02]}
 limb(sh2,el2,.11,.078,shirt);limb(el2,ha2,.078,.055,skin);egg(ha2,[.067,.077,.06],skin,5,8);
 // Racket handle and two rubber faces
 let rx=hand[0],ry=hand[1]+.15,rz=hand[2]-s*.035;
 limb(hand,[rx,ry,rz],.04,.038,'#d59b5c');
 egg([rx,ry+.09,rz],[.19,.20,.035],'#dca56d',9,18);
 egg([rx,ry+.09,rz-s*.025],[.174,.18,.025],side===0?'#e45040':'#272b39',9,18);
 faces.sort((a,b)=>b.depth-a.depth);
 for(const f of faces)poly(f.points,f.shade);
}
