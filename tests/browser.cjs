// Optional browser integration tests. Run with Playwright installed and a local Chromium.
// Serves this directory on an ephemeral port; nothing is published externally.
const assert=require('node:assert/strict');
const http=require('node:http');
const path=require('node:path');
const fs=require('node:fs');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const key='3star_001_save_v1';
const ext={'.html':'text/html','.js':'application/javascript','.css':'text/css','.png':'image/png','.ico':'image/x-icon'};
const server=http.createServer((req,res)=>{
 const file=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);
 const target=file===root?path.join(root,'index.html'):file;
 if(!target.startsWith(root+path.sep)||!fs.existsSync(target)||!fs.statSync(target).isFile()){res.writeHead(404).end();return;}
 res.setHeader('Content-Type',ext[path.extname(target)]||'application/octet-stream');
 fs.createReadStream(target).pipe(res);
});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const url='http://127.0.0.1:'+server.address().port;
 let browser;
 try{
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
  const page=await browser.newPage({viewport:{width:1280,height:900}});const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const state=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
  const write=async s=>{await page.evaluate(([k,s])=>localStorage.setItem(k,JSON.stringify(s)),[key,s]);await page.reload();};
  const click=async(act,v)=>page.locator('[data-act="'+act+'"]'+(v!==undefined?'[data-value="'+v+'"]':'')).first().click();
  // Select through the actual game-themed trigger (the original select is hidden but keeps its value).
  const selectGame=async(selector,value)=>{
   const native=page.locator(selector).first();
   const index=await native.evaluate((el,v)=>Array.from(el.options).findIndex(o=>o.value===v),value);
   assert(index>=0,'option missing: '+value);
   assert(await native.isHidden(),'native select must not be shown');
   await native.locator('xpath=following-sibling::button[1]').click();
   const picker=page.locator('#gameSelectPicker');
   await picker.waitFor({state:'visible'});
   await picker.locator('[data-option-index="'+index+'"]').click();
   await picker.waitFor({state:'hidden'});
   assert.equal(await page.locator(selector).first().inputValue(),value);
  };

  await page.goto(url);await click('start');
  for(const viewport of [{width:390,height:720},{width:800,height:360},{width:1280,height:900}]){
   await page.setViewportSize(viewport);
   assert.equal(await page.locator('.map-pin').count(),21);
   assert(await page.locator('.map-scroll').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
   const map=await page.locator('#worldCanvas').boundingBox();
   assert(map.x>=0&&map.y>=0&&map.x+map.width<=viewport.width+1&&map.y+map.height<=viewport.height+1);
  }
  // 049: portrait map consumes the entire map-scroll box and the warning does not reflow it.
  await page.setViewportSize({width:390,height:720});
  const panelSize=async()=>({canvas:await page.locator('#worldCanvas').boundingBox(),scroll:await page.locator('.map-scroll').boundingBox(),dock:await page.locator('.command-dock').boundingBox(),note:await page.locator('.dock-note').boundingBox()});
  const before=await panelSize();
  assert(Math.abs(before.canvas.height-before.scroll.height)<=1,'portrait vertical map gap');
  assert(Math.abs(before.canvas.width-before.scroll.width)<=1,'portrait horizontal map gap');
  const commandWidths=await page.locator('.dock-actions button').evaluateAll(els=>els.map(el=>el.getBoundingClientRect().width));
  assert.equal(commandWidths.length,6);assert(Math.max(...commandWidths)-Math.min(...commandWidths)<=1);
  await page.locator('[data-select-id=mapCitySelect]').click();
  assert.equal(await page.locator('#gameSelectPicker [role=option]').count(),21);
  const pickerBox=await page.locator('#gameSelectPicker').boundingBox();
  assert(pickerBox.x>=0&&pickerBox.y>=0&&pickerBox.x+pickerBox.width<=390&&pickerBox.y+pickerBox.height<=720);
  assert(pickerBox.height<=302);
  await page.keyboard.press('Escape');assert(await page.locator('#gameSelectPicker').isHidden());
  await selectGame('#mapCitySelect','jiangzhou');
  const after=await panelSize();assert(Math.abs(after.dock.height-before.dock.height)<=1,'warning changes dock height');assert(Math.abs(after.canvas.height-before.canvas.height)<=1,'warning changes map height');
  await click('map-alert','jiangzhou');assert.match(await page.locator('#modalBody').innerText(),/주둔 장수 없음/);await click('close');await selectGame('#mapCitySelect','chengdu');
  await click('menu');await click('help');
  assert.equal(await page.locator('.help-class').count(),9);
  assert.match(await page.locator('#modalBody').innerText(),/적군 턴을 자동 진행/);
  assert.match(await page.locator('#modalBody').innerText(),/궁병/);
  await page.getByRole('button',{name:'알겠습니다'}).click();
  for(const icon of ['favicon.ico','favicon.png','apple-touch-icon.png'])assert.equal((await page.request.get(url+'/'+icon)).status(),200);
  await click('hunt');
  await page.locator('[data-select-id=dispatchDifficulty]').click();
  await page.keyboard.press('Escape');
  assert(await page.locator('#modal').isVisible(),'Escape must close only the picker');
  await selectGame('#dispatchDifficulty','2');await selectGame('#dispatchDifficulty','1');
  await click('dispatch-all');await click('dispatch-execute');
  for(const viewport of [{width:390,height:720},{width:800,height:360},{width:1280,height:900}]){
   await page.setViewportSize(viewport);
   const board=await page.locator('#battleCanvas').boundingBox(),wait=await page.locator('[data-act=wait]').boundingBox();
   assert(board.x>=0&&board.y>=0&&board.x+board.width<=viewport.width+1&&board.y+board.height<=viewport.height+1);
   assert(wait.y+wait.height<=viewport.height+1);
  }
  const initial=await state();const n=initial.battle.units.filter(u=>u.side==='ally'&&u.hp>0).length;
  for(let i=0;i<n;i++)await click('wait');
  await page.waitForFunction(k=>{const b=JSON.parse(localStorage.getItem(k)).battle;return b?.phase==='enemy'||b?.turn===2;},key);
  await page.waitForFunction(k=>{const b=JSON.parse(localStorage.getItem(k)).battle;return b?.phase==='player'&&b.turn===2;},key);
  let b=(await state()).battle;assert(b.units.filter(u=>u.side==='ally'&&u.hp>0).every(u=>!u.done&&!u.moved));
  // Old 001 save where all allies waited but the enemy button was not clicked.
  let s=await state();s.battle.units.filter(u=>u.side==='ally').forEach(u=>u.done=true);await write(s);
  await page.waitForFunction(k=>{const b=JSON.parse(localStorage.getItem(k)).battle;return b?.phase==='player'&&b.turn===3;},key);
  // Last ally uses ordinary attack; other enemies remain, so the enemy turn starts.
  s=await state();b=s.battle;b.cells.fill('grass');
  const allies=b.units.filter(u=>u.side==='ally'),enemies=b.units.filter(u=>u.side==='enemy');
  allies.forEach((u,i)=>{u.hp=u.maxHp;u.x=1;u.y=i;u.done=i!==0;u.moved=false;});
  allies[0].range=[1,1];allies[0].atk=1000;
  enemies.forEach((u,i)=>{u.hp=u.maxHp;u.x=i===0?2:b.w-1;u.y=i;u.done=false;});
  await write(s);
  await click('battle-mode','attack');
  const hit=async(x,y)=>{let rect=await page.locator('#battleCanvas').boundingBox();await page.mouse.click(rect.x+(x+.5)*rect.width/b.w,rect.y+(y+.5)*rect.height/b.h);};
  await hit(2,0);
  await page.waitForFunction(k=>{const b=JSON.parse(localStorage.getItem(k)).battle;return b?.phase==='enemy'||b?.turn===4;},key);
  await page.waitForFunction(k=>{const b=JSON.parse(localStorage.getItem(k)).battle;return b?.phase==='player'&&b.turn===4;},key);
  // Victory must take precedence over starting another enemy turn; monthly action points prevent repeat hunts.
  s=await state();b=s.battle;b.cells.fill('grass');
  b.units.filter(u=>u.side==='ally').forEach((u,i)=>{u.hp=u.maxHp;u.x=1;u.y=i;u.done=i!==0;u.moved=false;});
  const a=b.units.find(u=>u.side==='ally');a.range=[1,1];a.atk=1000;
  const living=b.units.filter(u=>u.side==='enemy'&&u.hp>0);living.forEach((u,i)=>{u.hp=i===0?1:0;u.x=2;u.y=0;});
  await write(s);await click('battle-mode','attack');await hit(2,0);
  await page.getByRole('button',{name:'천하 지도로'}).waitFor();
  assert.equal((await state()).hunts,1);
  await page.getByRole('button',{name:'천하 지도로'}).click();
  assert(await page.locator('[data-act="hunt"]').isDisabled());
  await click('hunt');assert.match(await page.locator('#modalBody').innerText(),/활동 0\/1/);await click('close');
  await click('manage-recruit','chengdu');
  await selectGame('select[data-actor-city="chengdu"]','mifang');
  assert.match(await page.locator('[data-act="recruit"][data-value="r018_020"]').innerText(),/%/);
  await click('recruit','r018_020');
  assert.match(await page.locator('#modalBody').innerText(),/등용 성공률/);
  await click('confirm');
  assert.match(await page.locator('#modalBody').innerText(),/YES · 등용 성공|NO · 등용 거절/);
  await page.getByRole('button',{name:'확인',exact:true}).click();
  assert.equal((await state()).heroes.find(h=>h.id==='mifang').lastActTurn,(await state()).turn);
  await click('next');
  await page.locator('[data-tab=map]').click();
  assert(!(await page.locator('[data-act="hunt"]').isDisabled()));
  // Mobile guide remains readable and fits horizontally.
  await page.setViewportSize({width:390,height:844});await click('menu');await click('help');
  assert(await page.locator('#modalBody').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  assert.deepEqual(errors,[]);
  console.log('Browser tests passed: favicon, help, automatic wait/attack, old saves, monthly actions, recruitment, mobile guide');
 }finally{if(browser)await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
