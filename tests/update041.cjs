// 041: end-game, preserved nickname, stage progression, capture, rare prisoner events.
const assert=require('node:assert/strict');
global.window=global;require('../js/sprites.js');require('../js/data.js');require('../js/game.js');
const G=Game,make=()=>G.newGame('shu','전하'),h=(s,id)=>G.hero(s,id),c=(s,id)=>G.city(s,id);
const roll=(values,fn)=>{const old=Math.random;let i=0;Math.random=()=>values[Math.min(i++,values.length-1)];try{return fn();}finally{Math.random=old;}};
function legacyWon(){
 const s=make();s.turn=55;s.lord='후계군주';
 for(const city of s.cities){if(city.owner!==s.player){for(const v of G.stationed(s,city.id)){v.troops=0;v.faction='free';}city.governor=null;city.owner=s.player;}}
 s.status='won';G.log(s,'천하통일! 모든 도시가 전하의 영토가 되었습니다.');return s;
}
{
 const s=G.normalizeSave(legacyWon());assert.equal(s.unification.turn,55);assert.equal(s.playerName,'전하');assert.equal(s.status,'won');assert(G.validSave(s));
 const snapshot=JSON.stringify(s.unification);G.normalizeSave(s);assert.equal(JSON.stringify(s.unification),snapshot);
 G.continueRule(s);assert.equal(s.status,'playing');G.nextTurn(s);assert.equal(s.turn,56);assert.equal(s.status,'playing');assert.equal(s.unification.turn,55);assert.equal(s.unification.continued,true);assert(G.validSave(s));
 const next=G.nextStage(s);assert.equal(next.playerName,'전하');assert.equal(next.stage,2);assert.equal(next.player,s.player);assert.equal(next.turn,1);assert.equal(next.unification,null);assert.equal(next.status,'playing');assert(G.owned(next).length<next.cities.length);assert(c(next,'hanzhong').garrison>c(make(),'hanzhong').garrison);assert(G.validSave(next));
}
{
 const s=legacyWon();delete s.playerName;delete s.stage;delete s.unification;G.normalizeSave(s);assert.equal(s.playerName,s.lord);assert.equal(s.stage,1);assert.equal(s.unification.turn,55);
}
{
 const s=make(),target=c(s,'hanzhong');target.owner='wei';target.garrison=250;
 const leader=h(s,'caocao');for(const city of s.cities)if(city.governor===leader.id)city.governor=null;
 leader.city=target.id;leader.troops=20;target.governor=leader.id;
 const b=G.startBattle(s,'siege',target.id);for(const u of b.units.filter(u=>u.side==='enemy'))u.hp=0;
 G.finishBattle(s,'won');assert(leader.alive);assert.equal(leader.capturedBy,'shu');assert(G.validSave(s));
 G.nextTurn(s);const actor=G.prisonerActor(s,leader);assert(actor);
 const result=roll([.99,0],()=>G.recruitPrisoner(s,leader.id,actor.id));assert(result.died);assert(!leader.alive);assert.equal(leader.capturedBy,null);assert(s.log.some(e=>e.msg.includes('별나라')));assert(G.validSave(s));
}
{
 const s=make(),target=c(s,'hanzhong');target.owner='wei';
 const b=G.startBattle(s,'siege',target.id),ally=b.units.find(u=>u.side==='ally');for(const u of b.units.filter(u=>u.side==='ally'))u.hp=0;
 G.finishBattle(s,'lost');assert(h(s,ally.hero).alive);assert.equal(h(s,ally.hero).capturedBy,'wei');assert(G.validSave(s));
}
{
 const s=make(),home=c(s,'chengdu'),from=c(s,'hanzhong');from.owner='wei';from.garrison=500;
 s.defenseQueue=[{faction:'wei',from:from.id,to:home.id,turn:s.turn}];
 const b=G.startDefense(s);const ally=b.units.find(u=>u.hero==='liubei');assert(ally);for(const u of b.units.filter(u=>u.side==='ally'))u.hp=0;
 G.finishBattle(s,'lost');assert(h(s,'liubei').alive);assert.equal(h(s,'liubei').capturedBy,'wei');assert(G.validSave(s));
}
console.log('041 game tests passed.');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
function boot(seed){
 let stored=JSON.stringify(seed),events={},nodes=new Map();
 function node(id){if(!nodes.has(id))nodes.set(id,{id,innerHTML:'',textContent:'',className:'',open:false,disabled:false,value:'',scrollTop:0,showModal(){this.open=true;},close(){this.open=false;},addEventListener(){},classList:{toggle(){}}});return nodes.get(id);}
 const document={getElementById:node,querySelectorAll:()=>[],addEventListener:(k,fn)=>events[k]=fn};
 const ctx={document,localStorage:{getItem:()=>stored,setItem:(k,v)=>{stored=v;}},console,setTimeout:(f,ms)=>setTimeout(f,1),clearTimeout,WorldMap:{render(){}},Tactics:{mount(){},update(){},play(){},stop(){}}};
 ctx.window=ctx;vm.createContext(ctx);for(const name of ['sprites','data','game','ui'])vm.runInContext(fs.readFileSync(path.resolve(__dirname,'../js',name+'.js'),'utf8'),ctx);
 const click=(act,value='')=>events.click({target:{closest:()=>({dataset:{act,value},disabled:false})}});
 return {click,state:()=>JSON.parse(stored),node,modal:()=>node('modalBody').innerHTML};
}
{
 const s=legacyWon(),ui=boot(s);
 assert(ui.node('modal').open);assert.match(ui.modal(),/194년 7월/);assert.match(ui.modal(),/전하/);assert.doesNotMatch(ui.modal(),/후계군주/);
 assert.match(ui.modal(),/ending-peace.svg/);assert.match(ui.modal(),/연대기/);assert.deepEqual([...ui.modal().matchAll(/data-act="([^"]+)"/g)].map(x=>x[1]),['end-continue','end-next']);
 ui.click('end-continue');assert(!ui.node('modal').open);assert.equal(ui.state().status,'playing');assert.equal(ui.node('nextBtn').disabled,false);ui.click('next');assert.equal(ui.state().turn,56);
 ui.click('ending');assert(ui.node('modal').open);ui.click('end-next');assert.equal(ui.state().stage,2);assert.equal(ui.state().playerName,'전하');assert.equal(ui.state().turn,1);assert(!ui.node('modal').open);
}
{
 const s=make();s.turn=55;const target=c(s,'hanzhong');
 for(const city of s.cities){if(city.id!==target.id&&city.owner!==s.player){for(const v of G.stationed(s,city.id)){v.troops=0;v.faction='free';}city.governor=null;city.owner=s.player;}}
 const b=G.startBattle(s,'siege',target.id);for(const u of b.units.filter(u=>u.side==='enemy'))u.hp=0;
 G.finishBattle(s,'won');assert.equal(s.status,'won');assert(s.unification);assert.equal(s.unification.turn,55);assert.equal(G.owned(s).length,s.cities.length);assert(G.validSave(s));
}
console.log('041 UI+final siege tests passed.');
