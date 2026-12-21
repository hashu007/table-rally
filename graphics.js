// Canvas lighting and contact effects for the court renderer.
export function courtLight(ctx,project,w,h){
 const [x,y]=project(0,-1.11,0);
 const g=ctx.createRadialGradient(x,y,8,x,y,Math.max(w,h)*.58);
 g.addColorStop(0,'#f8caad24');g.addColorStop(.55,'#f0b4a00d');g.addColorStop(1,'#08132228');
 return g;
}
export function drawContact(ctx,project,p,side){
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
