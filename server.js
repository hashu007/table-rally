import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import {createGame,step,serve,shotType} from './physics.js';
const rooms=new Map();
const token=()=>randomBytes(12).toString('hex');
function room(code){return {code,game:createGame(),players:[],updated:Date.now()}}
function send(res,obj){res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(obj))}
function body(req){return new Promise((resolve,reject)=>{let s='';req.on('data',c=>{s+=c;if(s.length>2048){reject(Error('too large'));req.destroy()}});req.on('end',()=>{try{resolve(JSON.parse(s||'{}'))}catch{reject(Error('invalid'))}})})}
const server=http.createServer(async(req,res)=>{
try{
const u=new URL(req.url,'http://localhost');
if(req.method==='POST'&&u.pathname==='/api/join'){
 const b=await body(req);let r;
 if(b.code){r=rooms.get(String(b.code).toUpperCase());if(!r||r.players.length>=2){res.writeHead(400);res.end(JSON.stringify({error:'Room unavailable'}));return}}
 else{let code;do{code=randomBytes(3).toString('hex').slice(0,5).toUpperCase()}while(rooms.has(code));r=room(code);rooms.set(code,r)}
 const p={id:token(),input:{},stream:null,seen:Date.now()};r.players.push(p);r.updated=Date.now();
 if(r.players.length===2)serve(r.game,0);
 return send(res,{code:r.code,id:p.id,side:r.players.length-1});
}
if(u.pathname.startsWith('/api/')){
 const r=rooms.get(u.searchParams.get('code'));const p=r?.players.find(p=>p.id===u.searchParams.get('id'));
 if(!p){res.writeHead(404);res.end();return}
 p.seen=Date.now();
 if(u.pathname==='/api/events'&&req.method==='GET'){
 res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache','Connection':'keep-alive'});p.stream=res;res.write(': connected\n\n');req.on('close',()=>{if(p.stream===res)p.stream=null;p.seen=Date.now()});return
 }
 if(u.pathname==='/api/input'&&req.method==='POST'){const b=await body(req);p.input={x:Math.max(-1,Math.min(1,Number(b.x)||0)),z:Math.max(-1,Math.min(1,Number(b.z)||0)),leftHand:!!b.leftHand,swing:!!b.swing,shot:shotType(b.shot),aim:b.aim&&Number.isFinite(b.aim.x)&&Number.isFinite(b.aim.z)?{x:Math.max(-.93,Math.min(.93,b.aim.x)),z:Math.max(-1.9,Math.min(1.9,b.aim.z))}:null};return send(res,{ok:true})}
 if(u.pathname==='/api/leave'&&req.method==='POST'){rooms.delete(r.code);for(const a of r.players)a.stream?.end();return send(res,{ok:true})}
 res.writeHead(404);res.end();return
}
const files={'/':'index.html','/index.html':'index.html','/app.js':'app.js','/graphics.js':'graphics.js','/physics.js':'physics.js','/characters.js':'characters.js','/model-player.js':'model-player.js','/style.css':'style.css','/player.glb':'table tennis player 3d model.glb','/rig-weights.bin':'rig-weights.bin','/rig.json':'rig.json'};
const file=files[u.pathname];if(!file){res.writeHead(404);res.end();return}
const data=await readFile(new URL(file,import.meta.url));res.writeHead(200,{'Content-Type':file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.glb')?'model/gltf-binary':file.endsWith('.bin')?'application/octet-stream':file.endsWith('.json')?'application/json':'text/html'});res.end(data)
}catch{if(!res.headersSent)res.writeHead(400);res.end()}
});
let last=Date.now(),frame=0;
setInterval(()=>{let now=Date.now(),dt=Math.min(.04,(now-last)/1000);last=now;frame++;
for(const [code,r] of rooms){
 if(r.players.some(p=>!p.stream&&now-p.seen>30000)||now-r.updated>3600000){for(const p of r.players)p.stream?.end();rooms.delete(code);continue}
 if(r.players.length===2){step(r.game,dt,r.players.map(p=>p.input));for(const p of r.players)p.input.swing=false}
 if(frame%3===0)for(const p of r.players)if(p.stream)p.stream.write('data: '+JSON.stringify({game:r.game,ready:r.players.length===2})+'\n\n')
}
},16);
server.listen(process.env.PORT||3000,'0.0.0.0',()=>console.log('Table Rally running at http://localhost:'+(process.env.PORT||3000)));
