window.WorldMap=(()=>{
const D=window.DB,G=window.Game;
function rng(seed){return()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};}
function draw(canvas,s){if(!canvas)return;const W=1000,H=720;canvas.width=W;canvas.height=H;let c=canvas.getContext('2d'),r=rng(235),cols=['#667950','#718158','#77855b','#60764d','#78865a'];c.fillStyle='#314f56';c.fillRect(0,0,W,H);
 const land=new Path2D('M0 0 L800 0 L848 35 L832 62 L892 94 L907 140 L873 172 L907 211 L930 241 L915 290 L961 321 L938 355 L980 392 L973 433 L1000 470 L1000 720 L0 720 Z');
 c.save();c.clip(land);c.fillStyle='#78885d';c.fillRect(0,0,W,H);
 for(let y=0;y<H;y+=12)for(let x=0;x<W;x+=12){let noise=r();c.fillStyle=cols[Math.floor(noise*cols.length)];c.globalAlpha=.36;c.fillRect(x,y,12,12);c.globalAlpha=1;}
 // Original territory partition based on each city's nearest influence.
 const step=12, nx=Math.ceil(W/step),ny=Math.ceil(H/step), zones=[];
 for(let yy=0;yy<ny;yy++){zones[yy]=[];for(let xx=0;xx<nx;xx++){let x=xx*step+step/2,y=yy*step+step/2;let nearest=s.cities.reduce((best,t)=>{let d=(x-t.x*10)**2+(y-t.y*7.2)**2;return !best||d<best.d?{t,d}:best;},null).t;zones[yy][xx]=nearest;
 let f=G.faction(nearest.owner);if(nearest.owner!=='neutral'){c.globalAlpha=.36;c.fillStyle=f.color;c.fillRect(xx*step,yy*step,step,step);c.globalAlpha=1;}}}
 // Boundaries are generated from the current owners; they change after every conquest.
 c.lineWidth=2;for(let yy=0;yy<ny;yy++)for(let xx=0;xx<nx;xx++){let t=zones[yy][xx];for(const [dx,dy] of [[1,0],[0,1]]){let n=zones[yy+dy]?.[xx+dx];if(!n||n.id===t.id)continue;c.strokeStyle=t.owner===n.owner?'#304d3d63':'#233d35bd';c.beginPath();if(dx){c.moveTo((xx+1)*step,yy*step);c.lineTo((xx+1)*step,(yy+1)*step);}else{c.moveTo(xx*step,(yy+1)*step);c.lineTo((xx+1)*step,(yy+1)*step);}c.stroke();}}
 function river(points,wide){c.lineCap='round';c.lineJoin='round';for(const [color,w] of [['#a2aa7a',wide+7],['#3b6972',wide],['#6296a2',wide*.48]]){c.strokeStyle=color;c.lineWidth=w;c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.stroke();}}
 river([[0,220],[103,238],[165,204],[243,232],[314,206],[367,234],[440,203],[518,214],[592,182],[659,200],[746,210],[809,186],[900,202],[947,190]],12);
 river([[0,533],[110,550],[177,512],[241,543],[321,522],[390,491],[462,517],[523,504],[602,542],[680,520],[760,484],[839,500],[910,463],[985,485]],17);
 for(let i=0;i<360;i++){let x=r()*W,y=r()*H;if(s.cities.some(a=>Math.hypot(x-a.x*10,y-a.y*7.2)<35))continue;let west=x<430&&r()<.65, south=y>510&&r()<.65, n=r();
 if(west&&n<.52){let size=8+r()*14;c.fillStyle='#465b47';c.beginPath();c.moveTo(x-size,y+size*.63);c.lineTo(x,y-size);c.lineTo(x+size,y+size*.63);c.closePath();c.fill();c.fillStyle='#85916d';c.beginPath();c.moveTo(x,y-size+2);c.lineTo(x+size*.55,y+size*.36);c.lineTo(x-1,y+size*.1);c.closePath();c.fill();c.fillStyle='#b4b28b';c.fillRect(x-1,y-size+2,3,3);}
 else if(south||n<.22){let sz=4+r()*4;c.fillStyle='#475f40';c.fillRect(x-1,y,3,sz);c.fillStyle='#31533b';c.fillRect(x-sz,y-sz,sz*2,sz);c.fillStyle='#587449';c.fillRect(x-sz/2,y-sz-3,sz,4);}
 else if(n<.38){c.fillStyle='#9ba77a';c.globalAlpha=.55;c.fillRect(x,y,5,2);c.globalAlpha=1;}
 }
 // Roads overlay
 c.lineCap='round';c.lineJoin='round';for(const [a,b] of D.roads){let p=G.city(s,a),q=G.city(s,b);c.beginPath();c.moveTo(p.x*10,p.y*7.2);c.lineTo(q.x*10,q.y*7.2);c.strokeStyle='#454e3b';c.lineWidth=4;c.setLineDash([7,5]);c.stroke();c.strokeStyle='#cec0a0';c.lineWidth=1.7;c.stroke();}c.setLineDash([]);
 c.restore();
 c.strokeStyle='#a2af90';c.lineWidth=3;c.stroke(land);
 // labels
 c.font='bold 22px serif';c.textAlign='center';c.fillStyle='#354b3b99';for(const [label,x,y] of [['서북 변경',105,86],['중원',550,355],['서남 산맥',130,440],['장강',775,540],['북방 평원',700,48]])c.fillText(label,x,y);
 c.save();c.fillStyle='#e1c796';c.strokeStyle='#e1c796';let x=945,y=66;c.lineWidth=1.5;c.beginPath();c.moveTo(x,y-22);c.lineTo(x+9,y+9);c.lineTo(x,y+4);c.lineTo(x-9,y+9);c.closePath();c.stroke();c.fill();c.font='12px serif';c.fillText('N',x,y-27);c.restore();
}
function render(s,selected){const el=document.getElementById('worldCanvas');if(!el)return;draw(el,s);}
return {render};
})();
