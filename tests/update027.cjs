// 027 deployment/cache and pre-mutation data validation tests, no browser required.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),vm=require('node:vm');
const ROOT=path.resolve(__dirname,'..'),html=fs.readFileSync(path.join(ROOT,'index.html'),'utf8');
const boot=html.match(/<script id="gameBootstrap">([\s\S]*?)<\/script>/)[1];
const assets=JSON.parse(boot.match(/const assets = ([\s\S]*?);\s*\/\/ ASSET_MANIFEST_END/)[1]);
assert.equal(assets.length,7);
for(const entry of assets){
 const digest='sha256-'+crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT,entry.path))).digest('base64');
 assert.equal(entry.sha256,digest,entry.path+' manifest mismatch; update index.html when editing any asset');
}
assert.match(html,/id="refreshAssets"[^>]+저장 유지/);
assert.match(boot,/const BUILD='031'/);
assert.doesNotMatch(boot,/localStorage\.(clear|removeItem|setItem)|sessionStorage\.(clear|removeItem|setItem)|caches\.delete/);

global.window=global;require('../js/sprites.js');require('../js/data.js');require('../js/game.js');
const G=Game;assert.equal(G.assertRelationData(),true);
const original=DB.families;
{
 const s=G.newGame('shu'),h=G.freeHeroes(s,'chengdu')[0];
 const before=JSON.stringify(s);delete DB.families;
 // In 026 these commands mutated the state before throwing the English TypeError.
 for(const run of [()=>G.recruit(s,h.id,'liubei'),()=>G.nextTurn(s),()=>G.startBattle(s,'hunt','chengdu',1),()=>G.processRelations(s)]){
  assert.throws(run,/게임 데이터 버전이 맞지/);assert.equal(JSON.stringify(s),before);
 }
 DB.families=original;
 const prev=DB.classUltimates;delete DB.classUltimates;
 assert.throws(()=>G.startBattle(s,'hunt','chengdu',1),/게임 데이터 버전/);assert.equal(JSON.stringify(s),before);
 DB.classUltimates=prev;
 const rng=Math.random;Math.random=()=>0.01;
 try{assert(G.recruit(s,h.id,'liubei').won);G.nextTurn(s);assert.equal(s.turn,2);assert.equal(G.startBattle(G.newGame('shu'),'hunt','chengdu',1).mode,'hunt');}
 finally{Math.random=rng;}
}
// Old data must fail at engine startup instead of allowing a partially functioning game.
{
 const old={...DB};delete old.families;delete old.build;
 const ctx={DB:old};ctx.window=ctx;vm.createContext(ctx);
 assert.throws(()=>vm.runInContext(fs.readFileSync(path.join(ROOT,'js/game.js'),'utf8'),ctx),/게임 데이터 버전/);
 assert.equal(ctx.Game,undefined);
}
function element(tag){
 return {tag,children:[],textContent:'',listeners:{},disabled:false,attrs:{},
 setAttribute(k,v){this.attrs[k]=v;},removeAttribute(k){delete this.attrs[k];},
 addEventListener(k,f){this.listeners[k]=f;},append(...nodes){this.children.push(...nodes);}};
}
async function loadBoot(failPath='',badMarker='',url='https://example.test/3star/?_refresh=123&keep=1'){
 const refresh=element('button'),app=element('main'),loaded=[],errors=[],replaced=[];
 let stored='preserved-save';
 const document={getElementById:id=>id==='app'?app:refresh,createElement:element,head:{append(el){
  const u=new URL(el.src||el.href),entry=assets.find(a=>u.pathname.endsWith(a.path));
  assert(entry);assert.equal(u.searchParams.get('v'),'044');assert.equal(el.integrity,entry.sha256);assert.equal(el.crossOrigin,'anonymous');
  if(url.includes('_refresh=123'))assert.equal(u.searchParams.get('_refresh'),'123');
  loaded.push(entry.path);
  Promise.resolve().then(()=>{
   if(entry.path===failPath){el.onerror();return;}
   const marker=entry.path===badMarker?'020':'031';
   if(entry.path==='js/data.js')ctx.DB={build:marker};
   if(entry.path==='js/game.js')ctx.Game={build:marker,assertRelationData:()=>true};
   if(entry.path==='js/battle.js')ctx.Tactics={build:marker};
   if(entry.path==='js/ui.js')ctx.GameUIBuild=marker;
   el.onload();
  });
 }}};
 const ctx={document,URL,location:{href:url,replace(u){replaced.push(u);}},Date,console:{error(...a){errors.push(a);}},localStorage:{getItem:()=>stored,setItem:()=>{throw Error('loader must never write saves');},clear:()=>{throw Error('loader must never clear saves');},removeItem:()=>{throw Error('loader must never remove saves');}}};ctx.window=ctx;vm.createContext(ctx);
 vm.runInContext(boot,ctx);
 await new Promise(r=>setImmediate(r));
 return {refresh,app,loaded,errors,replaced,stored};
}
(async()=>{
 const normal=await loadBoot();assert.deepEqual(normal.loaded,assets.map(x=>x.path));assert.equal(normal.errors.length,0);assert.equal(normal.stored,'preserved-save');
 normal.refresh.listeners.click();
 const dest=new URL(normal.replaced[0]);
 assert.equal(dest.pathname,'/3star/');assert.equal(dest.searchParams.get('keep'),'1');assert(dest.searchParams.get('_refresh')!=='123');assert.equal(normal.stored,'preserved-save');
 const stale=await loadBoot('js/data.js');
 assert.deepEqual(stale.loaded,assets.slice(0,3).map(x=>x.path));assert(stale.errors.length);assert.match(stale.app.children[0].children[1].textContent,/js\/data.js/);assert.match(stale.app.children[0].children[1].textContent,/저장/);
 const marker=await loadBoot('','js/battle.js');assert(!marker.loaded.includes('js/ui.js'));assert.match(marker.app.children[0].children[1].textContent,/js\/battle.js/);
 const noToken=await loadBoot('','','https://example.test/3star/');assert.deepEqual(noToken.loaded,assets.map(x=>x.path));
 console.log('027 tests passed: integrity manifest, cache-busting reload, preserve save, stop on mixed deployment, pre-mutation checks, successful recruit/next month/battle.');
})().catch(e=>{console.error(e);process.exitCode=1;});
