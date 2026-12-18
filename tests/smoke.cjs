const assert=require('node:assert/strict');global.window=global;const root=__dirname+'/../js/';require(root+'sprites.js');require(root+'data.js');require(root+'game.js');
const G=Game,D=DB;
for(const f of D.factions.filter(x=>x.id!=='neutral')){let s=G.newGame(f.id);assert(G.validSave(s));assert(G.localHeroes(s).length>=3);assert(s.party.length>=3);assert(G.owned(s).length>0)}
const month=s=>{const old=Math.random;Math.random=()=>.99;try{G.nextTurn(s);}finally{Math.random=old;}};
let s=G.newGame('shu'),c=G.city(s,s.location),h=G.hero(s,'guanyu');let gold=s.gold;
G.upgrade(s,c.id,'farm','liubei');assert(c.farm===4&&s.gold<gold);
assert.equal(G.actionPoints(s,G.hero(s,'liubei')),0);
assert.throws(()=>G.recruitTroops(s,c.id,'liubei'),/행동/);
G.recruitTroops(s,c.id,'zhangfei');assert(c.garrison>175);
G.buy(s,'horse','mifang');G.equip(s,h.id,'horse','horse');assert(G.stats(h).move===7);
G.equip(s,h.id,'horse',null);assert.equal(G.stats(h).move,6);assert.equal(G.actionPoints(s,h),1);
G.diplomacy(s,'wei','gift','zhaoyun');
G.recruitTroops(s,c.id,'guanyu');G.recruitTroops(s,c.id,'mifang');
assert.throws(()=>G.startBattle(s,'hunt',s.location,1),/행동/);
assert(G.activeHeroes(s).every(h=>!G.actionPoints(s,h)));
month(s);G.equip(s,h.id,'horse',null);assert(G.stats(h).move===6);
G.diplomacy(s,'wei','peace','liubei');assert(G.relation(s,'wei').type==='truce');
month(s);G.selectBase(s,s.location);
const firstParty=s.party.slice();
G.startBattle(s,'hunt',s.location,1);
assert(firstParty.every(id=>G.actionPoints(s,G.hero(s,id))===0));
function simulate(s){
 let b=s.battle;
 for(let turn=0;turn<36&&!b.outcome;turn++){
 for(let side of ['ally','enemy']){
 for(let u of G.living(b,side)){
 if(b.outcome)break;
 u.done=false;u.moved=false;u.guard=false;
 let enemies=G.living(b,side==='ally'?'enemy':'ally').sort((x,y)=>G.dist(u,x)-G.dist(u,y));
 let t=enemies[0];if(!t)break;
 if(u.side==='ally'&&u.kind==='heal'){let a=G.living(b,'ally').filter(x=>x.hp<x.maxHp*.7&&G.canSkill(u,x))[0];if(a){G.action(b,u,a,true);continue;}}
 let at=enemies.find(t=>G.canAttack(u,t)||(u.side==='ally'&&G.canSkill(u,t)));
 if(!at){let m=G.reachable(b,u);let points=[...m.keys()].map(k=>{let [x,y]=k.split(',').map(Number);let d=G.dist({x,y},t);return {x,y,score:d>=u.range[0]&&d<=u.range[1]?0:Math.abs(d-u.range[1])*10};}).sort((a,b)=>a.score-b.score);
 if(points[0]){u.x=points[0].x;u.y=points[0].y;u.moved=true;}
 at=enemies.find(t=>G.canAttack(u,t)||(u.side==='ally'&&G.canSkill(u,t)));}
 if(at)G.action(b,u,at,u.side==='ally'&&G.canSkill(u,at));else u.done=true;
 }G.checkBattle(b);if(b.outcome)break;
 }
 b.turn++;G.checkBattle(b);
 }
 return b.outcome;
}
let out=simulate(s);console.log('hunt actual simulated outcome',out);assert(out==='won');let result=G.finishBattle(s,out);assert(result.won&&s.battle===null&&s.hunts===1);assert(G.validSave(s));
assert.throws(()=>G.startBattle(s,'hunt',s.location,1),/행동/);
G.selectBase(s,s.location);assert.equal(s.party.length,0);
month(s);const attackers=s.party.slice();
let city=G.city(s,'hanzhong');assert(city.owner==='neutral');for(let id of attackers){let h=G.hero(s,id);h.level=6;}
s.food+=1000;G.startBattle(s,'siege','hanzhong',1);out=simulate(s);console.log('siege actual simulated outcome',out);assert.equal(out,'won');G.finishBattle(s,out);assert.equal(city.owner,'shu');assert.equal(s.location,'hanzhong');assert(G.validSave(s));assert.equal(G.hero(s,attackers[0]).city,'hanzhong');
assert.throws(()=>G.recruit(s,'weiyan',attackers[0]),/행동/);
month(s);let oldRandom=Math.random;Math.random=()=>0;try{assert(G.recruit(s,'weiyan',attackers[0]).won);}finally{Math.random=oldRandom;}assert(G.hero(s,'weiyan').faction==='shu');
let before=s.turn;for(let i=0;i<8;i++)month(s);assert(s.turn===before+8);assert(G.validSave(s));console.log('AI turns, player city count',G.owned(s).length,'gold',s.gold);
console.log('Tests passed');
