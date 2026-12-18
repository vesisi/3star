// 018: expanded roster, legacy saves and recruitment regression.
const assert=require('node:assert/strict');
global.window=global;
require('../js/sprites.js');require('../js/data.js');require('../js/game.js');
const D=DB,G=Game;
const fresh=()=>G.newGame('shu');
const roll=(n,fn)=>{const old=Math.random;Math.random=()=>n;try{return fn();}finally{Math.random=old;}};
const legacy=s=>{s.heroes=s.heroes.filter(h=>D.people.slice(0,42).some(d=>d.id===h.id));return s;};

assert.equal(D.legacyPeopleCount,42);
assert.equal(D.people.length,400);
assert.equal(new Set(D.people.map(h=>h.id)).size,400);
assert.equal(new Set(D.people.map(h=>h.name)).size,400);
assert.equal(D.people.slice(42).filter(h=>h.faction==='free').length,358);
for(const h of D.people){
 assert(Object.hasOwn(D.classes,h.cls));
 for(const k of ['war','intel','charm'])assert(Number.isInteger(h[k])&&h[k]>=1&&h[k]<=100);
}
for(const f of D.factions.filter(f=>f.id!=='neutral')){
 const s=G.newGame(f.id);
 assert(G.validSave(s));
 assert.equal(s.heroes.filter(h=>h.faction==='free').length,378);
 assert.equal(s.heroes.filter(h=>h.faction!=='free').length,22);
 for(const c of s.cities)assert.equal(G.freeHeroes(s,c.id).length,2,c.name);
 assert.equal(G.activeHeroes(s).length,D.people.slice(0,42).filter(h=>h.faction===f.id).length);
}

// Recruit new officers from the home city, one at a time using the existing economy/AP.
{
 const s=fresh(),target=G.freeHeroes(s,s.location).find(h=>h.id.includes('018')),id=target.id;
 const n=G.activeHeroes(s).length;
 const gold=s.gold;
 assert(roll(0,()=>G.recruit(s,id,'liubei')).won);
 assert.equal(G.activeHeroes(s).length,n+1);
 assert.equal(target.faction,'shu');assert.equal(target.troops,0);
 assert.equal(s.gold,gold-100);assert.equal(G.actionPoints(s,G.hero(s,'liubei')),0);
 assert.equal(G.freeHeroes(s,s.location).length,1);
 assert.throws(()=>G.recruit(s,id,'guanyu'),/대상/);
 assert(G.validSave(s));
}

// Foreign-castle new officers must be scouted; successful expedition joins departure castle.
{
 const s=fresh(),target=G.freeHeroes(s,'hanzhong').find(h=>h.id.includes('018'));
 assert.throws(()=>G.recruit(s,target.id,'liubei'),/정찰/);
 assert(roll(.99,()=>G.scout(s,'hanzhong','liubei')).won);
 assert.equal(G.knownIntel(s,'hanzhong').free.length,2);
 const old=Math.random;let rolls=[.99,0];Math.random=()=>rolls.shift()??0;
 try{assert(G.recruit(s,target.id,'guanyu').won);}finally{Math.random=old;}
 assert.equal(target.city,'chengdu');assert.equal(target.faction,'shu');
 assert.equal(G.actionPoints(s,target),0);
 assert(G.validSave(s));
}

// Migrate an existing 42-officer game. Preserve gold, cities, officers and recruitment.
{
 const s=legacy(fresh());
 assert(G.validSave(s));
 const oldTarget=G.hero(s,'liufeng');oldTarget.appeared=true;oldTarget.discovered=true;roll(0,()=>G.recruit(s,'liufeng','liubei'));
 s.gold=3456;G.hero(s,'guanyu').level=6;G.hero(s,'guanyu').xp=14;
 const saved=JSON.parse(JSON.stringify(s)),oldHeroes=JSON.stringify(saved.heroes),oldCities=JSON.stringify(saved.cities);
 assert(G.validSave(saved));G.normalizeSave(saved);
 assert(G.validSave(saved));assert.equal(saved.heroes.length,400);
 assert.equal(JSON.stringify(saved.heroes.slice(0,42)),oldHeroes);
 assert.equal(JSON.stringify(saved.cities),oldCities);
 assert.equal(saved.gold,3456);assert.equal(G.hero(saved,'liufeng').faction,'shu');
 const before=JSON.stringify(saved);G.normalizeSave(saved);assert.equal(JSON.stringify(saved),before);
 assert(G.validSave(JSON.parse(JSON.stringify(saved))));
}

// Migrate a 42-officer save mid-battle without resetting the combat.
{
 const s=legacy(fresh());G.startBattle(s,'hunt',s.location,1);
 const battle=JSON.stringify(s.battle);assert(G.validSave(s));
 G.normalizeSave(s);assert.equal(s.heroes.length,400);
 assert.equal(JSON.stringify(s.battle),battle);assert(G.validSave(s));
 G.finishBattle(s,'retreat');assert(G.validSave(s));
}

// Reject partial rosters, duplicates, and mixing new IDs into a legacy 42-officer save.
{
 const s=fresh();s.heroes.pop();assert(!G.validSave(s));
 const d=fresh();d.heroes[399]=d.heroes[398];assert(!G.validSave(d));
 const mixed=legacy(fresh());mixed.heroes[41]=fresh().heroes[42];assert(!G.validSave(mixed));
}
console.log('018 roster, unique names, 21-city distribution, migration, and recruitment tests passed.');
