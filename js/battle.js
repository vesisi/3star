window.Tactics=(()=>{
const G=window.Game, D=window.DB;
const tile=65;let terrainCanvas=null,canvas=null,ctx=null,b=null,selected=null,mode='move',previewId=null,hover=null,raf=0,clicker=null,anim={},last=0,cache={};
for(const [slug,moves] of Object.entries(window.SPRITES)){cache[slug]={};for(const [key,v] of Object.entries(moves)){let im=new Image();im.src=v.src;cache[slug][key]={im,frames:v.frames};}}
const color={grass:'#718555',forest:'#526a45',hill:'#89845d',rock:'#69716c',water:'#426f80',road:'#aa9b70',stone:'#858e84',wall:'#67746c',fort:'#a6966b'};
function randomAt(x,y,n){let f=Math.sin(x*142.41+y*93.19+n*38.4)*43758.5453;return f-Math.floor(f);}
function drawTerrain(){let c=ctx;for(let y=0;y<b.h;y++)for(let x=0;x<b.w;x++){let t=G.terrainAt(b,x,y),px=x*tile,py=y*tile;c.fillStyle=color[t]||color.grass;c.fillRect(px,py,tile,tile);c.fillStyle='#fff';c.globalAlpha=.04+randomAt(x,y,1)*.055;c.fillRect(px,py,tile,tile);c.globalAlpha=1;
 if(t==='grass'||t==='forest'||t==='hill'){for(let i=0;i<8;i++){let ox=px+4+randomAt(x,y,i+2)*55,oy=py+5+randomAt(y,x,i+20)*53;c.fillStyle=t==='hill'?'#b0a880':'#536d42';c.fillRect(ox,oy,3,2);}}
 if(t==='water'){for(let j=0;j<4;j++){c.fillStyle=j%2?'#54899c':'#6a9caa';c.fillRect(px+7+(j%2)*16,py+8+j*14,30,2);}}
 if(t==='forest'){for(let [ox,oy] of [[15,20],[42,37],[23,51]]){c.fillStyle='#3b4935';c.fillRect(px+ox-2,py+oy-4,4,11);c.fillStyle='#294e38';c.fillRect(px+ox-9,py+oy-15,18,12);c.fillStyle='#3d7449';c.fillRect(px+ox-6,py+oy-19,12,10);c.fillStyle='#568252';c.fillRect(px+ox-3,py+oy-21,6,5);}}
 if(t==='hill'||t==='rock'){c.fillStyle='#54615a';c.beginPath();c.moveTo(px+7,py+51);c.lineTo(px+24,py+11);c.lineTo(px+49,py+49);c.closePath();c.fill();c.fillStyle='#9da39a';c.beginPath();c.moveTo(px+24,py+11);c.lineTo(px+33,py+25);c.lineTo(px+24,py+22);c.lineTo(px+16,py+28);c.closePath();c.fill();}
 if(t==='wall'){c.fillStyle='#41514e';c.fillRect(px+10,py+5,45,60);c.fillStyle='#9d9e87';c.fillRect(px+14,py+6,36,48);c.fillStyle='#69776e';for(let i=0;i<4;i++)c.fillRect(px+15,py+16+i*12,34,2);for(let i=0;i<3;i++){c.fillStyle='#c4c6ad';c.fillRect(px+10+i*17,py+2,11,11);}}
 if(t==='stone'){c.strokeStyle='#69766f';c.lineWidth=1;for(let i=1;i<=3;i++){c.beginPath();c.moveTo(px,py+i*16);c.lineTo(px+tile,py+i*16);c.stroke();}c.fillStyle='#9b9e8d';c.fillRect(px+31,py,2,tile);}
 if(t==='fort'){c.fillStyle='#544d39';c.fillRect(px+8,py+12,49,44);c.fillStyle='#d2bb89';c.fillRect(px+13,py+17,39,36);c.fillStyle='#a75a45';c.fillRect(px+9,py+12,47,11);c.fillStyle='#423d30';c.fillRect(px+27,py+33,11,20);}
 c.strokeStyle='#1b2c2866';c.lineWidth=1;c.strokeRect(px+.5,py+.5,tile-1,tile-1);
 }}
function draw(timestamp){if(!canvas||!canvas.isConnected||!b){raf=0;return;}last=timestamp;if(terrainCanvas)ctx.drawImage(terrainCanvas,0,0);else drawTerrain();const c=ctx;const u=G.living(b).find(x=>x.id===selected);if(u&&b.phase==='player'&&u.side==='ally'&&!u.done){
 if(mode==='move'&&!u.moved){for(const k of G.reachable(b,u).keys()){const [x,y]=k.split(',').map(Number);c.fillStyle='#66d1fa55';c.fillRect(x*tile+2,y*tile+2,tile-4,tile-4);c.strokeStyle='#a2e1ff9c';c.strokeRect(x*tile+2.5,y*tile+2.5,tile-5,tile-5);}}
 if(mode==='attack'||mode==='skill'||mode==='ultimate'){
  const spec=mode==='attack'?{range:u.range,target:'enemy'}:G.skillRange(u,mode);
  if(spec&&(mode==='attack'||u.mp>=(mode==='ultimate'?spec.cost:u.cost)&&!(mode==='ultimate'&&u.ultimateUsed))){
   const friendly=spec.target!=='enemy';
   // Show the complete geometric range, even where no target currently stands.
   for(let y=0;y<b.h;y++)for(let x=0;x<b.w;x++)if(G.inRange(u,{x,y},spec.range)){
    c.fillStyle=friendly?'#75f1ad35':'#f16c5244';c.fillRect(x*tile+2,y*tile+2,tile-4,tile-4);
    c.strokeStyle=friendly?'#a6ffcc88':'#ffd0aa88';c.lineWidth=1;c.strokeRect(x*tile+3,y*tile+3,tile-6,tile-6);
   }
   const valid=G.living(b).filter(t=>mode==='attack'?G.canAttack(u,t):G.canSkill(u,t,mode));
   // Outline every possible effect cell, then emphasize the selected/hovered center's exact area.
   if(spec.area>0){
    const areaKeys=new Set(valid.flatMap(t=>G.skillAreaCells(b,t,spec).map(p=>p.x+','+p.y)));
    for(const key of areaKeys){const [x,y]=key.split(',').map(Number);c.fillStyle=friendly?'#79db9b30':'#d95a4830';c.fillRect(x*tile+5,y*tile+5,tile-10,tile-10);c.strokeStyle=friendly?'#98e7be':'#f6b17c';c.strokeRect(x*tile+5,y*tile+5,tile-10,tile-10);}
    const center=valid.find(t=>t.id===previewId)||valid.find(t=>hover&&t.x===hover.x&&t.y===hover.y);
    if(center)for(const p of G.skillAreaCells(b,center,spec)){c.fillStyle=friendly?'#64f1af88':'#ec624c88';c.fillRect(p.x*tile+2,p.y*tile+2,tile-4,tile-4);c.strokeStyle=friendly?'#c3ffe0':'#ffdb8f';c.lineWidth=3;c.strokeRect(p.x*tile+3,p.y*tile+3,tile-6,tile-6);}
   }
   for(const t of valid){
    c.fillStyle=t.side==='ally'?'#75f1ad66':'#f16c5266';c.fillRect(t.x*tile+2,t.y*tile+2,tile-4,tile-4);
    c.strokeStyle=t.side==='ally'?'#a6ffcc':'#ffd0aa';c.lineWidth=3;c.strokeRect(t.x*tile+3,t.y*tile+3,tile-6,tile-6);
   }
  }
 }
 }
 if(u&&G.canUndoMove(b,u)){const p=u.moveFrom;c.strokeStyle='#ffdf8c';c.lineWidth=3;c.strokeRect(p.x*tile+5,p.y*tile+5,tile-10,tile-10);c.fillStyle='#ffdf8c';c.font='bold 18px system-ui';c.textAlign='center';c.fillText('↶',p.x*tile+tile/2,p.y*tile+tile/2);}
 let units=b.units.filter(v=>v.hp>0||anim[v.id]?.kind==='death').sort((a,b)=>a.y-b.y);
 for(const v of units){
 let a=anim[v.id],active=a&&timestamp-a.start<a.duration;if(a&&!active){delete anim[v.id];a=null;if(v.hp<=0)continue;}let x=v.x,y=v.y;if(active&&a.kind==='walk'){let f=Math.max(0,Math.min(1,(timestamp-a.start)/a.duration));x=a.from.x+(v.x-a.from.x)*f;y=a.from.y+(v.y-a.from.y)*f;}let px=x*tile+tile/2,py=y*tile+tile*.78;
 c.fillStyle=v.side==='ally'?'#326e9399':'#9d453999';c.beginPath();c.ellipse(px,py,23,8,0,0,Math.PI*2);c.fill();if(v.id===selected){c.strokeStyle='#fff1a6';c.lineWidth=2; c.beginPath();c.ellipse(px,py,25,10,0,0,Math.PI*2);c.stroke();}
 let map=cache[v.sprite]||cache.soldier, key=active?a.kind:'idle';if(key==='idle'&&!map.idle)key='flying';if(key==='walk'&&!map.walk)key='flying';if(key==='attack')key='attack01';let sp=map[key]||map.idle||map.flying;
 if(sp?.im.complete&&sp.im.naturalWidth){let frame=active?Math.min(sp.frames-1,Math.floor((timestamp-a.start)/a.duration*sp.frames)):Math.floor(timestamp/140)%sp.frames;frame=Math.max(0,frame);c.save();c.translate(px,py);if(v.side==='enemy')c.scale(-1,1);if(v.done&&!active)c.globalAlpha=.68;let scale=1.72;c.drawImage(sp.im,frame*100,0,100,100,-50*scale,-58*scale,100*scale,100*scale);c.restore();}
 else{c.fillStyle=v.side==='ally'?'#81d7f4':'#f58a7b';c.fillRect(px-12,py-30,24,26);}
 if(v.hp<=0)continue;let by=y*tile+5;c.fillStyle='#192228';c.fillRect(px-25,by,50,7);c.fillStyle=v.side==='ally'?'#65cbac':'#e27b69';c.fillRect(px-24,by+1,48*Math.max(0,v.hp/v.maxHp),5);if(v.maxTroops>0){c.fillStyle='#192228';c.fillRect(px-25,by+8,50,5);c.fillStyle='#e6c46f';c.fillRect(px-24,by+9,48*Math.max(0,v.troops/v.maxTroops),3);}c.font='bold 16px system-ui';c.textAlign='center';c.lineWidth=4;c.strokeStyle='#15221d';c.strokeText(v.name,px,y*tile+tile-3);c.fillStyle=v.leader?'#ffe4a2':'#f4f0db';c.fillText(v.name,px,y*tile+tile-3);
 if(v.leader){c.font='bold 12px system-ui';c.fillStyle='#f5cc68';c.fillText('◆',px,y*tile+17);}
 if(v.done){c.fillStyle='#cad0bc';c.font='bold 10px system-ui';c.fillText('✓',px+24,by+10);}
 }
 raf=requestAnimationFrame(draw);
}
function mount(el,battle,select,action,onClick){if(raf)cancelAnimationFrame(raf);canvas=el;ctx=canvas.getContext('2d');b=battle;canvas.width=b.w*tile;canvas.height=b.h*tile;ctx.imageSmoothingEnabled=false;terrainCanvas=document.createElement('canvas');terrainCanvas.width=canvas.width;terrainCanvas.height=canvas.height;const liveCtx=ctx;ctx=terrainCanvas.getContext('2d');drawTerrain();ctx=liveCtx;selected=select;mode=action;previewId=null;hover=null;clicker=onClick;canvas.onpointermove=e=>{const r=canvas.getBoundingClientRect();hover={x:Math.floor((e.clientX-r.left)*b.w/r.width),y:Math.floor((e.clientY-r.top)*b.h/r.height)};};canvas.onpointerleave=()=>{hover=null;};canvas.onclick=e=>{const r=canvas.getBoundingClientRect(),x=Math.floor((e.clientX-r.left)*b.w/r.width),y=Math.floor((e.clientY-r.top)*b.h/r.height);if(x>=0&&y>=0&&x<b.w&&y<b.h)clicker(x,y);};raf=requestAnimationFrame(draw);}
function update(select,action,preview=null){if(select!==selected||action!==mode)hover=null;selected=select;mode=action;previewId=preview;}
function play(id,kind,duration=380,from){anim[id]={kind,start:performance.now(),duration,from};}
function stop(){if(raf)cancelAnimationFrame(raf);raf=0;canvas=null;b=null;terrainCanvas=null;anim={};previewId=null;hover=null;}
return {build:'031',mount,update,play,stop};
})();
