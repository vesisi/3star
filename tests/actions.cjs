// Monthly officer action and charm-based recruitment regression tests.
const assert=require('node:assert/strict');
global.window=global;
require('../js/sprites.js');require('../js/data.js');require('../js/game.js');
const G=Game;
const fresh=()=>G.newGame('shu');
const checkSpent=(s,id,fn)=>{
 const h=G.hero(s,id);
 assert.equal(G.actionPoints(s,h),0);
 const before=JSON.stringify(s);
 assert.throws(fn,/행동/);
 assert.equal(JSON.stringify(s),before,'rejected command must not mutate resources or action state');
};
const random=(n,fn)=>{const old=Math.random;Math.random=()=>n;try{return fn();}finally{Math.random=old;}};

// One action across different command types. Unspent officers remain usable.
{
 let s=fresh(),id=s.location;
 G.upgrade(s,id,'farm','liubei');
 checkSpent(s,'liubei',()=>G.recruitTroops(s,id,'liubei'));
 checkSpent(s,'liubei',()=>G.toggleParty(s,'liubei'));
 checkSpent(s,'liubei',()=>G.recruit(s,'r018_020','liubei'));
 G.selectBase(s,id);assert(!s.party.includes('liubei'));
 const participants=s.party.slice();
 G.startBattle(s,'hunt',id);
 assert(participants.every(i=>G.actionPoints(s,G.hero(s,i))===0));
 G.finishBattle(s,'retreat');
 assert(!s.battle);
 assert.throws(()=>G.startBattle(s,'hunt',id),/행동/);
 G.selectBase(s,id);assert.equal(s.party.length,0);
 const loaded=G.normalizeSave(JSON.parse(JSON.stringify(s)));
 assert(G.validSave(loaded));
 assert.equal(G.readyHeroes(loaded).length,0);
 G.nextTurn(loaded);assert(G.activeHeroes(loaded).every(h=>G.actionPoints(loaded,h)===1));
}
// Invalid orders do not consume AP, money, or diplomacy status.
{
 let s=fresh();s.food=0;let before=JSON.stringify(s);
 assert.throws(()=>G.startBattle(s,'hunt',s.location),/자원/);
 assert.equal(JSON.stringify(s),before);
 s.gold=0;before=JSON.stringify(s);
 assert.throws(()=>G.recruit(s,'r018_020','liubei'),/자원/);
 assert.equal(JSON.stringify(s),before);
}
// Recruitment requires an eligible, explicitly chosen actor at the same city.
// Guaranteed test outcomes are produced by stubbing only the random roll.
{
 let s=fresh();const high=G.hero(s,'liubei'),low=G.hero(s,'mifang'),target=G.hero(s,'r018_020');
 assert(G.recruitChance(high)>G.recruitChance(low));
 assert.equal(G.recruitChance(high),87);
 assert.equal(G.recruitChance(low),71);
 assert.throws(()=>G.recruit(s,target.id),/선택/);
 assert.throws(()=>G.recruit(s,target.id,'caocao'),/아군|행동/);
 let gold=s.gold,r=random(.99999,()=>G.recruit(s,target.id,low.id));
 assert.equal(r.won,false);assert.equal(target.faction,'free');assert.equal(s.gold,gold-100);
 checkSpent(s,low.id,()=>G.recruit(s,target.id,low.id));
 r=random(.75,()=>G.recruit(s,target.id,high.id));
 assert.equal(r.won,true);assert.equal(target.faction,s.player);assert.equal(s.gold,gold-200);
 assert.equal(G.actionPoints(s,high),0);assert.equal(G.actionPoints(s,target),0);
 assert.throws(()=>G.toggleParty(s,target.id),/행동/);random(.99,()=>G.nextTurn(s));G.toggleParty(s,target.id);assert(s.party.includes(target.id));
}
// A single selected officer may take only one personal action.
for(const [label,act] of [
 ['전직',s=>G.changeClass(s,'guanyu','archer')],
 ['임명',s=>G.appoint(s,s.location,'guanyu')],
 ['외교',s=>G.diplomacy(s,'wei','gift','guanyu')]
]){
 let s=fresh();act(s);checkSpent(s,'guanyu',()=>G.recruitTroops(s,s.location,'guanyu'));
}
// Intra-city selection is free; actual moving spends all traveling officers.
{
 let s=fresh(),dest=G.city(s,'jiangzhou');dest.owner=s.player;
 let ids=s.party.slice();G.transfer(s,dest.id);
 assert(ids.every(id=>G.hero(s,id).city===dest.id&&G.actionPoints(s,G.hero(s,id))===0));
 G.selectBase(s,dest.id);assert.equal(s.party.length,0);
 G.nextTurn(s);assert(ids.every(id=>G.actionPoints(s,G.hero(s,id))===1));
}
// Legacy 002 save mid-battle: mark participants spent on load, keep the battle.
{
 let s=fresh(),ids=s.party.slice();G.startBattle(s,'hunt',s.location);
 s.party=ids;for(const h of s.heroes){delete h.lastActTurn;delete h.lastAction;}
 assert(G.validSave(s));G.normalizeSave(s);assert(s.battle);
 assert(ids.every(id=>G.actionPoints(s,G.hero(s,id))===0));
 assert.equal(s.party.length,0);G.finishBattle(s,'lost');
 assert.throws(()=>G.startBattle(s,'hunt',s.location),/행동/);
}
console.log('Monthly action and recruitment tests passed.');
