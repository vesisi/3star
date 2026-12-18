// 029: explicit city-specific hunting and siege selection.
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

const from='jiangzhou',home='chengdu',to='yongchang';
function setup(){
 const s=G.newGame('shu'),hs=G.readyHeroes(s,home);assert(G.neighbors(from).includes(to));
 assert.equal(G.city(s,from).owner,s.player);G.city(s,from).garrison=200;
 for(const h of hs.slice(0,3)){h.city=from;h.troops=30;}
 G.city(s,home).governor=hs[3]?.id||null;
 hs[2].lastActTurn=s.turn;s.party=hs.slice(3,4).map(h=>h.id);
 assert(G.validSave(s));return {s,local:hs.slice(0,2),blocked:hs[2],remote:hs[3]};
}
{
 const {s,local,blocked,remote}=setup(),u=boot(s),old=JSON.stringify(u.state());
 assert.doesNotMatch(u.app(),/집결지 지정|data-act="show-party"/);
 u.click('select-city',from);assert.match(u.app(),/data-act="hunt" data-value="jiangzhou"/);
 u.click('hunt',from);assert.match(u.modal(),/주변 사냥 · 강주/);assert.match(u.modal(),new RegExp(local[0].name));assert.doesNotMatch(u.modal(),new RegExp(remote.name));assert.match(u.modal(),new RegExp('data-value="'+blocked.id+'" class="small " disabled'));
 u.click('dispatch-toggle',local[0].id);u.click('close');assert.equal(JSON.stringify(u.state()),old);
 u.click('hunt',from);u.change('dispatchDifficulty','2');u.click('dispatch-toggle',local[0].id);u.click('dispatch-execute');
 const t=u.state();assert.equal(t.battle.origin,from);assert.equal(t.battle.target,from);assert.equal(t.battle.difficulty,2);assert.deepEqual(t.battle.units.filter(x=>x.side==='ally').map(x=>x.hero),[local[0].id]);assert.equal(t.food,s.food-50);assert.equal(G.actionPoints(t,G.hero(t,local[0].id)),0);assert.equal(G.actionPoints(t,G.hero(t,local[1].id)),1);assert.equal(G.actionPoints(t,G.hero(t,remote.id)),1);assert(G.validSave(t));assert.equal(t.battle.units.find(x=>x.side==='ally').troops,0);
}
{
 const {s,local,remote}=setup(),u=boot(s);
 u.click('select-city',from);u.click('siege-from',from);assert.match(u.modal(),/출발 성.*강주/);assert.match(u.modal(),/value="yongchang"/);
 u.change('dispatchTarget',to);u.click('dispatch-toggle',local[0].id);assert.match(u.modal(),/50명 이상/);
 u.click('dispatch-execute');assert.equal(u.state().battle,null);
 u.click('dispatch-toggle',local[1].id);u.click('dispatch-execute');
 const t=u.state(),b=t.battle;assert.equal(b.origin,from);assert.equal(b.target,to);assert.deepEqual(b.units.filter(x=>x.side==='ally').map(x=>x.hero),local.map(h=>h.id));assert.equal(b.units.filter(x=>x.side==='ally').reduce((n,h)=>n+h.troops,0),60);assert.equal(t.food,s.food-129);assert.equal(G.actionPoints(t,G.hero(t,remote.id)),1);assert(G.validSave(t));
 const prior=G.city(t,home).garrison;G.finishBattle(t,'won');assert.equal(G.city(t,home).garrison,prior);assert(local.every(h=>G.hero(t,h.id).city===to));assert.equal(G.hero(t,remote.id).city,home);assert.equal(G.city(t,from).garrison,140);assert(G.validSave(t));
}
{
 const {s,local,blocked,remote}=setup(),u=boot(s);
 u.click('select-city',from);u.click('select-city',to);u.click('siege',to);assert.match(u.modal(),/dispatchOrigin/);assert.match(u.modal(),/value="jiangzhou" selected/);
 u.click('dispatch-toggle',local[0].id);u.change('dispatchOrigin','jiangzhou');assert.match(u.modal(),/출전 장수 0\/5명/);u.click('close');
 const before=JSON.stringify(s);for(const ids of [[remote.id],[blocked.id],[local[0].id,local[0].id],[],[local[0].id]]){assert.throws(()=>G.startBattleFrom(s,'siege',from,to,ids,1));assert.equal(JSON.stringify(s),before);}
 assert.throws(()=>G.startBattleFrom(s,'siege',from,'xuchang',local.map(h=>h.id),1));assert.equal(JSON.stringify(s),before);
}
console.log('029 tests passed: city-specific hunt, selected roster, blocked officers, cancel, difficulty, both siege routes, exact troop/cost accounting, victory movement and invalid commands.');
