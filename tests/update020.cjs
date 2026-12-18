// 020: staged arrivals, persistent vitals, hunt/war split, officer attributes and city automation.
const assert=require('node:assert/strict');
global.window=global;
require('../js/sprites.js');require('../js/data.js');require('../js/game.js');
const D=DB,G=Game,fresh=()=>G.newGame('shu');
function rolls(n,fn){const r=Math.random;Math.random=()=>n;try{return fn();}finally{Math.random=r;}}
function quiet(s){rolls(.99,()=>G.nextTurn(s));}
const H=(s,id)=>G.hero(s,id), C=(s,id=s.location)=>G.city(s,id);
{
 const s=fresh(),free=D.people.filter(h=>h.faction==='free'),counts=[0,0,0,0,0];
 for(const h of free)counts[Math.floor((h.arrival-1)/120)]++;
 assert.deepEqual(counts,[70,85,85,80,58]);assert.equal(s.heroes.length,400);
 assert.equal(s.heroes.filter(h=>h.appeared&&h.faction==='free').length,42);
 for(const c of s.cities)assert.equal(G.freeHeroes(s,c.id).length,2);
 const late=H(s,'jiangwei');assert(late.arrival>=361&&!late.appeared);
 assert.throws(()=>G.recruit(s,late.id,'guanyu'),/대상/);
 const hidden=s.heroes.find(h=>h.city===s.location&&h.rumor&&!h.appeared);
 s.turn=hidden.arrival-1;quiet(s);assert(hidden.appeared&&!hidden.discovered||hidden.discovered);
 // Simulate a rumor in player territory (AI may discover or take a city in a long game).
 const x=fresh(),candidate=x.heroes.find(h=>h.city===x.location&&!h.appeared&&h.rumor);candidate.appeared=true;
 const gold=x.gold;assert.equal(rolls(0,()=>G.discover(x,x.location,'liubei')).id,candidate.id);
 assert(candidate.discovered);assert.equal(x.gold,gold-20);
 assert.equal(G.actionPoints(x,H(x,'liubei')),0);
 const target=G.freeHeroes(x,x.location)[0],g=x.gold;assert(rolls(0,()=>G.recruit(x,target.id,'guanyu')).won);
 assert.equal(x.gold,g-100);assert.equal(G.actionPoints(x,target),0);
 assert(G.validSave(x));
}
{
 const s=fresh(),h=H(s,'liubei'),home=C(s),assigned=h.troops,army=home.garrison;
 const max=G.vitals(h);h.hp=30;h.mp=5;
 const before=G.battleCost(s,'hunt').food;
 G.allocateTroops(s,h.id,0);assert.equal(G.battleCost(s,'hunt').food,before);G.allocateTroops(s,h.id,assigned);
 const b=G.startBattle(s,'hunt',home.id),u=b.units.find(u=>u.hero===h.id);
 assert.equal(b.w,9);assert.equal(b.h,7);assert.equal(b.cells.length,63);
 assert.equal(u.hp,30);assert.equal(u.mp,5);assert.equal(u.troops,0);assert.equal(u.maxTroops,0);
 assert(G.waitBattle(b,u));assert.equal(u.hp,30+Math.ceil(max.maxHp*.1));assert.equal(u.mp,5+Math.ceil(max.maxMp*.1));assert(!G.waitBattle(b,u));
 const hp=u.hp,mp=u.mp;const result=G.finishBattle(s,'retreat');assert.equal(result.losses,0);
 assert.equal(h.hp,hp);assert.equal(h.mp,mp);assert.equal(h.troops,assigned);assert.equal(home.garrison,army);
 assert(G.validSave(JSON.parse(JSON.stringify(s))));
 quiet(s);assert.equal(h.hp,Math.min(max.maxHp,hp+Math.ceil(max.maxHp*.1)));assert.equal(h.mp,Math.min(max.maxMp,mp+Math.ceil(max.maxMp*.1)));
 const gold=s.gold;G.healHero(s,h.id);assert.equal(s.gold,gold-30);assert.equal(h.hp,max.maxHp);assert.equal(h.mp,max.maxMp);
 assert.throws(()=>G.healHero(s,h.id),/최대|완전히/);
}
{
 const s=fresh(),h=H(s,'liubei');h.hp=2;h.mp=0;G.buy(s,'hp_potion');G.buy(s,'mp_potion');
 G.healHero(s,h.id,'hp_potion');assert.equal(h.hp,52);assert.equal(s.inventory.hp_potion,0);
 const b=G.startBattle(s,'siege','hanzhong'),u=b.units.find(u=>u.hero===h.id);
 assert.equal(b.w,12);assert.equal(b.h,9);assert(u.troops>0);G.battlePotion(s,u,'mp_potion');assert.equal(u.mp,30);assert(u.done);assert.equal(s.inventory.mp_potion,0);assert(G.validSave(s));
}
{
 const s=fresh(),c=C(s),h=H(s,'guanyu'),gov=H(s,'liubei'),low=H(s,'mifang');
 assert(G.upgradeCost(c,'farm',{intel:90}).gold<G.upgradeCost(c,'farm',{intel:10}).gold);
 assert(G.trainingGain(c,{war:100})>G.trainingGain(c,{war:20}));
 const gain=G.rewardGain(s,h);c.governor=low.id;assert(G.rewardGain(s,h)<gain);c.governor=gov.id;
 h.loyalty=30;G.gift(s,h.id);assert.equal(h.loyalty,30+gain);
 const it=D.items.find(x=>x.id==='steel'),gold=s.gold;
 assert.equal(G.shopPrice(c.id,it.id),Math.round(it.cost*.85));G.buy(s,it.id);assert.equal(s.gold,gold-G.shopPrice(c.id,it.id));
 G.setAuto(s,c.id,'develop');const levels=c.farm+c.trade+c.wall+c.barracks;const before=s.gold;quiet(s);assert.equal(c.farm+c.trade+c.wall+c.barracks,levels+1);assert.equal(G.actionPoints(s,gov),0);assert(s.log.some(x=>x.msg.includes('봉록 -25')));assert(G.validSave(s));
}
{
 // Old 019 data lacked persistent HP/MP and appearance flags.
 const s=fresh(),h=H(s,'liubei'),target=H(s,'jiangwei');h.injured=1;delete h.hp;delete h.mp;
 target.faction=s.player;target.city=s.location;delete target.appeared;delete target.discovered;
 for(const c of s.cities)delete c.autoOrder;delete s.raids;
 assert(G.validSave(s));G.normalizeSave(s);
 assert.equal(h.hp,Math.floor(G.stats(h).hp*.65));assert.equal(h.mp,G.stats(h).mp);assert(target.appeared&&target.discovered);assert(G.validSave(s));
}
console.log('020 regression tests passed: 400 officers, era schedule, exploration, recruitment, health persistence, 10% recovery, medicine, troop separation, attributes, specialty, salary, automation and save migration.');
