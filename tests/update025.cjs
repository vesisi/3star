// 025: explicit city-source redeployment, compact UI and context-specific officer sorting.
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../js'),key='3star_001_save_v1';
global.window=global;require('../js/sprites.js');require('../js/data.js');require('../js/game.js');
const G=Game;
function boot(seed){
 let stored=JSON.stringify(seed),events={},nodes=new Map();
 function node(id){if(!nodes.has(id))nodes.set(id,{id,innerHTML:'',textContent:'',className:'',open:false,disabled:false,value:'',scrollTop:0,showModal(){this.open=true},close(){this.open=false},addEventListener(){},classList:{toggle(){}}});return nodes.get(id);}
 const document={getElementById:node,querySelectorAll:()=>[],addEventListener:(name,fn)=>events[name]=fn};
 const ctx={document,localStorage:{getItem:()=>stored,setItem:(k,v)=>{assert.equal(k,key);stored=v;}},console,setTimeout:(f,ms)=>setTimeout(f,1),clearTimeout,WorldMap:{render(){}},Tactics:{mount(){},update(){},play(){},stop(){}}};ctx.window=ctx;vm.createContext(ctx);
 for(const name of ['sprites','data','game','ui'])vm.runInContext(fs.readFileSync(path.join(root,name+'.js'),'utf8'),ctx);
 return {node,click(act,value=''){events.click({target:{closest:()=>({dataset:{act,value},disabled:false})}});},change(id,value){events.change({target:{id,dataset:{},value}});},state:()=>JSON.parse(stored),modal:()=>node('modalBody').innerHTML,app:()=>node('app').innerHTML};
}
const source='chengdu',dest='jiangzhou';
{
 const s=G.newGame('shu');G.selectBase(s,dest);assert.equal(s.party.length,0);
 let h=G.readyHeroes(s,source)[0];let others=G.readyHeroes(s,source).filter(v=>v!==h);
 // An explicitly selected officer is transferred even when the current base has no heroes.
 const total=G.militarySummary(s).total,food=s.food,n=h.troops,origin=G.city(s,source),target=G.city(s,dest),b=origin.garrison,t=target.garrison;
 const r=G.transferGroup(s,source,dest,[h.id]);
 assert.equal(s.location,dest);assert.equal(r.soldiers,n);assert.equal(s.food,food-25-Math.ceil(n/20));assert.equal(origin.garrison,b-n);assert.equal(target.garrison,t+n);assert.equal(G.militarySummary(s).total,total);
 assert.equal(h.city,dest);assert.equal(G.actionPoints(s,h),0);assert.equal(origin.governor,null);assert(others.every(v=>v.city===source&&G.actionPoints(s,v)));
 assert(G.validSave(s));
}
{
 const s=G.newGame('shu'),base=s.location,others=G.readyHeroes(s,source);
 const first=others[0],second=others[1],snapshot=()=>JSON.stringify(s);
 let before=snapshot();assert.throws(()=>G.transferGroup(s,source,dest,[first.id,first.id]));assert.equal(snapshot(),before);
 assert.throws(()=>G.transferGroup(s,source,'xuchang',[first.id]));assert.equal(snapshot(),before);
 second.lastActTurn=s.turn;s.party=s.party.filter(id=>id!==second.id);before=snapshot();
 assert.throws(()=>G.transferGroup(s,source,dest,[first.id,second.id]));assert.equal(snapshot(),before);
 s.food=0;before=snapshot();assert.throws(()=>G.transferGroup(s,source,dest,[first.id]));assert.equal(snapshot(),before);
 s.food=9999;
 for(const h of s.heroes.filter(h=>h.faction==='free').slice(0,8)){h.faction=s.player;h.city=source;h.appeared=h.discovered=true;h.lastActTurn=0;h.troops=0;}
 const ids=G.readyHeroes(s,source).map(h=>h.id);assert(ids.length>5);
 const r=G.transferGroup(s,source,dest,ids);assert.equal(r.officers,ids.length);assert.equal(s.location,base);assert.equal(second.city,source);assert(G.validSave(s));
}
{
 const s=G.newGame('shu');G.selectBase(s,dest);const ready=G.readyHeroes(s,source),h=ready[0],blocked=ready[1];blocked.lastActTurn=s.turn;
 const u=boot(s);u.click('select-city',source);assert.match(u.app(),/data-act="transfer" data-value="chengdu" class=""\s*>부대 이동/);
 u.click('transfer',source);assert.match(u.modal(),/부대 이동 · 성도/);assert.match(u.modal(),/출발 성/);assert.match(u.modal(),/value="jiangzhou"/);assert.doesNotMatch(u.modal(),/value="xuchang"/);
 u.click('transfer-toggle',h.id);assert.match(u.node('toast').textContent,/도착 성/);u.change('transferDestination',dest);
 assert.match(u.modal(),new RegExp('data-value="'+blocked.id+'" class="small " disabled'));
 u.click('transfer-all');assert.match(u.modal(),new RegExp('이동 장수 '+(ready.length-1)+'/'+(ready.length-1)+'명'));
 u.click('transfer-clear');u.click('transfer-toggle',h.id);assert.match(u.modal(),/이동 장수 1\//);
 u.click('transfer-execute');let t=u.state();assert.equal(t.location,dest);assert.equal(G.hero(t,h.id).city,dest);assert.equal(G.hero(t,blocked.id).city,source);assert(!u.node('modal').open);assert(G.validSave(t));
}
{
 const s=G.newGame('shu'),u=boot(s),ready=G.readyHeroes(s,source);
 function options(){return u.app().match(/<select data-actor-city="chengdu"[^>]*>(.*?)<\/select>/)[1];}
 function sortedBy(k){const o=options();const ids=[...o.matchAll(/<option value="([^"]+)"[^>]*>/g)].map(m=>m[1]);assert.equal(ids.length,ready.length);
  for(let i=1;i<ids.length;i++)assert(G.hero(s,ids[i-1])[k]>=G.hero(s,ids[i])[k]);}
 u.click('manage',source);assert.match(options(),/지력/);assert.doesNotMatch(options(),/등용/);sortedBy('intel');
 u.click('city-view','army');assert.match(options(),/무력/);sortedBy('war');
 u.click('city-view','recruit');assert.match(options(),/매력.*등용.*탐색 지력/);sortedBy('charm');
 assert.match(u.app(),/value="charm" selected/);
 u.click('city-view','officers');assert.match(options(),/매력/);sortedBy('charm');
 u.click('open-heroes');assert.match(u.app(),/hero-core-stats/);assert.match(u.app(),/hero-xp/);assert.match(u.app(),/hero-features/);
 const list=[...u.app().matchAll(/data-act="hero-select" data-value="([^"]+)"/g)].map(m=>m[1]);
 assert.equal(list.length,G.activeHeroes(s).length);
 for(let i=1;i<list.length;i++)assert(G.hero(s,list[i-1]).charm>=G.hero(s,list[i]).charm);
}
console.log('025 explicit transfer, troop and action accounting, blocked/empty base, multi-officer movement, ability sorting, and compact hero UI tests passed.');
