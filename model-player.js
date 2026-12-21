const N=17;
function mul(a,b){
 const o=new Float32Array(16);
 for(let c=0;c<4;c++)for(let r=0;r<4;r++)for(let k=0;k<4;k++)o[c*4+r]+=a[k*4+r]*b[c*4+k];
 return o;
}
function pivot(j,x,y,z){
 let a=Math.cos(x),b=Math.sin(x),c=Math.cos(y),d=Math.sin(y),e=Math.cos(z),f=Math.sin(z);
 const rx=new Float32Array([1,0,0,0, 0,a,b,0, 0,-b,a,0, 0,0,0,1]);
 const ry=new Float32Array([c,0,-d,0, 0,1,0,0, d,0,c,0, 0,0,0,1]);
 const rz=new Float32Array([e,f,0,0, -f,e,0,0, 0,0,1,0, 0,0,0,1]);
 let m=mul(rz,mul(ry,rx));
 for(let r=0;r<3;r++)m[12+r]=j[r]-m[r]*j[0]-m[4+r]*j[1]-m[8+r]*j[2];
 return m;
}
function pose(rig,p,side){
 const walk=p.activity||0,step=(p.stride||0)*1.35,wave=Math.sin(step)*walk;
 const remaining=Math.min(1,(p.swingTime||0)/.22),phase=1-remaining;
 const profiles={
   slow:{turn:.48,arm:.48,finish:.22},
   flat:{turn:.85,arm:.84,finish:.38},
   power:{turn:1.35,arm:1.25,finish:.68}
 };
 const style=profiles[p.swingKind]||profiles.flat;
 const wind=remaining?Math.sin(Math.PI*Math.min(1,phase/.38)):0;
 const drive=remaining?Math.sin(Math.PI*phase):0;
 const finish=remaining?Math.sin(Math.PI*Math.max(0,(phase-.4)/.6)):0;
 const hand=(p.swingDir||1)*(side===0?1:-1);
 const backhand=hand<0?1:0;
 const lateral=Math.max(-1,Math.min(1,(p.lateral||0)/3.2));
 const advance=Math.max(-1,Math.min(1,(p.longitudinal||0)/2.7))*(side===0?1:-1);
 const idle=Math.sin(performance.now()*.0018+side)*.012;
 const reach=Math.max(-.7,Math.min(.7,(.575-(p.racketHeight??.575))/.65));
 const angles={
  pelvis:[0,wave*.045+hand*drive*style.turn*.10,lateral*.055],
  spine:[.06+walk*.035+drive*.035,hand*(drive*style.turn*.16-wind*style.turn*.09)+idle,-.025*walk+lateral*.09+(p.reach||0)*.65],
  chest:[0,hand*(drive*style.turn*.26-wind*style.turn*.12)+idle,0],
  neck:[0,(p.look||0)*.3-hand*drive*.07,0],head:[0,(p.look||0)*.7-hand*drive*.08,0],
  rightArm:[backhand*drive*.24,-.07+hand*(drive*style.arm-wind*.38+finish*style.finish)*(1-backhand*.30),reach+drive*style.finish*.22],
  rightForearm:[0,drive*style.arm*(.38+backhand*.22),backhand*drive*.15],rightHand:[0,drive*(backhand?-.12:.16),0],
  leftArm:[0,-hand*drive*style.turn*.22,0],leftForearm:[0,0,0],leftHand:[0,0,0],
  rightThigh:[-wave*.16+advance*.06,0,wave*.12+lateral*.06],rightShin:[0,0,-Math.max(0,wave)*.13],rightFoot:[0,0,Math.max(0,wave)*.08],
  leftThigh:[wave*.16+advance*.06,0,-wave*.12+lateral*.06],leftShin:[0,0,-Math.max(0,-wave)*.13],leftFoot:[0,0,Math.max(0,-wave)*.08]
 };
 let mats=[],out=new Float32Array(N*16);
 for(let i=0;i<N;i++){
   let b=rig[i],local=pivot(b.joint,...(angles[b.name]||[0,0,0]));
   mats[i]=b.parent<0?local:mul(mats[b.parent],local);out.set(mats[i],i*16);
 }
 return out;
}
const vs=`#version 300 es
precision highp float;
in vec3 aPosition; in vec3 aNormal; in vec2 aUV; in vec4 aJoint; in vec4 aWeight;
uniform mat4 uBones[17];
uniform vec3 uRoot,uCam,uForward,uRight,uUp,uProjection;
uniform float uSide,uView,uMirror;
out vec2 vUV; out vec3 vNormal; out vec3 vPos;
void main(){
 mat4 skin=uBones[int(aJoint.x)]*aWeight.x+uBones[int(aJoint.y)]*aWeight.y+
           uBones[int(aJoint.z)]*aWeight.z+uBones[int(aJoint.w)]*aWeight.w;
 vec3 p=(skin*vec4(aPosition,1.)).xyz;
 vec3 n=mat3(skin)*aNormal;
 vec3 world=uRoot+2.34*vec3(-uSide*p.z*uMirror,p.y,uSide*p.x);
 vNormal=normalize(vec3(-uSide*n.z*uMirror,n.y,uSide*n.x));vUV=aUV;
 vec3 v=vec3(world.x*uView*1.113,world.y,world.z*uView)-uCam;
 vPos=vec3(world.x*uView*1.113,world.y,world.z*uView);
 float depth=dot(v,uForward);
 gl_Position=vec4(dot(v,uRight)*uProjection.x,
                  dot(v,uUp)*uProjection.y+uProjection.z*depth,
                  depth*1.0002-.2,depth);
}`;
const fs=`#version 300 es
precision highp float;
uniform sampler2D uColor,uNormal;
uniform vec3 uCam;
in vec2 vUV;in vec3 vNormal;in vec3 vPos;out vec4 color;
void main(){
 vec3 base=texture(uColor,vUV).rgb;
 vec3 n=normalize(vNormal);
 vec3 dx=dFdx(vPos),dy=dFdy(vPos);
 vec2 tx=dFdx(vUV),ty=dFdy(vUV);
 vec3 t=dx*ty.y-dy*tx.y,b=-dx*ty.x+dy*tx.x;
 if(length(t)>.000001&&length(b)>.000001){
   float orient=sign(tx.x*ty.y-tx.y*ty.x);
   mat3 frame=mat3(normalize(t)*orient,normalize(b)*orient,n);
   n=normalize(frame*(texture(uNormal,vUV).xyz*2.-1.));
 }
 vec3 light=normalize(vec3(-.35,.85,.45));
 float diffuse=max(0.,dot(n,light));
 vec3 halfDir=normalize(light+normalize(uCam-vPos));
 float spec=pow(max(0.,dot(n,halfDir)),28.)*.055;
 color=vec4(base*(.53+.49*diffuse)+spec,1.);
}`;
const ballVS=`#version 300 es
precision highp float;
in vec3 aPoint;
uniform vec3 uBall,uCam,uForward,uRight,uUp,uProjection;
uniform float uView;
out vec3 vBallNormal;
void main(){
 vec3 p=uBall+aPoint*.036;
 vBallNormal=vec3(aPoint.x*uView,aPoint.y,aPoint.z*uView);
 vec3 v=vec3(p.x*uView*1.113,p.y,p.z*uView)-uCam;
 float depth=dot(v,uForward);
 gl_Position=vec4(dot(v,uRight)*uProjection.x,
                  dot(v,uUp)*uProjection.y+uProjection.z*depth,
                  depth*1.0002-.2,depth);
}`;
const ballFS=`#version 300 es
precision highp float;
in vec3 vBallNormal;
out vec4 color;
void main(){
 float light=max(0.,dot(normalize(vBallNormal),normalize(vec3(-.35,.85,.45))));
 color=vec4(mix(vec3(.72,.61,.45),vec3(1.,.98,.90),light),1.);
}`;
function shader(gl,type,src){
 let s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);
 if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;
}
export async function loadPlayerModel(){
 const [data,weights,rig]=await Promise.all([
   fetch('/player.glb').then(r=>{if(!r.ok)throw Error('Model unavailable');return r.arrayBuffer()}),
   fetch('/rig-weights.bin').then(r=>r.arrayBuffer()),
   fetch('/rig.json').then(r=>r.json())
 ]);
 const dv=new DataView(data),len=dv.getUint32(12,true);
 const g=JSON.parse(new TextDecoder().decode(new Uint8Array(data,20,len))),bin=20+len+8;
 const canvas=document.createElement('canvas');
 const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,premultipliedAlpha:false,preserveDrawingBuffer:true});
 if(!gl)throw Error('WebGL 2 unavailable');
 let prog=gl.createProgram();gl.attachShader(prog,shader(gl,gl.VERTEX_SHADER,vs));gl.attachShader(prog,shader(gl,gl.FRAGMENT_SHADER,fs));gl.linkProgram(prog);
 if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));
 gl.useProgram(prog);
 const vao=gl.createVertexArray();gl.bindVertexArray(vao);
 function bytes(view){return bin+(view.byteOffset||0)}
 function attr(name,buf,size,type,normalized=false,stride=0,offset=0){
   let b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,buf,gl.STATIC_DRAW);
   let loc=gl.getAttribLocation(prog,name);gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,size,type,normalized,stride,offset);
 }
 function accessorAttr(name,i,size){
   let a=g.accessors[i],v=g.bufferViews[a.bufferView];
   attr(name,new Uint8Array(data,bytes(v),v.byteLength),size,gl.FLOAT,false,v.byteStride||0,a.byteOffset||0);
 }
 accessorAttr('aPosition',0,3);accessorAttr('aNormal',1,3);accessorAttr('aUV',2,2);
 let count=g.accessors[0].count;
 attr('aJoint',new Uint8Array(weights,0,count*4),4,gl.UNSIGNED_BYTE);
 attr('aWeight',new Uint8Array(weights,count*4,count*4),4,gl.UNSIGNED_BYTE,true);
 let ia=g.accessors[3],iv=g.bufferViews[ia.bufferView],ib=gl.createBuffer();
 gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint8Array(data,bytes(iv),iv.byteLength),gl.STATIC_DRAW);
 async function texture(index,unit){
   let image=g.images[g.textures[index].source],bv=g.bufferViews[image.bufferView];
   let bmp=await createImageBitmap(new Blob([new Uint8Array(data,bytes(bv),bv.byteLength)],{type:image.mimeType}));
   gl.activeTexture(gl.TEXTURE0+unit);let tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,bmp);
   gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);bmp.close();
 }
 await texture(g.materials[0].pbrMetallicRoughness.baseColorTexture.index,0);
 await texture(g.materials[0].normalTexture.index,1);
 let loc={};for(let k of ['uBones[0]','uRoot','uCam','uForward','uRight','uUp','uProjection','uSide','uView','uMirror','uColor','uNormal'])loc[k]=gl.getUniformLocation(prog,k);
 gl.uniform1i(loc.uColor,0);gl.uniform1i(loc.uNormal,1);
 // Render the ball and player into the same depth buffer.
 let ballProg=gl.createProgram();
 gl.attachShader(ballProg,shader(gl,gl.VERTEX_SHADER,ballVS));
 gl.attachShader(ballProg,shader(gl,gl.FRAGMENT_SHADER,ballFS));gl.linkProgram(ballProg);
 if(!gl.getProgramParameter(ballProg,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(ballProg));
 let sphere=[];
 const point=(a,b)=>[Math.sin(a)*Math.cos(b),Math.cos(a),Math.sin(a)*Math.sin(b)];
 for(let j=0;j<12;j++)for(let k=0;k<20;k++){
   let a=j*Math.PI/12,A=(j+1)*Math.PI/12,b=k*Math.PI/10,B=(k+1)*Math.PI/10;
   sphere.push(...point(a,b),...point(A,b),...point(A,B),...point(a,b),...point(A,B),...point(a,B));
 }
 let ballVao=gl.createVertexArray(),ballBuf=gl.createBuffer();
 gl.bindVertexArray(ballVao);gl.bindBuffer(gl.ARRAY_BUFFER,ballBuf);
 gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(sphere),gl.STATIC_DRAW);
 let ballAttr=gl.getAttribLocation(ballProg,'aPoint');
 gl.enableVertexAttribArray(ballAttr);gl.vertexAttribPointer(ballAttr,3,gl.FLOAT,false,0,0);
 let bl={};for(let k of ['uBall','uCam','uForward','uRight','uUp','uProjection','uView'])bl[k]=gl.getUniformLocation(ballProg,k);
 return {draw(p,side,view,dest,ball=null){
   if(gl.isContextLost())return false;
   if(canvas.width!==view.pixelW||canvas.height!==view.pixelH){canvas.width=view.pixelW;canvas.height=view.pixelH}
   gl.viewport(0,0,canvas.width,canvas.height);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
   gl.enable(gl.DEPTH_TEST);gl.depthMask(true);gl.depthFunc(gl.LESS);
   if(ball){
     gl.useProgram(ballProg);gl.bindVertexArray(ballVao);
     gl.uniform3f(bl.uBall,ball.x,ball.y,ball.z);
     gl.uniform3fv(bl.uCam,view.cam);gl.uniform3fv(bl.uForward,view.forward);
     gl.uniform3fv(bl.uRight,view.right);gl.uniform3fv(bl.uUp,view.up);
     gl.uniform3f(bl.uProjection,2*view.scale/view.w,2*view.scale/view.h,1-2*.54);
     gl.uniform1f(bl.uView,view.sign);
     gl.drawArrays(gl.TRIANGLES,0,sphere.length/3);
   }
   gl.useProgram(prog);gl.bindVertexArray(vao);
   let s=side===0?1:-1,scale=2.34;
   const mirror=p.leftHand?-1:1;
   gl.uniform3f(loc.uRoot,p.x+s*scale*(-.15)*mirror,-1.11,p.z-s*scale*(-.22));
   gl.uniform3fv(loc.uCam,view.cam);gl.uniform3fv(loc.uForward,view.forward);
   gl.uniform3fv(loc.uRight,view.right);gl.uniform3fv(loc.uUp,view.up);
   gl.uniform3f(loc.uProjection,2*view.scale/view.w,2*view.scale/view.h,1-2*.54);
   gl.uniform1f(loc.uSide,s);gl.uniform1f(loc.uView,view.sign);gl.uniform1f(loc.uMirror,mirror);
   gl.uniformMatrix4fv(loc['uBones[0]'],false,pose(rig,p,side));
   gl.drawElements(gl.TRIANGLES,ia.count,gl.UNSIGNED_INT,ia.byteOffset||0);
   dest.drawImage(canvas,0,0,view.w,view.h);return true;
 }};
}
