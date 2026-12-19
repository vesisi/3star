(() => {
'use strict';
const D=window.DB,G=window.Game,T=window.Tactics,A=document.getElementById('app'),M=document.getElementById('modal'),MB=document.getElementById('modalBody'),KEY='3star_001_save_v1';
const $=id=>document.getElementById(id);
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>Math.round(n).toLocaleString('ko-KR');
const recordText=x=>String(x??'').replace(/군량/g,'식량').replace(/행동력/g,'활동').replace(/([0-9][0-9,]*)금(?!화)/g,'금화 $1').replace(/민충성/g,'민심').replace(/농경지|경작지/g,'농지').replace(/(충성도|훈련도)(가|를|는|와|로)?/g,(_,word,particle)=>({충성도:'충성',훈련도:'훈련'}[word]+({가:'이',를:'을',는:'은',와:'과',로:'으로'}[particle]||'')));
const recordHtml=x=>esc(recordText(x));
const ic=(slug,extra='')=>'<img class="sprite-icon '+extra+'" src="assets/sprites/'+esc(slug)+'/icon.png" alt="">';
let endingOpen=false;
let s=null,tab='map',chosenCity=null,chosenHero=null,chosenFaction='shu',battleSel=null,battleMode='move',locked=false,toastTimer=0,confirmFn=null,boot=false;
try{const saved=JSON.parse(localStorage.getItem(KEY));if(G.validSave(saved))s=G.normalizeSave(saved);}catch{}
if(!s){s=G.newGame('shu');boot=true;}
chosenCity=s.location;chosenHero=G.localHeroes(s)[0]?.id||G.activeHeroes(s)[0]?.id;
function toast(msg,error=false){let t=$('toast');t.textContent=msg;t.className='show'+(error?' error':'');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.className='',3300);}
function save(announce=false){s.party=[];try{localStorage.setItem(KEY,JSON.stringify(s));if(announce)toast('현재 진행을 브라우저에 저장했습니다.');}catch{if(announce)toast('저장 공간을 사용할 수 없습니다. 설정에서 JSON 백업을 내려받으세요.',true);}}
function stateChange(fn,msg){if(s.defenseQueue?.length&&!s.battle)throw Error('침공 방어를 먼저 완료하세요.');if(s.battle)throw Error('전투가 끝난 후 실행할 수 있습니다.');if(s.status!=='playing')throw Error('게임을 새로 시작하세요.');fn();save();render();if(msg)toast(msg);}
function panel(title,body,other=''){return '<section class="panel"><div class="panel-head"><h2>'+title+'</h2>'+other+'</div><div class="panel-body">'+body+'</div></section>';}
function button(label,act,value='',cls='',disabled=false,title=''){return '<button data-act="'+act+'" data-value="'+esc(value)+'" class="'+cls+'" '+(disabled?'disabled':'')+(title?' title="'+esc(title)+'"':'')+'>'+label+'</button>';}
const actorByCity={};
function actorId(cid){const id=actorByCity[cid];return G.readyHeroes(s,cid).some(h=>h.id===id)?id:'';}
const abilityLabel={war:'무력',intel:'지력',charm:'매력'};
const byAbility=key=>(a,b)=>(b[key]??0)-(a[key]??0)||a.name.localeCompare(b.name,'ko');
function actorPicker(cid,label='담당 장수',ability='charm',forSearch=false){
 const list=G.readyHeroes(s,cid).sort(byAbility(ability)),id=actorId(cid);
 const info=h=>abilityLabel[ability]+' '+h[ability]+(ability==='charm'?' · 등용 '+G.recruitChance(h)+'%':'')+(forSearch?' · 탐색 지력 '+h.intel:'');
 return '<div class="actor-picker"><label class="form-label">'+label+'<select data-actor-city="'+esc(cid)+'" aria-label="'+label+'" '+(!list.length?'disabled':'')+'><option value="">'+(list.length?'장수를 선택하세요':'이번 달 행동 가능 장수 없음')+'</option>'+list.map(h=>'<option value="'+h.id+'" '+(id===h.id?'selected':'')+'>'+esc(h.name)+' · '+info(h)+'</option>').join('')+'</select></label><div class="subtle">행동 가능 '+list.length+'명 · 명령 1회당 활동 1 소모</div></div>';
}
function selectedActor(cid){const id=actorId(cid);if(!id)throw Error('이번 달 행동할 담당 장수를 먼저 선택하세요.');return id;}
function apText(h){if(h.capturedBy)return '포로';return G.actionPoints(s,h)?'활동 1/1':'활동 0/1'+(h.lastAction?' · '+h.lastAction:'');}
function apTag(h){if(h.capturedBy)return tag('포로','bad');return tag(G.actionPoints(s,h)?'행동 가능':'행동 완료',G.actionPoints(s,h)?'ok':'bad');}
function tag(label,cls=''){return '<span class="tag '+cls+'">'+esc(label)+'</span>';}
function vitalBars(h,compact=false){
 const v=G.vitals(h),line=(name,n,max,cls)=>'<div class="vital-line '+cls+'"><span>'+name+'</span><div class="progress '+cls+'"><i style="width:'+Math.round(100*n/max)+'%"></i></div><b>'+n+'/'+max+'</b></div>';
 return '<div class="vital-bars '+(compact?'compact':'')+'">'+line('HP',v.hp,v.maxHp,'hp')+line('MP',v.mp,v.maxMp,'mp')+line('병력',h.troops||0,G.commandCapacity(h),'troops')+line('훈련',G.city(s,h.city)?.training??40,100,'training')+'</div>';
}
function militaryBars(data){
 if(!data||data.training===undefined||data.assigned===undefined)return '<div class="subtle">병력 배정과 훈련은 최신 정찰 후 확인할 수 있습니다.</div>';
 const n=data.total??data.garrison,assigned=data.assigned,reserve=data.reserve??Math.max(0,n-assigned),training=data.training;
 return '<div class="military-summary"><div class="split"><b>총병력</b><strong class="gold">'+fmt(n)+'명</strong></div><div class="military-numbers"><span>배정 <b>'+fmt(assigned)+'명</b></span><span>미배정 <b>'+fmt(reserve)+'명</b></span></div><div class="progress troops"><i style="width:'+(n?Math.round(100*assigned/n):0)+'%"></i></div><div class="split military-training"><b>군사 훈련</b><strong class="gold">'+training+'/100</strong></div><div class="progress training"><i style="width:'+training+'%"></i></div></div>';
}
function allocateEditor(h){
 const max=G.commandCapacity(h),current=h.troops||0,reserve=G.reserveTroops(s,h.city),available=Math.min(max,current+reserve);
 return '<div class="allocate-editor"><label for="troops-'+h.id+'">지휘 병력 '+fmt(current)+' / '+fmt(max)+'명</label><div class="row"><input class="troop-number" id="troops-'+h.id+'" type="number" inputmode="numeric" min="0" max="'+available+'" step="1" value="'+current+'" aria-label="'+esc(h.name)+' 배정 병력">'+button('배정','allocate',h.id,'small primary')+button('최대','allocate-max',h.id,'small',current===available)+button('해제','allocate-zero',h.id,'small',current===0)+'</div><div class="subtle">이 성의 미배정 '+fmt(reserve)+'명 · 최대 '+fmt(available)+'명 배정 가능 · 활동 소모 없음</div></div>';
}
function loyaltyText(h){return '<span class="'+(h.loyalty>=90?'good':h.loyalty<70?'bad':'gold')+'">충성 '+h.loyalty+'</span>';}
function cityCount(c){return G.stationed(s,c.id).length;}
function worldRoster(){
 const alive=s.heroes.filter(h=>h.alive),free=alive.filter(h=>h.faction==='free'&&!h.capturedBy&&h.appeared&&h.discovered).length;
 return '<div class="stats-grid">'+stat('전체 장수',s.heroes.length+'명')+stat('발견 재야',free+'명')+stat('탐색 대기',alive.filter(h=>h.faction==='free'&&h.appeared&&!h.discovered).length+'명')+stat('미등장',alive.filter(h=>!h.appeared).length+'명')+stat('소속 장수',alive.filter(h=>h.faction!=='free').length+'명')+stat('전사 장수',(s.heroes.length-alive.length)+'명')+'</div>';
}
function cityRoster(c){
 const info=G.knownIntel(s,c.id),own=c.owner===s.player;
 if(!info)return '<div class="empty">미정찰 · 장수 이름과 충성, 재야 장수는 정찰 후 공개됩니다.</div>';
 const list=(label,arr,isFree=false)=>'<div class="roster-label">'+label+' <b>'+arr.length+'명</b></div>'+(arr.length?[...arr].sort(byAbility('charm')).map(h=>'<div class="roster-line">'+ic(D.classes[h.cls].sprite)+'<div><b>'+esc(h.name)+'</b><small>'+D.classes[h.cls].name+' · Lv.'+h.level+' · '+(isFree?'매력 '+h.charm:loyaltyText(h))+'</small><small>무력 '+h.war+' · 지력 '+h.intel+' · 매력 '+h.charm+'</small>'+(!isFree?'<small>병력 '+(h.troops===undefined?'?':fmt(h.troops)+'명')+' · 훈련 '+(info.training??'?')+'</small>':'')+'</div>'+(info.governor===h.id?tag('성주','goldtag'):'')+'</div>').join(''):'<div class="subtle">없음</div>');
 return '<div class="subtle">'+(own?'실시간 현황':dateAt(info.turn)+' 정찰 기록 · '+(G.freshIntel(s,c.id)?'유효':'갱신 필요'))+'</div><details class="info-fold" open><summary>소속 장수 '+info.officers.length+'명</summary>'+list('소속',info.officers)+'</details><details class="info-fold"><summary>재야 장수 '+info.free.length+'명</summary>'+list('재야',info.free,true)+'</details>';
}
function prisonersHtml(){
 const list=G.prisoners(s);
 return list.length?list.map(h=>{
  const own=h.capturedBy===s.player,actor=own?G.prisonerActor(s,h):null,attempted=h.lastPrisonerAttempt===s.turn,chance=G.prisonerChance(actor,h),blocked=s.status!=='playing'||!!s.defenseQueue?.length||!!s.battle;
  return '<div class="prisoner-card"><div class="prisoner-head">'+ic(D.classes[h.cls].sprite)+'<div><b>'+esc(h.name)+'</b><small>'+esc(G.city(s,h.city)?.name)+' · '+esc(G.faction(h.faction)?.name||'재야')+' · 충성 '+h.loyalty+'</small></div>'+tag(own?'억류 중':'적에게 억류',own?'goldtag':'bad')+'</div>'+(own?'<div class="subtle">'+(attempted?'이번 달 등용 시도 완료':actor?'담당 '+esc(actor.name)+' · 등용 성공률 '+chance+'% · 금화 100 / 활동 1':'현지 행동 가능 장수 없음')+'</div><div class="prisoner-actions">'+button(attempted?'시도 완료':'등용 '+(actor?chance+'%':''),'prisoner-recruit',h.id,'small primary',blocked||attempted||!actor||s.gold<100)+button('숙청','prisoner-purge',h.id,'small danger',blocked)+button('석방','release',h.id,'small',blocked)+'</div>':button('구출 금화 300','ransom',h.id,'small',blocked||s.gold<300))+'</div>';
 }).join(''):'<div class="empty">현재 포로가 없습니다.</div>';
}
function stat(label,value){return '<div class="stat"><small>'+label+'</small><b>'+value+'</b></div>';}
function logHtml(n=6){return s.log.slice(0,n).map(l=>'<div class="log-line"><small>'+dateAt(l.turn)+'</small>'+recordHtml(l.msg)+'</div>').join('')||'<div class="empty">기록이 없습니다.</div>';}
function dateAt(turn){return (190+Math.floor((turn-1)/12))+'년 '+((turn-1)%12+1)+'월';}
function relText(id){if(id===s.player)return '아군';if(id==='neutral')return '독립';return ({neutral:'중립',truce:'화친',allied:'동맹',war:'적대'}[G.relation(s,id).type]||'중립');}
function renderTop(){
 let f=G.faction(s.player), count=G.activeHeroes(s).length, ready=G.activeHeroes(s).filter(h=>G.actionPoints(s,h)).length;
 $('date').innerHTML='<b style="color:'+f.color+'">'+esc(s.lord)+'</b> <span>'+(s.stage>1?s.stage+'단계 · ':'')+dateAt(s.turn)+'</span>';
 $('resourceBar').innerHTML=[['●','금화',s.gold],['▨','식량',s.food]].map(([icon,label,v])=>'<div class="resource" title="'+label+'"><span class="r-icon">'+icon+'</span><small>'+label+'</small><b>'+fmt(v)+'</b></div>').join('')+button('♟ '+ready+'/'+count+' · ⚑ '+G.owned(s).length+'/'+s.cities.length,'resources','','hud-more');
 $('nextBtn').disabled=!!s.battle||!!s.defenseQueue?.length||s.status!=='playing'||locked;
 const top=$('topbar')||document.querySelector?.('.topbar');if(top)top.hidden=!!s.battle;const tabs=$('tabs');if(tabs)tabs.hidden=!!s.battle;
 A.className=s.battle?'mode-battle':tab==='map'?'mode-map':'mode-menu';
 document.querySelectorAll('[data-tab]').forEach(x=>{x.classList.toggle('active',x.dataset.tab===tab&&!s.battle);x.disabled=!!s.battle;});
}
const financeLabel={gold:'금화',food:'식량'};
function signed(n){return (n>=0?'+':'')+fmt(n);}
function financeTable(m,actual=false){return '<div class="finance-table"><div class="finance-row finance-heading"><b>자원</b><b>생산</b><b>고정지출</b><b>순증감</b></div>'+Object.keys(financeLabel).map(k=>'<div class="finance-row"><b>'+financeLabel[k]+'</b><span>'+fmt(m.revenue[k])+'</span><span>−'+fmt(m.revenue[k]-m.net[k])+'</span><b class="'+(m.net[k]>=0?'good':'bad')+'">'+signed(m.net[k])+'</b></div>').join('')+'</div>'+(actual?'<div class="subtle">지난 달 명령 지출 · '+Object.keys(financeLabel).map(k=>financeLabel[k]+' '+fmt(m.previousExpenses[k])).join(' · ')+'</div>':'<div class="subtle">월 봉록 금화 '+fmt(m.salary)+' · 식량 유지비 '+fmt(m.upkeep)+'</div>');}
function showBudget(){const m=G.monthlyBudget(s);showModal('월간 재정 보고서',(s.monthReport?'<h3>'+dateAt(s.monthReport.turn)+' 실제 정산</h3>'+financeTable(s.monthReport,true):'')+'<h3>다음 달 예상</h3>'+financeTable(m)+'<p class="subtle">이번 달 명령 지출 · '+Object.keys(financeLabel).map(k=>financeLabel[k]+' '+fmt(s.expenses[k])).join(' · ')+'</p>'+button('확인','close','','full primary'));}
function showResources(){
 let inc=G.income(s),mil=G.militarySummary(s),hs=G.activeHeroes(s);
 showModal('세력 자원 및 현황','<div class="stats-grid">'+Object.entries(inc).map(([k,v])=>stat(financeLabel[k],fmt(s[k])+' <span class="good">+'+fmt(v)+'</span>')).join('')+stat('보유 성',G.owned(s).length+' / '+s.cities.length)+stat('행동 가능',hs.filter(h=>G.actionPoints(s,h)).length+' / '+hs.length+'명') +stat('월 봉록','금화 '+fmt(hs.length*5))+'</div>'+militaryBars(mil)+button('월간 재정 보고서','finance','','full')+worldRoster());
}
function showMenu(){showModal('게임 메뉴','<div class="menu-grid">'+button('도움말','help')+button('저장','save')+button('월간 재정','finance')+button('설정·백업','settings')+button('전체화면 전환','fullscreen')+'</div>');}
function compactHero(h){let v=G.vitals(h); return '<div class="mini-hp"><span>HP '+v.hp+'/'+v.maxHp+'</span><div class="progress hp"><i style="width:'+100*v.hp/v.maxHp+'%"></i></div></div>';}
let lastOwnCity=s.location,dispatchDraft=null,cityView='develop',recruitSort='charm',heroFilter='all',heroSort='charm',heroReadyOnly=false,bulkRewardIds=new Set(),skillPreview=null;
const openFolds=new Set();
function foldKey(key){return 'data-fold="'+key+'"'+(openFolds.has(key)?' open':'');}
let transferDraft=null;
function beginTransfer(cid){
 if(G.city(s,cid)?.owner!==s.player)throw Error('아군 성을 선택하세요.');
 transferDraft={from:cid,to:'',ids:new Set()};showTransfer();
}
function showTransfer(){
 const d=transferDraft;if(!d)return;
 const origin=G.city(s,d.from),destinations=G.neighbors(d.from).map(id=>G.city(s,id)).filter(c=>c?.owner===s.player);
 if(origin?.owner!==s.player)throw Error('출발 성을 확인하세요.');
 if(!destinations.some(c=>c.id===d.to))d.to='';
 const stationed=G.stationed(s,d.from),ready=G.readyHeroes(s,d.from),available=new Set(ready.map(h=>h.id));
 d.ids=new Set([...d.ids].filter(id=>available.has(id)));
 const group=ready.filter(h=>d.ids.has(h.id)),cost=G.transferGroupCost(group),soldiers=group.reduce((n,h)=>n+(h.troops||0),0);
 const rows=[...stationed].sort((a,b)=>Number(available.has(b.id))-Number(available.has(a.id))||byAbility('charm')(a,b)).map(h=>{
  const ok=available.has(h.id),selected=d.ids.has(h.id);
  return '<div class="transfer-officer">'+ic(D.classes[h.cls].sprite)+'<div><b>'+esc(h.name)+'</b> <small>'+D.classes[h.cls].name+' · 병력 '+fmt(h.troops||0)+'명 · '+(ok?'활동 1/1':'행동 불가')+'</small></div>'+button(ok?(selected?'✓ 선택':'선택'):'불가','transfer-toggle',h.id,'small '+(selected?'selected':''),!ok||!d.to)+'</div>';
 }).join('');
 const scroll=$('transferRoster')?.scrollTop||0;
 showModal('부대 이동 · '+esc(origin.name),'<div class="transfer-route"><div><span class="subtle">출발 성</span><b>'+esc(origin.name)+'</b></div><span aria-hidden="true">→</span><label class="form-label">도착 성<select id="transferDestination" '+(!destinations.length?'disabled':'')+'><option value="">'+(destinations.length?'도착 성 선택':'인접 아군 성 없음')+'</option>'+destinations.map(c=>'<option value="'+c.id+'" '+(d.to===c.id?'selected':'')+'>'+esc(c.name)+' · 장수 '+G.stationed(s,c.id).length+'명</option>').join('')+'</select></label></div><div class="split transfer-heading"><b>이동 장수 '+group.length+'/'+ready.length+'명</b><div class="row">'+button('전체 선택','transfer-all','','small',!d.to||!ready.length||group.length===ready.length)+button('해제','transfer-clear','','small',!group.length)+'</div></div><div id="transferRoster" class="transfer-roster">'+(rows||'<div class="empty">출발 성에 장수가 없습니다.</div>')+'</div><div class="transfer-total"><b>장수 '+group.length+'명 · 병력 '+fmt(soldiers)+'명</b><span class="'+(G.canPay(s,cost)?'gold':'bad')+'">식량 '+fmt(cost.food)+' / '+fmt(s.food)+'</span></div><p class="subtle">배정 병력은 장수와 함께 이동합니다. 이동 장수만 활동 1 소모.</p><div class="modal-footer">'+button('취소','close','','small')+button('이동 실행','transfer-execute','','primary',!d.to||!group.length||!G.canPay(s,cost))+'</div>');
 const roster=$('transferRoster');if(roster)roster.scrollTop=scroll;
}
function showCityDetail(cid){let c=G.city(s,cid),i=G.knownIntel(s,cid);showModal(c.name+' · 성 정보','<div class="stats-grid">'+stat('세력',esc(G.faction(c.owner).name))+stat('특산품',esc(D.items.find(it=>it.id===G.specialty(c.id)).name)+' -15%')+stat('소속 장수',cityCount(c)+'명')+stat('재야',i?i.free.length+'명':'미정찰')+(i?stat('주둔군',fmt(i.garrison)+'명')+stat('인구',fmt(i.pop))+stat('민심',i.loyalty+'%')+stat('성벽','Lv.'+i.wall)+stat('농지','Lv.'+i.farm)+stat('시장','Lv.'+i.trade)+stat('병영','Lv.'+i.barracks):'')+'</div>'+(i?militaryBars(i):'')+button('장수 명단','city-roster',cid,'full'));}
function showCityRoster(cid){let c=G.city(s,cid);showModal(c.name+' · 장수 명단',cityRoster(c)+(c.owner===s.player?button('재야 장수 등용','manage-recruit',cid,'primary full'):button('정찰·등용·회유','mission',cid,'primary full')));}
function setFullscreen(){let d=document.documentElement;if(!d||!d.requestFullscreen){toast('이 브라우저는 전체화면을 지원하지 않습니다. 가로로 돌려 주세요.',true);return;}let result=document.fullscreenElement?document.exitFullscreen():d.requestFullscreen();Promise.resolve(result).catch(()=>toast('전체화면 전환을 지원하지 않는 브라우저입니다.',true));closeModal();}
function tabButtons(items,active,act){return '<div class="subtabs">'+items.map(([id,label])=>button(label,act,id,active===id?'selected':'')).join('')+'</div>';}
function viewSection(id,current,body){return '<div class="view-section" '+(id!==current?'hidden':'')+'>'+body+'</div>';}
function render(){renderTop();if(s.battle){renderBattle(true);return;}T.stop();if(tab==='map')renderMap();else if(tab==='city')renderCity();else if(tab==='heroes')renderHeroes();else if(tab==='diplomacy')renderDiplomacy();else A.innerHTML=panel('천하 연대기',logHtml(80));}
// Map warnings live in the same status row whether or not an alert is active.
function mapAlert(c){
 if(!c||c.owner!==s.player)return null;
 const incoming=Object.entries(s.raids||{}).filter(([,q])=>q.to===c.id).map(([id])=>G.faction(id)?.name||id);
 const active=(s.defenseQueue||[]).filter(q=>q.to===c.id).map(q=>G.faction(q.faction)?.name||q.faction);
 if(active.length)return {kind:'raid',label:'⚠ 침공 중',message:'현재 침공 중 · '+active.join(', ')+(incoming.length?' / 다음 달 침공 경보 · '+incoming.join(', '):'')};
 if(incoming.length)return {kind:'raid',label:'⚠ 침공 예고',message:'다음 달 침공 경보 · '+incoming.join(', ')};
 const risk=G.cityRisk(s,c);
 if(risk==='empty')return {kind:'empty',label:'! 무인',message:'주둔 장수 없음 · 장수를 이동시키거나 등용하여 성을 방어하세요.'};
 if(risk==='weak')return {kind:'weak',label:'△ 방어 취약',message:'국경 방어 취약 · 병력과 성벽을 보강하세요.'};
 return null;
}
function showMapAlert(cid){
 const c=G.city(s,cid),alert=mapAlert(c);
 if(!c||!alert)return;
 showModal(esc(c.name)+' · 경보','<div class="'+(alert.kind==='raid'?'raid-alert':'risk-alert')+'">'+esc(alert.message)+'</div><div class="modal-footer">'+button('확인','close','','primary small')+'</div>');
}
function renderMap(){
 let cur=G.city(s,s.location),sel=G.city(s,chosenCity)||cur;if(!sel)return;chosenCity=sel.id;
 let f=G.faction(sel.owner),own=sel.owner===s.player,ready=G.readyHeroes(s,sel.id).length,intel=G.knownIntel(s,sel.id);if(own)lastOwnCity=sel.id;
 const blocked=s.status!=='playing'||!!s.defenseQueue?.length;
 let pins=s.cities.map(c=>'<button class="map-pin '+(G.cityRisk(s,c)?'risk-'+G.cityRisk(s,c)+' ':'')+(c.id===sel.id?'chosen ':'')+(G.neighbors(sel.id).includes(c.id)?'adjacent':'')+'" style="left:clamp(20px,'+c.x+'%,calc(100% - 20px));top:clamp(12px,'+c.y+'%,calc(100% - 12px));--pin:'+G.faction(c.owner).color+'" data-act="select-city" data-value="'+c.id+'" aria-label="'+c.name+' '+G.faction(c.owner).name+'"><i class="pin-fort"></i><span class="pin-name">'+c.name+' <span class="pin-count">'+cityCount(c)+'</span>'+(G.cityRisk(s,c)?'<span class="pin-warning">'+(G.cityRisk(s,c)==='raid'?'⚠':G.cityRisk(s,c)==='empty'?'!':'△')+'</span>':'')+'</span></button>').join('');
 let actions='';
 if(own){actions+=button('성 경영','manage',sel.id,'primary')+button('⚔ 사냥','hunt',sel.id,'primary',blocked)+button('⚔ 성 공략','siege-from',sel.id,'danger',blocked)+button('부대 이동','transfer',sel.id,'',blocked)+button('객잔·약방','rest',sel.id)+button('재야 등용','manage-recruit',sel.id);}
 else{actions+=button('⚔ 성 공략','siege',sel.id,'danger',blocked)+button('정찰·등용','mission',sel.id,'primary');if(sel.owner!=='neutral')actions+=button('외교','open-dip',sel.owner);}
 const alert=mapAlert(sel),note=own?'행동 가능 '+ready+'명 · 배정 병력 '+fmt(G.assignedTroops(s,sel.id))+'명':'';
 const pendingDefense=s.defenseQueue?.[0];
 const alertSlot=pendingDefense?button('⚠ 방어전','defense','','dock-alert alert-raid',false,(G.city(s,pendingDefense.to)?.name||'아군 성')+' · 침공 방어전'):alert?button(alert.label,'map-alert',sel.id,'dock-alert alert-'+alert.kind,false,alert.message):own?'<span class="dock-alert alert-clear">경보 없음</span>':'<span class="dock-alert alert-clear" aria-hidden="true"></span>';
 let state=s.unification&&G.owned(s).length===s.cities.length?button('천하통일','ending','','small ending-tag'):s.status==='lost'?'<span class="tag bad">멸망</span>':'';
 let options=s.cities.map(c=>'<option value="'+c.id+'" '+(sel.id===c.id?'selected':'')+'>'+c.name+' · '+G.faction(c.owner).name+'</option>').join('');
 let legend=D.factions.map(fa=>'<span><i class="dot" style="background:'+fa.color+'"></i>'+fa.name.split(' · ')[0]+'</span>').join('');
 A.innerHTML='<div class="world-layout"><section class="panel world-board"><div class="game-bar"><b>천하 지도</b><span>선택 성 '+esc(sel.name)+' · '+G.owned(s).length+'/'+s.cities.length+'성</span>'+button('전체 현황','city-overview','','small')+'</div><div class="map-scroll"><div class="map-stage"><canvas id="worldCanvas" aria-label="천하 지도"></canvas>'+pins+'</div></div><div class="world-legend">'+legend+'<span class="risk-key">⚠ 침공 · ! 무인 · △ 취약</span></div></section><aside class="command-dock panel"><div class="dock-city"><div class="split"><h2><i class="dot" style="background:'+f.color+'"></i>'+esc(sel.name)+'</h2>'+state+'<span class="tag '+(own?'ok':'')+'">'+relText(sel.owner)+'</span></div>'+'<select id="mapCitySelect" aria-label="도시 선택">'+options+'</select><div class="dock-stats"><span>장수 <b>'+cityCount(sel)+'</b></span><span>재야 <b>'+(intel?intel.free.length:'?')+'</b></span><span>병력 <b>'+(intel?fmt(intel.garrison):'?')+'</b></span></div><div class="subtle">'+(intel?'훈련 '+(intel.training??'?')+' · 성벽 '+intel.wall:'미정찰')+'</div></div><div class="dock-actions '+(own?'own-actions':'foreign-actions')+'">'+actions+'</div><div class="dock-links">'+button('성 정보','city-detail',sel.id)+button('장수 명단','city-roster',sel.id)+button('원정 명령','mission',sel.id)+button('포로 '+G.prisoners(s).length,'prisoner-list')+'</div>'+'<div class="subtle dock-note"><span class="dock-note-copy" title="'+esc(note)+'">'+esc(note)+'</span>'+alertSlot+'</div>'+'</aside></div>';
 WorldMap.render(s,sel.id);
}
const buildNames={farm:['농지','식량 생산','▦'],trade:['시장','금화 생산','▤'],wall:['성벽','수비 방어력','▧'],barracks:['병영','징병·훈련 효율','⚑']};
function costText(cost){return Object.entries(cost).filter(([,v])=>v>0).map(([k,v])=>financeLabel[k]+' '+fmt(v)).join(' · ');}
function renderCity(){let c=G.city(s,chosenCity);if(!c||c.owner!==s.player)c=G.city(s,contextCity());chosenCity=c.id;if(c.owner===s.player)lastOwnCity=c.id;let inCity=G.activeHeroes(s).filter(h=>h.city===c.id).sort(byAbility('charm')),free=G.freeHeroes(s,c.id);
 if(['war','intel','charm'].includes(recruitSort))free=[...free].sort(byAbility(recruitSort));
 let actor=G.hero(s,actorId(c.id)),training=G.trainingCost(c),options=G.owned(s).map(x=>'<option value="'+x.id+'" '+(x.id===c.id?'selected':'')+'>'+x.name+'</option>').join('');
 let builds=Object.entries(buildNames).map(([k,[n,d,icon]])=>{let cost=G.upgradeCost(c,k,actor),desc=k==='wall'?d+' +'+G.wallDefense(c)+' → +'+G.wallDefense({...c,wall:Math.min(10,c.wall+1)}):k==='barracks'?d+' · '+G.draftAmount(c)+'명':d;return '<div class="building building-compact"><div class="building-label"><b>'+icon+' '+n+' <span class="gold">Lv.'+c[k]+'</span></b><small>'+desc+'</small></div>'+button(c[k]>=10?'최고 단계':'개발 · '+costText(cost),'upgrade',c.id+'|'+k,'small',c[k]>=10||!actor||!G.canPay(s,cost))+'</div>';}).join('');
 let freeHtml=free.length?free.map(h=>'<div class="party-card">'+ic(D.classes[h.cls].sprite)+'<div><b>'+h.name+'</b><small>'+D.classes[h.cls].name+' · <b class="gold">매력 '+h.charm+'</b> · 무력 '+h.war+' · 지력 '+h.intel+'</small></div>'+button('등용 금화 100'+(actor?' · '+G.recruitChance(actor,h,s)+'%':''),'recruit',h.id,'small primary',!actor||s.gold<100)+'</div>').join(''):'<div class="empty">현재 재야장수가 없습니다.</div>';
 let governor=c.governor?G.hero(s,c.governor)?.name:null;let stationed=inCity.map(h=>'<div class="party-card">'+ic(D.classes[h.cls].sprite)+'<div><b>'+h.name+'</b><small>'+D.classes[h.cls].name+' · Lv.'+h.level+' · <b class="gold">매력 '+h.charm+'</b></small><small>'+loyaltyText(h)+' · '+apText(h)+'</small>'+vitalBars(h,true)+'</div>'+button(c.governor===h.id?'성주':'임명','appoint',c.id+'|'+h.id,'small',c.governor===h.id||!G.actionPoints(s,h))+'</div>').join('')||'<div class="empty">주둔 장수가 없습니다.</div>';
 let header='<div class="city-hud"><div><h2>'+esc(c.name)+' · 성 경영</h2><span class="subtle">성주 '+esc(governor||'미임명')+' · '+esc(G.faction(c.owner).name)+'</span></div><select id="citySelect" aria-label="관리할 도시">'+options+'</select></div><div class="city-summary">'+stat('장수',inCity.length+'명')+stat('재야',free.length+'명')+stat('병력',fmt(c.garrison)+'명')+stat('훈련',c.training+'/100')+stat('인구',fmt(c.pop))+stat('민심',c.loyalty+'%')+'</div>'+actorPicker(c.id,'담당 장수',cityView==='develop'?'intel':cityView==='army'?'war':'charm',cityView==='recruit');
 let army=militaryBars(G.militarySummary(s,c.id))+'<div class="split"><div><b>정규군 모집</b><div class="subtle">금화 90 · 식량 75 / +'+G.draftAmount(c)+'명</div></div>'+button('징병','troops',c.id,'primary',!actor||!G.canPay(s,{gold:90,food:75}))+'</div><div class="divider"></div><div class="split"><div><b>군사 훈련</b><div class="subtle">금화 '+training.gold+' · 식량 '+training.food+' · 활동 1<br>'+(actor?'훈련 +'+G.trainingGain(c,actor):'담당 장수를 선택하세요')+'</div></div>'+button('훈련','train',c.id,'primary',!actor||!c.garrison||c.training>=100||!G.canPay(s,training))+'</div><div class="divider"></div>'+button('남은 병력 자동 배정','allocate-auto',c.id,'full small',!G.reserveTroops(s,c.id)||!inCity.some(h=>h.troops<G.commandCapacity(h)))+'<details class="info-fold" '+foldKey('army-allocate')+'><summary>장수별 병력 배정</summary>'+[...inCity].sort(byAbility('war')).map(h=>'<div class="allocation-card"><div class="row">'+ic(D.classes[h.cls].sprite)+'<b>'+esc(h.name)+'</b>'+tag('무력 '+h.war,'goldtag')+tag('훈련 '+c.training)+'</div>'+allocateEditor(h)+'</div>').join('')+'</details>';
 let recruit='<div class="split recruit-toolbar"><div class="subtle">'+(actor?'등용 담당 <b class="gold">'+esc(actor.name)+'</b> · 성공률 '+G.recruitChance(actor)+'% (기본)':'담당 장수를 먼저 선택하세요.')+' · 금화 100 / 활동 1</div><select id="recruitSort" aria-label="재야 장수 정렬">'+[['charm','매력 순'],['war','무력 순'],['intel','지력 순'],['default','기본 순서']].map(([k,n])=>'<option value="'+k+'" '+(recruitSort===k?'selected':'')+'>'+n+'</option>').join('')+'</select></div><div class="split search-row"><span class="subtle">인재 소문 '+G.hiddenHeroes(s,c.id).length+'건 · '+(actor?'담당 지력 '+actor.intel:'지력 높은 장수로 탐색')+'</span>'+button('인재 탐색 금화 20','discover',c.id,'small',!actor||s.gold<20||!G.hiddenHeroes(s,c.id).length)+'</div><div class="recruit-grid">'+freeHtml+'</div>';
 A.innerHTML='<section class="panel city-screen"><div class="panel-body">'+header+tabButtons([['develop','개발'],['army','군사'],['recruit','등용 '+free.length],['officers','장수 '+inCity.length]],cityView,'city-view')+viewSection('develop',cityView,'<div class="split search-row"><span class="subtle">지력에 따라 개발 비용 최대 25% 절감</span>'+button('객잔·약방','rest',c.id,'small')+'</div><div class="cards">'+builds+'</div><div class="auto-row"><b>성주 자동 경영</b>'+[['none','수동'],['develop','시설 개발'],['train','군사 훈련'],['recruit','인재 등용'],['draft','징병'],['balanced','균형 운영']].map(([id,label])=>button(label,'auto-order',c.id+'|'+id,c.autoOrder===id?'selected small':'small')).join('')+'<small>다음 달 성주의 활동과 자원을 사용합니다.</small></div>')+viewSection('army',cityView,panel('병력 모집 · 군사 훈련',army))+viewSection('recruit',cityView,recruit)+viewSection('officers',cityView,'<div class="recruit-grid">'+stationed+'</div>')+'</div></section>';

}
function renderHeroes(){const previousScroll=$('heroList')?.scrollTop||0;let all=G.activeHeroes(s).sort(byAbility(heroSort)),list=all.filter(h=>(heroFilter==='all'||h.city===heroFilter)&&(!heroReadyOnly||G.actionPoints(s,h)));let h=list.find(x=>x.id===chosenHero)||list[0]||all.find(x=>x.id===chosenHero)||all[0];if(!h){A.innerHTML=panel('장수 및 장비','<div class="empty">활동 가능한 장수가 없습니다.</div>')+panel('포로 관리',prisonersHtml());return;}chosenHero=h.id;let st=G.stats(h),power=G.combatPower({...st,troops:h.troops||0,training:G.city(s,h.city)?.training??40});
 let listHtml=list.map(x=>'<button class="hero-card '+(x.id===h.id?'active':'')+'" data-act="hero-select" data-value="'+x.id+'">'+ic(D.classes[x.cls].sprite)+'<div><div class="hero-name-row"><b>'+esc(x.name)+'</b>'+apTag(x)+'</div><small>Lv.'+x.level+' · '+D.classes[x.cls].name+' · '+G.city(s,x.city)?.name+'</small><small><b class="gold">'+({war:'무력',intel:'지력',charm:'매력',loyalty:'충성',level:'레벨'}[heroSort])+' '+x[heroSort]+'</b>'+(heroSort==='loyalty'?'':' · '+loyaltyText(x))+'</small></div></button>').join('')||'<div class="empty full">조건에 맞는 장수가 없습니다.</div>';
 let equipment=Object.entries(h.equip).map(([type,v])=>{let opts='<option value="">장착 해제</option>'+D.items.filter(it=>it.type===type&&((s.inventory[it.id]||0)>0||it.id===v)).map(it=>'<option value="'+it.id+'" '+(it.id===v?'selected':'')+'>'+it.name+' · '+it.desc+' (보유 '+(s.inventory[it.id]||0)+')'+(it.id===v?' [장착]':'')+'</option>').join('');return '<div class="equip-slot"><b>'+({weapon:'무기',armor:'갑옷',horse:'명마',relic:'보물'}[type])+'</b><select data-equip="'+type+'" aria-label="'+type+'">'+opts+'</select></div>';}).join('');
 let shop=D.items.map(it=>'<div class="item-card"><div class="item-glyph">'+it.icon+'</div><div><b>'+it.name+'</b><small>'+it.desc+' · 보유 '+(s.inventory[it.id]||0)+(G.specialty(contextCity())===it.id?' · 특산품 -15%':'')+'</small></div>'+button('금화 '+fmt(G.shopPrice(contextCity(),it.id)),'buy',it.id,'small',s.gold<G.shopPrice(contextCity(),it.id))+'</div>').join('');
 let classOpts=Object.entries(D.classes).map(([key,c])=>'<option value="'+key+'" '+(key===h.cls?'selected':'')+'>'+c.name+' · 이동 '+c.move+'</option>').join('');
 let rewardOptions=D.items.filter(it=>it.type!=='consumable'&&s.inventory[it.id]>0).map(it=>'<option value="'+it.id+'">'+esc(it.name)+' · 충성 +'+G.rewardGain(s,h,it)+' · 보유 '+s.inventory[it.id]+'</option>').join('');
 let rewardBlock='<div class="reward-block"><div class="split"><b>충성 '+h.loyalty+'/100</b>'+tag(h.loyalty>=100?'회유 불가':'포상 가능',h.loyalty>=100?'ok':'goldtag')+'</div><div class="progress loyalty"><i style="width:'+h.loyalty+'%"></i></div><div class="buttons">'+button('포상 금화 80 · 충성 +'+G.rewardGain(s,h),'gift',h.id,'',s.gold<80||h.loyalty>=100)+'</div><div class="row"><select id="rewardItem" aria-label="포상할 상품">'+(rewardOptions||'<option value="">보유 상품 없음</option>')+'</select>'+button('상품 포상','reward',h.id,'small',!rewardOptions||h.loyalty>=100)+'</div><p class="subtle">성주의 매력이 높을수록 포상 충성이 더 많이 오릅니다. 포상과 장비 지급은 활동을 소비하지 않습니다.</p></div>';
 let traitInfo=({명의:'회복 기술 HP 효과 +15%',인덕:'필살기 회복 MP 효과 증가',용맹:'전투 공격 +4%',지략:'전투 방어 +1',교섭:'원정 관문 포획 위험 -2%p',내정가:'농지·시장 개발 시 인구 +20',근면:'전투 공격 +2%'})[G.officerTrait(h)],special=G.ultimateFor(h),relations=G.related(s,h),meritNames={battles:'전투 참가',defeats:'적 격파',hunts:'사냥 승리',sieges:'공성 승리',defenses:'방어 승리',recruits:'등용 성공',development:'시설 개발',training:'군사 훈련',drafts:'징병'},extra='<div class="officer-feature"><div class="split"><b>특성 · '+esc(G.officerTrait(h))+'</b>'+tag(G.leaderOf(s,h.faction)?.id===h.id?'군주':'장수')+'</div><p class="subtle">'+esc(traitInfo)+'</p><p><b class="gold">필살기 '+esc(special.name)+'</b> · MP '+special.cost+' · 전투당 1회<br>'+esc(special.desc)+' · '+rangeText(special.range)+'</p>'+(h.grudgeFaction?'<p class="bad">복수의 결의 · '+esc(G.faction(h.grudgeFaction)?.name||'적군')+' 상대 공격 +10%</p>':'')+'</div><details class="info-fold" '+foldKey('hero-merits')+'><summary>장수 공적</summary><div class="stats-grid">'+Object.entries(meritNames).map(([k,n])=>stat(n,(h.merits?.[k]||0)+'회')).join('')+'</div></details><details class="info-fold" '+foldKey('hero-history')+'><summary>개인 연대기</summary>'+((h.history||[]).map(e=>'<div class="log-line"><small>'+dateAt(e.turn)+'</small>'+recordHtml(e.msg)+'</div>').join('')||'<div class="subtle">이번 업데이트 이후 기록됩니다.</div>')+'</details><details class="info-fold" '+foldKey('hero-relations')+'><summary>가족 · 의형제 · 추천 인맥 '+relations.length+'명</summary>'+(relations.map(v=>'<div class="roster-line"><div><b>'+esc(v.name)+'</b><small>'+v.kind+' · '+(!v.alive?'전사':!v.appeared?'미등장':v.faction==='free'?'재야':esc(G.faction(v.faction)?.name))+'</small></div></div>').join('')||'<p class="subtle">등록된 특별 인맥 없음</p>')+'</details>';
 let detail='<div class="hero-detail"><div class="detailtop">'+ic(st.sprite)+'<div><h2>'+esc(h.name)+' <span class="hero-level">Lv.'+h.level+'</span></h2><div class="row">'+tag(st.name,h.injured?'bad':'ok')+tag(G.trait(h))+tag(G.officerTrait(h))+apTag(h)+'</div><span class="subtle">'+G.city(s,h.city)?.name+' · 충성 '+h.loyalty+(h.injured?' · 부상 '+h.injured+'개월':'')+'</span></div></div><div class="hero-core"><div class="vital-detail">'+vitalBars(h)+'</div><div class="hero-core-stats">'+stat('무력',h.war)+stat('지력',h.intel)+stat('매력',h.charm)+stat('활동',G.actionPoints(s,h)+'/1')+'</div></div><div class="hero-xp"><span>EXP</span><div class="progress"><i style="width:'+100*h.xp/(h.level*70)+'%"></i></div><b>'+h.xp+'/'+h.level*70+'</b></div><div class="hero-actions">'+button('객잔·약방','rest',h.city,'small')+'</div><div class="hero-fold-grid"><details class="info-fold" '+foldKey('hero-allocate')+'><summary>지휘 병력 배정 · '+fmt(h.troops||0)+'/'+G.commandCapacity(h)+'</summary>'+allocateEditor(h)+'</details><details class="info-fold" '+foldKey('hero-reward')+'><summary>충성 포상 · '+h.loyalty+'/100</summary>'+rewardBlock+'</details><details class="info-fold" '+foldKey('hero-stats')+'><summary>능력치 상세 · 공격 '+power.atk+' / 방어 '+power.def+'</summary><div class="hero-stats">'+stat('활동',G.actionPoints(s,h)+'/1')+stat('무력',h.war)+stat('지력',h.intel)+stat('매력',h.charm)+stat('이동',st.move)+stat('지휘 한도',G.commandCapacity(h)+'명')+stat('최대 HP',st.hp)+stat('출전 공격',power.atk)+stat('출전 방어',power.def)+stat('최대 MP',st.mp)+stat('배정 병력',fmt(h.troops||0)+'명')+stat('훈련',(G.city(s,h.city)?.training??40)+'/100')+'</div><p class="subtle">특수기술 · <b class="gold">'+st.skill+'</b> · MP '+st.cost+' / 일반 공격 '+rangeText(st.range)+' / '+skillHelp(st)+' / '+st.desc+'</p></details><details class="info-fold" '+foldKey('hero-class')+'><summary>병종 전직</summary><div class="row"><select id="classSelect">'+classOpts+'</select>'+button('전직 · 금화 120','class',h.id,'small',s.gold<120||!G.actionPoints(s,h))+'</div></details><details class="info-fold" '+foldKey('hero-equip')+'><summary>장비 장착</summary>'+equipment+'</details><details class="info-fold" '+foldKey('hero-features')+'><summary>특성 · 필살기 '+esc(special.name)+'</summary>'+extra+'</details></div></div>';
 A.innerHTML='<div class="big-layout hero-layout">'+panel('보유 장수 · '+all.length+'명','<div class="hero-toolbar"><span class="subtle">행동 가능 '+all.filter(h=>G.actionPoints(s,h)).length+'명</span><div class="hero-filters"><select id="heroFilter" aria-label="장수 주둔지 필터"><option value="all" '+(heroFilter==='all'?'selected':'')+'>전체 성</option>'+G.owned(s).filter(c=>all.some(h=>h.city===c.id)).map(c=>'<option value="'+c.id+'" '+(heroFilter===c.id?'selected':'')+'>'+c.name+'</option>').join('')+'</select><select id="heroSort" aria-label="장수 정렬">'+[['war','무력순'],['intel','지력순'],['charm','매력순'],['loyalty','충성순'],['level','레벨순']].map(([id,label])=>'<option value="'+id+'" '+(heroSort===id?'selected':'')+'>'+label+'</option>').join('')+'</select></div><div class="hero-bulk-actions">'+button(heroReadyOnly?'✓ 행동 가능만':'행동 가능만','hero-ready','','small '+(heroReadyOnly?'selected':''))+button('일괄 포상','bulk-reward','','small')+button('병력 자동 배정','allocate-all','','small')+button('빈 성주 임명','appoint-all','','small')+'</div></div><div id="heroList" class="hero-list">'+listHtml+'</div>')+panel('장수 상세',list.length?detail:'<div class="empty">조건에 맞는 장수를 선택하세요.</div>')+'</div><div class="hero-spacer"></div>'+'<details class="panel info-fold" '+foldKey('hero-shop')+'><summary>장비·약방 상점 · '+esc(G.city(s,contextCity()).name)+'</summary><div class="shop-grid">'+shop+'</div></details><details class="panel info-fold" '+foldKey('hero-prisoners')+'><summary>포로 관리</summary>'+prisonersHtml()+'</details>';
 const heroList=$('heroList');if(heroList)heroList.scrollTop=previousScroll;
}
function showBulkReward(reset=false){const eligible=G.activeHeroes(s).filter(h=>h.loyalty<100&&G.city(s,h.city)?.owner===s.player).sort((a,b)=>a.loyalty-b.loyalty);if(reset)bulkRewardIds.clear();bulkRewardIds=new Set([...bulkRewardIds].filter(id=>eligible.some(h=>h.id===id)));const cost=80*bulkRewardIds.size,scroll=$('bulkRewardRoster')?.scrollTop||0;showModal('장수 일괄 포상','<div class="split"><b>선택 '+bulkRewardIds.size+'명 · 금화 '+fmt(cost)+'</b><div class="row">'+button('전체','bulk-all','','small',!eligible.length)+button('해제','bulk-clear','','small',!bulkRewardIds.size)+'</div></div><div id="bulkRewardRoster" class="transfer-roster">'+(eligible.map(h=>'<div class="transfer-officer">'+ic(D.classes[h.cls].sprite)+'<div><b>'+esc(h.name)+'</b><small>'+G.city(s,h.city).name+' · 충성 '+h.loyalty+' → '+Math.min(100,h.loyalty+G.rewardGain(s,h))+'</small></div>'+button(bulkRewardIds.has(h.id)?'✓ 선택':'선택','bulk-toggle',h.id,'small '+(bulkRewardIds.has(h.id)?'selected':''))+'</div>').join('')||'<div class="empty">포상할 장수가 없습니다.</div>')+'</div><div class="modal-footer">'+button('취소','close','','small')+button('포상 실행','bulk-execute','','primary',!cost||s.gold<cost)+'</div>');const roster=$('bulkRewardRoster');if(roster)roster.scrollTop=scroll;}
function contextCity(){return G.city(s,lastOwnCity)?.owner===s.player?lastOwnCity:s.location;}
function renderDiplomacy(){const noActor=!actorId(contextCity()),others=D.factions.filter(f=>f.id!==s.player&&f.id!=='neutral'),alive=others.filter(f=>s.cities.some(c=>c.owner===f.id)),fallen=others.filter(f=>!alive.includes(f));
 const cards=alive.map(f=>{const r=G.relation(s,f.id),n=s.cities.filter(c=>c.owner===f.id).length,lord=G.leaderOf(s,f.id);return '<div class="dip-card dip-compact"><div class="dip-heading"><b><i class="dot" style="background:'+f.color+'"></i> '+esc(f.name.split(' · ')[0])+' · '+esc(lord?.name||f.lord)+'</b><span class="subtle">'+n+'성</span>'+tag(relText(f.id),r.type==='war'?'bad':r.type==='allied'||r.type==='truce'?'ok':'')+'</div><div class="dip-relation"><span>우호 '+r.value+'/100</span><div class="progress"><i style="width:'+r.value+'%"></i></div>'+(r.until?'<span>'+Math.max(0,r.until-s.turn)+'개월</span>':'')+'</div><div class="dip-actions">'+button('선물 금화 120','dip',f.id+'|gift','',noActor||s.gold<120)+button('화친 금화 100','dip',f.id+'|peace','',noActor||r.value<35||s.gold<100)+button('동맹 금화 200','dip',f.id+'|ally','',noActor||r.value<65||s.gold<200)+button('교역 금화 100','dip',f.id+'|trade','',noActor||!['truce','allied'].includes(r.type)||s.gold<100)+button('선전포고','dip',f.id+'|war','danger',noActor||r.type==='war')+'</div></div>';}).join('');
 A.innerHTML=panel('제후 외교','<div class="dip-actor">'+actorPicker(contextCity(),'외교 담당 장수')+'</div><div class="dip-grid">'+(cards||'<div class="empty">남은 외교 세력이 없습니다.</div>')+'</div>'+(fallen.length?'<details class="info-fold fallen-factions"><summary>멸망 세력 '+fallen.length+'개</summary>'+fallen.map(f=>'<span class="tag">'+esc(f.name)+' · 멸망</span>').join(' ')+'</details>':'')+'<small class="subtle">화친 6개월 · 동맹 12개월 · 선전포고로 협정 해제</small>');
}
function showModal(title,body,close=true){endingOpen=false;MB.innerHTML='<div class="modal-head"><h2>'+title+'</h2>'+(close?button('✕','close','','quiet small'):'')+'</div><div class="modal-body">'+body+'</div>';if(!M.open)M.showModal();}
function showCityOverview(){
 const rows=s.cities.map(c=>{const info=G.knownIntel(s,c.id);return '<button class="city-overview-line" data-act="inspect-city" data-value="'+c.id+'"><div><b>'+esc(c.name)+'</b><small>'+esc(G.faction(c.owner).name)+'</small></div><span>장수 <b>'+cityCount(c)+'</b></span><span>재야 <b>'+(info?info.free.length:'?')+'</b></span><span>병력 <b>'+(info?fmt(info.garrison):'?')+'</b>'+(info?.training!==undefined?'<small>배정 '+fmt(info.assigned)+' · 훈련 '+info.training+'</small>':'')+'</span>'+tag(c.owner===s.player?'아군':info?G.freshIntel(s,c.id)?'정찰':'오래된 정보':'미정찰',c.owner===s.player?'ok':'')+'</button>';}).join('');
 showModal('전체 성별 장수 현황','<p>소속 장수 수는 공개됩니다. 재야 명단과 충성은 아군 성 또는 정찰 기록에서 확인합니다.</p>'+worldRoster()+'<div class="city-overview">'+rows+'</div>');
}
let missionCity=null,missionOfficer='';
function showMission(cid,officer=''){
 const c=G.city(s,cid);if(!c)throw Error('도시를 확인하세요.');
 missionCity=cid;const actors=G.missionActors(s,cid),a=actors.find(h=>h.id===officer);missionOfficer=a?.id||'';
 const info=G.knownIntel(s,cid),fresh=G.freshIntel(s,cid),own=c.owner===s.player;
 const actorOptions=actors.map(h=>'<option value="'+h.id+'" '+(a?.id===h.id?'selected':'')+'>'+h.name+' · '+G.city(s,h.city).name+' · '+G.roadDistance(h.city,cid)+'구간 · 매력 '+h.charm+' · 지력 '+h.intel+(h.equip.horse?' · '+(h.equip.horse==='redhorse'?'적운마':'준마'):h.cls==='cavalry'?' · 기병':'')+'</option>').join('');
 const costInfo=kind=>{if(!a)return '담당 장수 선택 필요';const cost=G.missionCost(a,cid,kind);const risk=G.gateRisk(s,a,cid,kind);return '금화 '+cost.gold+' · 식량 '+cost.food+' · 관문 포획 '+risk+'%';};
 const cannot=kind=>!a||!G.canPay(s,G.missionCost(a,cid,kind));
 const rows=(arr,kind)=>arr.length?arr.map(h=>{let chance=a?(kind==='poach'?G.poachChance(a,h,s):G.recruitChance(a,G.hero(s,h.id),s)):null;return '<div class="mission-row">'+ic(D.classes[h.cls].sprite)+'<div><b>'+esc(h.name)+'</b><small>'+D.classes[h.cls].name+' · '+(kind==='poach'?loyaltyText(h):'무력 '+h.war+' · 지력 '+h.intel+' · 매력 '+h.charm)+'</small><small>'+(chance===null?'장수를 선택하세요':chance?'관문 통과 후 성공률 '+chance+'%':'회유 불가')+' · '+costInfo(kind)+'</small></div>'+button(kind==='poach'?'회유':'등용','mission-attempt',kind+'|'+h.id,'small primary',cannot(kind)||!fresh||chance===0)+'</div>';}).join(''):'<div class="empty">대상 장수가 없습니다.</div>';
 const scoutButton=own?'':'<div class="mission-row"><div><b>성 정찰</b><small>'+costInfo('scout')+' · 정찰 성공 정보 3개월간 유효</small></div>'+button('정찰 출발','mission-attempt','scout|'+cid,'primary',cannot('scout'))+'</div>';
 showModal(c.name+' 원정 명령','<p>아군 성의 장수 1명을 지정하여 왕복 원정을 보냅니다. 도보 1구간, 기병·준마 2구간, 적운마 3구간까지 가능합니다. 관문에 붙잡히면 포로가 됩니다.</p><label class="form-label">파견 장수<select id="missionActor" '+(!actors.length?'disabled':'')+'><option value="">'+(actors.length?'장수를 선택하세요':'원정 가능한 장수 없음')+'</option>'+actorOptions+'</select></label>'+(a?'<p class="subtle">출발: '+G.city(s,a.city).name+' · 활동 1 소모 · 성공한 장수는 출발 성으로 합류합니다.</p>':'')+scoutButton+(info?'<div class="divider"></div><h3>재야 장수 '+info.free.length+'명</h3>'+rows(info.free,'recruit')+(!own?'<div class="divider"></div><h3>상대 세력 장수 '+info.officers.length+'명</h3>'+rows(info.officers,'poach'):'')+(!fresh?'<p class="bad">정찰 기록이 오래되어 다시 정찰해야 합니다.</p>':''):'<div class="empty">정찰 후 등용 및 회유 대상이 나타납니다.</div>'));
}
function runMission(value){
 const [kind,id]=value.split('|'),a=G.hero(s,missionOfficer),cid=missionCity;
 if(!a||!G.missionActors(s,cid).some(h=>h.id===a.id))throw Error('파견할 장수를 먼저 선택하세요.');
 if(kind!=='scout'&&G.hero(s,id)?.city!==cid)throw Error('대상 장수가 이동했습니다. 다시 정찰하세요.');
 const title=kind==='scout'?'정찰':kind==='poach'?'회유':'등용';
 const risk=G.gateRisk(s,a,cid,kind),cost=G.missionCost(a,cid,kind);
 confirm(title+' 원정',esc(a.name)+' · '+esc(G.city(s,cid).name)+'<br>활동 1 · 금화 '+cost.gold+' · 식량 '+cost.food+' · 포획 위험 '+risk+'%',()=>{
  let result;stateChange(()=>{result=kind==='scout'?G.scout(s,cid,a.id):kind==='poach'?G.poach(s,id,a.id):G.recruit(s,id,a.id);});
  showModal(result.captured?'관문에 잡힘 · 포로':result.won?title+' 성공':title+' 거절','<p>'+esc(result.msg)+'</p><p class="subtle">시도한 장수의 이번 달 활동은 소모되었습니다.</p><div class="modal-footer">'+button('도시 정보 보기','inspect-city',cid,'primary')+'</div>');
 },'원정 출발');
}
function closeModal(){endingOpen=false;dispatchDraft=null;transferDraft=null;if(M.open)M.close();confirmFn=null;}
function confirm(title,msg,fn,positive='확인'){confirmFn=fn;showModal(title,'<p>'+msg+'</p><div class="modal-footer">'+button('취소','close','','')+button(positive,'confirm','','primary')+'</div>');}
function showEnding(){
 if(!s.unification||s.battle)return;
 const u=s.unification,n=s.cities.length;
 const stage=s.stage;
 showModal('천하통일 · '+stage+'단계','<section class="ending-screen"><img class="ending-art" src="assets/ending-peace.svg?v=041" alt="평화로운 들판, 소달구지에 누워 웃는 청년"><div class="ending-copy"><h3>태평성대</h3><p>'+dateAt(u.turn)+', <b>'+esc(s.playerName)+'</b> 님이 천하를 통일하였습니다.</p></div><div class="ending-stats"><span>성 <b>'+n+'/'+n+'</b></span><span>승리 <b>'+fmt(u.wins)+'</b></span><span>장수 <b>'+fmt(u.heroes)+'</b></span></div><h4>연대기</h4><div class="ending-log" tabindex="0" aria-label="통일 연대기">'+s.log.filter(l=>l.turn<=u.turn).map(l=>'<div class="ending-entry"><small>'+dateAt(l.turn)+'</small><span>'+recordHtml(l.msg)+'</span></div>').join('')+'</div><div class="ending-actions">'+button('계속 통치','end-continue')+button('다음 단계 시작','end-next','','primary')+'</div></section>',false);
 endingOpen=true;
}
function resetView(){
 for(const k of Object.keys(actorByCity))delete actorByCity[k];
 boot=false;locked=false;chosenCity=lastOwnCity=s.location;chosenHero=G.localHeroes(s)[0]?.id;heroFilter='all';heroReadyOnly=false;skillPreview=null;battleSel=null;tab='map';closeModal();save();render();
}
function showStart(){showModal('천하의 주인을 선택하십시오','<h1 class="welcome">삼별천하</h1><p>400명의 장수가 등장하는 천하. 소수의 장수로 출발하여 시대별로 재야 인재를 발굴하고 세력을 키우세요.</p><div class="choose-grid">'+D.factions.filter(f=>f.id!=='neutral').map(f=>'<button class="choose '+(chosenFaction===f.id?'selected':'')+'" style="--fc:'+f.color+'" data-act="choose-faction" data-value="'+f.id+'"><strong>'+f.name+'</strong><span>'+f.desc+'</span></button>').join('')+'</div><label class="form-label">나의 군주 이름 (선택)<input id="lordName" placeholder="공란이면 역사 군주 이름 사용" maxlength="18"></label><div class="modal-footer">'+button('새 천하 시작','start','','primary')+'</div>',!boot);}
function rangeText(r){return r[0]===r[1]?(r[0]===0?'자신':r[0]+'칸'):r.join('–')+'칸';}
function skillHelp(u){
 const spec=G.skillRange(u);if(!spec)return '';
 const target=spec.target==='self'?'자신':spec.target==='ally'?'자신/아군':'적';
 if(u.kind==='guard')return '자신의 받는 피해 약 44% 감소 (다음 아군 턴까지)';
 if(u.kind==='heal')return '자신/아군 0–3칸 · 체력 회복';
 if(u.kind==='fire')return '적 1–4칸 · 대상 중심 + 상하좌우 1칸 범위 피해';
 if(u.kind==='splash')return '적 1칸 · 대상 중심 + 상하좌우 1칸 범위 피해';
 return target+' '+rangeText(spec.range)+' · '+({strike:'강력한 연격',charge:'강력한 돌격',pierce:'방어를 일부 무시'}[u.kind]||'특수 공격');
}
function rangeMini(r){
 const radius=4;
 let cells='';
 for(let y=-radius;y<=radius;y++)for(let x=-radius;x<=radius;x++){
  let d=Math.abs(x)+Math.abs(y);cells+='<i class="'+(d===0?'origin':d>=r[0]&&d<=r[1]?'in-range':'')+'"></i>';
 }
 return '<div class="range-mini" aria-hidden="true">'+cells+'</div>';
}
function help(){
 const classes=Object.values(D.classes).map(c=>'<div class="help-class"><div class="help-class-top">'+ic(c.sprite)+'<div><b>'+esc(c.name)+'</b><small>이동 '+c.move+' · 일반 공격 '+rangeText(c.range)+'</small></div>'+rangeMini(c.range)+'</div><p><b class="gold">'+esc(c.skill)+'</b> · MP '+c.cost+'<br>'+skillHelp(c)+'</p><p>'+esc(c.desc)+'</p></div>').join('');
 showModal('게임 도움말','<section class="help-section"><h3>1. 사냥 출전</h3><ol><li>천하 지도에서 사냥할 아군 성을 선택합니다.</li><li>사냥 또는 성 공략을 누르고 출발 성의 행동 가능한 장수를 최대 5명 직접 선택합니다.</li><li><b>사냥</b> → 초급/중급/고급 → 장수 선택 → 출전을 누릅니다. 성 공략에서는 인접한 목표 성과 출발 성을 확인합니다. 기본 식량 40 + 장수 1명당 10을 소모합니다. 정규군은 출전하지 않고 병력 손실도 없습니다.</li><li>몬스터를 모두 쓰러뜨리면 경험치, 금화, 식량 및 장비를 획득합니다. 출전 장수는 승패나 퇴각 여부와 관계없이 이번 달 행동을 완료합니다. 남은 장수로 다시 출전하거나 다음 달에 다시 사냥하세요.</li></ol></section><section class="help-section"><h3>2. 전투 조작</h3><ol><li>아군 장수 또는 전투 장수 카드를 선택합니다. 파란 칸은 이동할 수 있는 위치입니다. 숲·언덕은 이동력을 더 소모하고 물·바위·성벽은 통과할 수 없습니다.</li><li>한 턴에 이동 1회 후 일반 공격, 기술 또는 대기 중 하나를 선택할 수 있습니다. 이동하지 않고 바로 공격해도 됩니다. 이동 직후 <b>↶ 이동 취소</b>를 누르면 이전 칸과 이동 기회가 복구됩니다. 공격·기술·대기·약 사용 이후에는 취소할 수 없습니다.</li><li><b>공격</b>을 누르면 붉은색으로 전체 사거리가 표시됩니다. 테두리가 진한 적 칸을 누르면 공격합니다. 기술을 누르면 스킬 사거리(공격 빨강/지원 초록) 및 가능한 효과 범위가 나타납니다. 범위 기술은 대상 선택 시 실제 효과 범위가 강조되며 같은 대상을 다시 선택하거나 범위 기술 실행을 누릅니다.</li><li>공격·기술·대기 후 다음 장수가 자동 선택됩니다. <b>모든 살아 있는 아군의 행동이 끝나면 적군 턴을 자동 진행합니다.</b> 대기를 선택하면 HP·MP가 각 최대치의 10%(올림) 회복됩니다. 다음 달에도 살아 있는 등장 장수들의 HP·MP가 10%씩 회복됩니다. 전투 종료 시 남은 HP·MP가 유지됩니다. 남은 장수를 생략하고 싶다면 적군 턴 진행 버튼을 누릅니다.</li><li>사냥은 적 전멸, 공성전은 적 성주(◆) 격파 또는 적 전멸이 승리 조건입니다. 아군 전멸 또는 35턴 초과 시 패배합니다.</li></ol></section><section class="help-section"><h3>3. 병종별 공격 범위 및 기술</h3><p>사거리는 상하좌우로 이동하는 칸 수의 합(가로 거리 + 세로 거리)입니다. 대각선도 두 칸 거리로 계산하며 방향을 바꿀 필요는 없습니다. 예를 들어 사거리 1은 바로 상하좌우 4칸, 사거리 2는 대각선 인접 칸까지 포함합니다. 일반 공격은 사거리 내 적 한 명에게 적용됩니다.</p><div class="help-legend"><span><i class="legend-origin"></i>내 장수</span><span><i class="legend-range"></i>일반 공격 가능 칸</span></div><div class="help-classes">'+classes+'</div><p>이동력은 장비(명마)에 따라 늘어날 수 있습니다. 방진·철벽은 자기 자신, 회복술은 아군 또는 자신을 누릅니다. 궁병의 일반 공격은 바로 옆 1칸을 공격할 수 없습니다.</p></section><section class="help-section"><h3>4. 월별 장수 활동</h3><p>모든 장수는 매월 활동 1을 얻습니다. 사냥·공성·이동은 참여 장수 전원, 개발·징병·등용·회유·정찰·외교는 지정 담당 장수, 성주 임명·병종 전직은 해당 장수의 활동을 각각 1 소모합니다. 금화 및 상품 포상, 장비 구매·장착·해제는 활동 소모가 없습니다. 행동 완료 장수는 다음 달까지 어떤 임무도 수행할 수 없습니다. 성 선택·출전 장수 선택·정보 확인은 활동을 소모하지 않습니다.</p><p>신규 게임은 전체 400명 중 22명만 각 세력에 소속되어 있고, 나머지 378명은 190년부터 239년까지 시대별로 등장합니다. 시작 시 각 성에 2명씩 나타나고 일부 인재는 탐색으로 발견해야 합니다. 기존 등용 방식으로 한 명씩 영입할 수 있습니다. 능력치는 게임용이며 역사·문학 인물과 창작 장수가 함께 등장합니다.</p><p>등용은 성 경영의 담당 장수를 선택한 뒤 재야 장수의 등용을 누르세요. 성공률은 담당 장수의 매력이 높을수록 높아집니다. 성공하든 거절당하든 금화 100과 활동이 소모됩니다. 등용된 장수는 다음 달부터 행동 가능합니다. 지도에서 다른 성을 선택하고 정찰·등용 또는 원정 명령을 선택하세요. 정찰 성공 시 재야 장수와 상대 장수의 충성이 공개되며 3개월 안에 원정 등용/회유할 수 있습니다. 도보 1구간, 기병·준마 2구간, 적운마 3구간입니다. 포획되면 포로가 되어 구출 전까지 출전하지 못합니다. 적도 같은 방식으로 아군을 회유하거나 관문에서 붙잡힐 수 있습니다. 충성이 100이면 회유되지 않습니다. 포로는 장수 관리 또는 지도에서 확인할 수 있습니다.</p></section><section class="help-section"><h3>5. 총병력 · 지휘 병력 · 군사훈련</h3><p>성 경영에서 총병력, 배정 병력, 미배정 병력을 확인하고 장수별 지휘 병력을 입력하거나 최대·해제·자동 배정을 이용하세요. 배정 변경은 활동을 소모하지 않습니다. 장수의 최대 지휘 병력은 무력·지력 및 레벨에 따라 증가합니다. 총병력에는 배정 병력이 이미 포함되어 있습니다.</p><p>군사 훈련은 담당 장수 1명을 지정하여 금화와 식량을 소비하고 해당 성 병력의 평균 훈련을 올립니다. 담당 장수는 월간 활동 1을 사용합니다. 징병하면 신병이 미배정으로 추가되고 기존 평균 훈련이 낮아질 수 있습니다. 훈련과 병력은 공격력·방어력에 영향을 주고 훈련은 피해 시 병력 손실도 줄여 줍니다.</p><p>공성에 참가하는 장수의 배정 병력 합계가 50명 이상이어야 합니다. 사냥은 정규군과 무관한 개인 전투입니다. 공성전 병력은 피해를 입으면 감소하며 전투가 끝나면 성 총병력에 실제 반영됩니다. 부대 이동은 지도에서 출발 성을 선택한 후 이동할 인접 아군 성과 행동 가능한 장수를 선택합니다. 전투의 5명 제한과 달리 이동할 장수는 제한 없이 지정할 수 있습니다. 배정 병력과 장수가 함께 이동하며 선택한 장수만 활동을 사용합니다. 점령 시 살아남은 출전 부대가 함께 이동합니다. HP 회복술은 잃은 병력을 복원하지 않습니다.</p></section><section class="help-section"><h3>6. 능력치와 회복</h3><p>무력은 공격·군사훈련, 지력은 개발 비용 절감·마법·정찰·인재 탐색, 매력은 등용·회유·외교에 영향을 줍니다. 성주의 매력은 장수 포상 충성에 영향을 줍니다. 객잔은 금화 30으로 장수 1명을 완전히 회복시키며 회복약(HP +50, 금화 50)과 기력약(MP +30, 금화 30)은 전투 상세에서도 사용 가능합니다. 월 봉록은 장수 1명당 금화 5입니다. 성별 특산품은 15% 할인됩니다. 성주 자동 경영은 다음 달의 활동과 자원을 소비하며 적의 침공은 한 달 전에 경보를 표시합니다.</p><h3>7. 천하통일</h3><p>성을 개발하고 병사를 모집하며, 장수 등용·전직·장비 장착·외교를 활용하세요. 다음 달마다 자원 생산 및 AI 세력의 활동이 진행됩니다. 인접한 적성을 공략하여 21개 도시를 모두 점령하면 천하통일입니다. 저장은 현재 브라우저에 자동으로 유지되며 설정에서 JSON 백업을 내려받을 수 있습니다.</p></section><section class="help-section"><h3>방어전과 장수 인연</h3><p>침공이 실제 발생하면 방어 명령을 선택합니다. 건강한 현지 장수 전원은 활동 사용 여부와 관계없이 참여하고, 인접 성의 지원군을 추가할 수 있습니다. 방어전은 적 전멸 또는 35턴 방어 성공 시 승리합니다. 자동 방어도 가능합니다.</p><p>특수 필살기는 MP를 소모하며 장수마다 한 전투에 한 번 사용할 수 있습니다. 가족·의형제는 함께 출전하면 연계 효과를 얻습니다. 등장한 가족 장수는 자동 합류하고, 추천 인재는 등용 확률이 높아집니다. 장수 상세에서 가족, 특성, 공적을 확인하세요. 성주 자동 경영에서 등용·징병·균형 운영을 선택할 수 있습니다.</p></section><section class="help-section"><h3>포로·재정·장수 관리</h3><p>포로는 현지 행동 가능한 매력 높은 장수가 월 1회 등용을 시도합니다. 금화 100과 활동 1을 소모하며, 숙청은 영구 사망, 석방은 원 소속으로 귀환합니다. 멸망한 세력의 포로는 재야가 됩니다. 성벽은 단계당 수비 방어 +2, 점령 직후 민심에 따라 생산량과 징병 수가 줄어듭니다. 자원 현황에서 월간 재정 보고서를 확인하고 장수 목록에서 정렬·일괄 포상·병력 자동 배정·빈 성주 임명을 이용하세요.</p></section><div class="modal-footer">'+button('알겠습니다','close','','primary')+'</div>');
}
function settings(){showModal('설정 및 저장 데이터','<p>진행은 이 브라우저에 자동 저장됩니다. 제목 옆 휴지통은 최신 파일 갱신용이며 저장 데이터를 삭제하지 않습니다. 다른 기기로 이전하려면 저장 파일을 내보낸 뒤 불러오세요.</p><div class="buttons">'+button('JSON 백업 다운로드','export','','primary')+button('JSON 불러오기','import','','',locked)+button('새 게임','new','','danger',locked)+'</div><div class="divider"></div><p class="subtle">버전 031 · 포로 / 경제 / UI / 이동 취소 / 범위 미리보기<br>역사 인물 기반 독자 능력치 및 독자 지도. 픽셀 리소스: 제공된 Tiny RPG Character Asset Pack 01 v2.0.</p>');}
function showHealing(cid){const c=G.city(s,cid);if(c?.owner!==s.player)throw Error('아군 성에서만 회복할 수 있습니다.');const list=G.activeHeroes(s).filter(h=>h.city===cid);showModal(c.name+' · 객잔·약방','<div class="subtle">객잔: 장수 1명 금화 30, HP·MP 완전 회복. 회복약은 전투에서도 사용 가능하며, 성에서는 활동 소모 없음.</div><div class="heal-shop">'+['hp_potion','mp_potion'].map(id=>{const it=D.items.find(it=>it.id===id);return button(it.name+' · 금화 '+it.cost+' · 보유 '+(s.inventory[id]||0),'buy-medicine',cid+'|'+id,'small',s.gold<it.cost);}).join('')+'</div><div class="heal-roster">'+(list.map(h=>{const v=G.vitals(h);return '<div class="heal-row">'+ic(D.classes[h.cls].sprite)+'<div><b>'+esc(h.name)+'</b><small>HP '+v.hp+'/'+v.maxHp+' · MP '+v.mp+'/'+v.maxMp+'</small></div><div class="heal-buttons">'+button('객잔 금화 30','heal',h.id+'|inn','small primary',s.gold<30||v.hp===v.maxHp&&v.mp===v.maxMp&&!h.injured)+button('HP약','heal',h.id+'|hp_potion','small',!s.inventory.hp_potion||v.hp===v.maxHp)+button('MP약','heal',h.id+'|mp_potion','small',!s.inventory.mp_potion||v.mp===v.maxMp)+'</div></div>';}).join('')||'<div class="empty">이 성에 장수가 없습니다.</div>')+'</div>');}
function beginDispatch(mode,cid,fromEnemy=false){
 if(s.battle||s.defenseQueue?.length||s.status!=='playing')throw Error('침공 방어 또는 현재 전투를 먼저 완료하세요.');
 const c=G.city(s,cid);if(!c||((c.owner===s.player)===fromEnemy))throw Error('출발 성과 목표 성을 확인하세요.');
 const origins=fromEnemy?G.neighbors(cid).filter(id=>G.city(s,id)?.owner===s.player):[];
 dispatchDraft={mode,from:fromEnemy?(origins.includes(lastOwnCity)?lastOwnCity:origins.length===1?origins[0]:''):cid,to:mode==='hunt'||fromEnemy?cid:'',fixed:fromEnemy?'target':'origin',difficulty:1,ids:new Set()};
 showDispatch();
}
function showDispatch(){
 const d=dispatchDraft;if(!d)return;
 const hunt=d.mode==='hunt',origin=G.city(s,d.from),target=G.city(s,d.to);
 const candidates=hunt?[]:G.neighbors(d.fixed==='target'?d.to:d.from).map(id=>G.city(s,id)).filter(c=>d.fixed==='target'?c.owner===s.player:c.owner!==s.player);
 const select=(id,label,value)=>'<label class="form-label">'+label+'<select id="'+id+'" '+(!candidates.length?'disabled':'')+'><option value="">'+(candidates.length?'성 선택':'인접 성 없음')+'</option>'+candidates.map(c=>'<option value="'+c.id+'" '+(value===c.id?'selected':'')+'>'+esc(c.name)+'</option>').join('')+'</select></label>';
 const fixed=(label,c)=>'<div><span class="subtle">'+label+'</span><b>'+esc(c?.name||'')+'</b></div>';
 const route=hunt?fixed('사냥 지역',origin):'<div class="transfer-route">'+(d.fixed==='target'?select('dispatchOrigin','출발 성',d.from):fixed('출발 성',origin))+'<span>→</span>'+(d.fixed==='origin'?select('dispatchTarget','목표 성',d.to):fixed('목표 성',target))+'</div>';
 const ready=origin?.owner===s.player?G.readyHeroes(s,d.from):[],available=new Set(ready.map(h=>h.id));
 d.ids=new Set([...d.ids].filter(id=>available.has(id)));
 const group=[...d.ids].map(id=>G.hero(s,id)),cost=G.battleGroupCost(d.mode,group),troops=group.reduce((n,h)=>n+(h.troops||0),0);
 const validRoute=hunt?!!origin:!!origin&&!!target&&origin.owner===s.player&&target.owner!==s.player&&G.neighbors(origin.id).includes(target.id);
 const peaceful=!hunt&&target&&['truce','allied'].includes(G.relation(s,target.owner).type);
 const rows=(origin?.owner===s.player?G.stationed(s,d.from):[]).sort((a,b)=>Number(available.has(b.id))-Number(available.has(a.id))||byAbility('war')(a,b)).map(h=>{
  const ok=available.has(h.id),selected=d.ids.has(h.id),v=G.vitals(h);
  return '<div class="transfer-officer">'+ic(D.classes[h.cls].sprite)+'<div><b>'+esc(h.name)+'</b> <small>'+D.classes[h.cls].name+' · HP '+v.hp+'/'+v.maxHp+' · '+(ok?'활동 1/1':'활동 0/1 · 행동 불가')+'</small><small>무력 '+h.war+' · 배정 병력 '+fmt(h.troops||0)+'명</small></div>'+button(ok?(selected?'✓ 선택':'선택'):'불가','dispatch-toggle',h.id,'small '+(selected?'selected':''),!ok||!validRoute||(!selected&&group.length>=5))+'</div>';
 }).join('');
 const scroll=$('dispatchRoster')?.scrollTop||0;
 const difficulty=hunt?'<label class="form-label">사냥 난이도<select id="dispatchDifficulty">'+[[1,'초급'],[2,'중급'],[3,'고급']].map(([n,name])=>'<option value="'+n+'" '+(d.difficulty===n?'selected':'')+'>'+name+'</option>').join('')+'</select></label>':'';
 const reason=!validRoute?'출발 성과 목표 성을 먼저 선택하세요.':peaceful?'화친·동맹을 해제해야 공격할 수 있습니다.':!ready.length?'이번 달 행동 가능한 장수가 없습니다.':!group.length?'출전 장수를 선택하세요.':!hunt&&troops<50?'공략에는 배정 병력 합계 50명 이상이 필요합니다.':!G.canPay(s,cost)?'식량이 부족합니다.':'';
 showModal(hunt?'주변 사냥 · '+esc(origin?.name):'성 공략',route+difficulty+'<div class="split transfer-heading"><b>출전 장수 '+group.length+'/5명</b><div class="row">'+button('최대 5명 선택','dispatch-all','','small',!validRoute||!ready.length||group.length===Math.min(5,ready.length))+button('해제','dispatch-clear','','small',!group.length)+'</div></div><div id="dispatchRoster" class="transfer-roster">'+(rows||'<div class="empty">출발 성을 선택하거나 주둔 장수를 확인하세요.</div>')+'</div><div class="transfer-total"><b>장수 '+group.length+'명'+(hunt?'':' · 병력 '+fmt(troops)+'명')+'</b><span class="'+(G.canPay(s,cost)?'gold':'bad')+'">식량 '+fmt(cost.food)+' / '+fmt(s.food)+'</span></div><p class="subtle">선택한 장수만 활동 1 소모 · '+(hunt?'정규군 미출전':'선택 장수의 배정 병력만 출전, 미배정 병력은 성에 잔류')+'</p>'+(reason?'<p class="subtle">'+esc(reason)+'</p>':'')+'<div class="modal-footer">'+button('취소','close','','small')+button('출전','dispatch-execute','','primary',!!reason)+'</div>');
 const roster=$('dispatchRoster');if(roster)roster.scrollTop=scroll;
}
function executeDispatch(){skillPreview=null;const d=dispatchDraft;if(!d)throw Error('출전 명령을 선택하세요.');G.startBattleFrom(s,d.mode,d.from,d.to,[...d.ids],d.difficulty);closeModal();battleSel=G.living(s.battle,'ally')[0]?.id;battleMode='move';save();render();}
function showDefense(){const o=G.defenseOptions(s);if(!o)return;const {q,home,from,local,supports,attack,food}=o;showModal(home.name+' 침공 · 방어 명령','<div class="raid-alert">'+esc(G.faction(q.faction).name)+' · '+esc(from.name)+'에서 침공군 '+fmt(attack)+'명 출전</div><div class="stats-grid">'+stat('현지 장수',local.length+'명 전원')+stat('현지 병력',fmt(home.garrison)+'명')+stat('성벽',home.wall+'단계')+stat('훈련',home.training+'/100')+'</div><p class="subtle">현지 건강한 장수는 행동 완료 상태여도 모두 출전합니다. 방어 승리 시 성을 지키며, 패배 시 성을 잃습니다.</p><h3>인접 성 지원군</h3>'+(supports.map(x=>'<div class="split support-row"><div><b>'+esc(x.city.name)+'</b><div class="subtle">'+x.group.length+'명 · 식량 '+fmt(x.food)+'</div></div>'+button(s.supportCities.includes(x.city.id)?'지원 취소':'지원 요청','defense-support',x.city.id,s.supportCities.includes(x.city.id)?'selected':'')+'</div>').join('')||'<p class="subtle">지원 가능한 인접 성 없음</p>')+'<div class="modal-footer">'+button('자동 방어','defense-auto','','',s.food<food)+button('직접 방어전 · 식량 '+fmt(food),'defense-start','','primary',s.food<food)+'</div>');}
function launchDefense(){skillPreview=null;G.startDefense(s);closeModal();battleSel=G.readyAllies(s.battle)[0]?.id;battleMode='move';save();render();if(s.battle.outcome)completeIf();}
function battleSidebar(){
 const b=s.battle,u=b.units.find(x=>x.id===battleSel&&x.hp>0),ready=G.readyAllies(b).length,active=b.phase==='player'&&!locked&&!b.outcome,act=!!u&&u.side==='ally'&&!u.done&&active;
 let info=u?'<div class="selected-unit">'+ic(u.sprite)+'<div><b>'+esc(u.name)+'</b><small>'+D.classes[u.cls]?.name+(b.mode!=='hunt'?' · 병력 '+(u.troops??0)+' · 훈련 '+(u.training??0):' · 개인 사냥')+'</small>'+(u.bond?'<small class="gold">연계 · '+esc(u.bond)+'</small>':'')+'</div>'+button('상세','battle-detail','','small')+'</div><div class="battle-meters"><div><span>HP '+u.hp+'/'+u.maxHp+'</span><div class="progress hp"><i style="width:'+100*u.hp/u.maxHp+'%"></i></div></div><div><span>MP '+u.mp+'/'+u.maxMp+'</span><div class="progress mp"><i style="width:'+(u.maxMp?100*u.mp/u.maxMp:0)+'%"></i></div></div></div>':'<div class="subtle">아군 장수를 선택하세요.</div>';
 let controls='<div class="battle-controls">'+button('이동','battle-mode','move',battleMode==='move'?'selected':'',!act||u.moved)+button('공격','battle-mode','attack',battleMode==='attack'?'selected':'',!act)+button(esc(u?.skill||'기술')+(u?.cost?' '+u.cost+'MP':''),'battle-mode','skill',battleMode==='skill'?'selected':'',!act||!u.kind||u.mp<u.cost)+button(esc(u?.ultimate?.name||'필살기')+(u?.ultimate?' '+u.ultimate.cost+'MP':''),'battle-mode','ultimate',battleMode==='ultimate'?'selected ultimate-button':'ultimate-button',!act||!u.ultimate||u.ultimateUsed||u.mp<u.ultimate.cost)+button('대기 +10%','wait','','',!act)+button('↶ 이동 취소','undo-move','','undo-move',!act||!G.canUndoMove(b,u))+'</div>'+(skillPreview&&act&&['skill','ultimate'].includes(battleMode)?button('범위 기술 실행','skill-confirm','','primary full skill-confirm'):'');
 let roster=G.living(b,'ally').map(v=>'<button class="battle-chip '+(v.id===battleSel?'active ':'')+(v.done?'done':'')+'" data-act="battle-select" data-value="'+v.id+'" '+(!active||v.done?'disabled':'')+'>'+ic(v.sprite)+'<b>'+esc(v.name)+'</b><small>'+v.hp+'/'+v.maxHp+'</small><div class="progress hp"><i style="width:'+100*v.hp/v.maxHp+'%"></i></div></button>').join('');
 return '<div class="battle-selection">'+info+'</div><div class="battle-roster">'+roster+'</div>'+controls+'<div class="battle-actions">'+button('적군 턴','enemy-turn','','primary',!active)+button('기록','battle-log')+button(b.mode==='defense'?'성 포기':'퇴각','retreat','','danger',!active)+'</div><div class="battle-phase">'+(b.outcome?'전투 종료':locked?'적군 턴 자동 진행 중…':'행동 가능 '+ready+'명 · 완료 시 자동 진행')+'</div>';
}
function showBattleDetail(){let b=s.battle,u=b?.units.find(x=>x.id===battleSel);if(!u)return;let power=G.combatPower(u);showModal(u.name+' · 전투 상세','<div class="stats-grid">'+stat('HP',u.hp+'/'+u.maxHp)+stat('MP',u.mp+'/'+u.maxMp)+(b.mode!=='hunt'?stat('병력',u.troops+'/'+u.maxTroops)+stat('훈련',(u.training??0)+'/100'):'')+stat('공격',power.atk)+stat('방어',power.def)+stat('이동',u.move)+stat('사거리',rangeText(u.range))+'</div>'+(u.ultimate?'<p class="subtle">필살기 '+esc(u.ultimate.name)+' · '+esc(u.ultimate.desc)+' · '+(u.ultimateUsed?'사용 완료':'사용 가능')+'</p>':'')+'<div class="heal-shop">'+button('HP약 '+(s.inventory.hp_potion||0)+'개','battle-potion','hp_potion','small',u.done||!s.inventory.hp_potion||u.hp===u.maxHp)+button('MP약 '+(s.inventory.mp_potion||0)+'개','battle-potion','mp_potion','small',u.done||!s.inventory.mp_potion||u.mp===u.maxMp)+'</div><p class="subtle">전투 중 약 사용은 해당 장수의 턴을 소모합니다.</p>');}
function showBattleLog(){showModal('전투 기록','<div class="battle-log">'+s.battle.log.map(l=>'<div>'+recordHtml(l)+'</div>').join('')+'</div>');}
function renderBattle(mount=false){
 let b=s.battle;if(!b)return;if(!battleSel||!b.units.find(u=>u.id===battleSel&&u.hp>0))battleSel=G.living(b,'ally').find(u=>!u.done)?.id||G.living(b,'ally')[0]?.id;
 if(mount||!$('battleCanvas')){
  A.innerHTML='<div class="battle-wrap wide-battle '+(b.mode==='defense'&&b.units.length>14?'large-defense':'')+'"><section class="panel battle-main"><div class="game-bar"><b>'+G.city(s,b.target).name+' · '+(b.mode==='hunt'?'사냥':b.mode==='defense'?'성 방어전':'공성')+'</b><span id="battleTurn"></span><span class="battle-objective">'+(b.mode==='hunt'?'적 전멸':b.mode==='defense'?'적 전멸 / 35턴 방어':'성주 격파')+'</span>'+button('☰','menu','','small')+'</div><div class="board-scroll"><div class="board" style="--board-ratio:'+b.w+'/'+b.h+';--board-scale:'+(b.w/b.h)+';--grid-w:'+b.w+';--grid-h:'+b.h+'"><canvas id="battleCanvas" aria-label="턴제 전투 지도"></canvas></div></div><div class="battle-status"><span id="battleHint"></span><span id="battleCount"></span></div></section><section class="panel battle-side"><div class="panel-body" id="battleSide"></div></section></div>';
  T.mount($('battleCanvas'),b,battleSel,battleMode,cellClick);
 }
 $('battleSide').innerHTML=battleSidebar();$('battleTurn').innerHTML='<span class="battle-turn '+(b.phase==='enemy'?'enemy':'')+'">'+b.turn+'턴 · '+(b.phase==='player'?'아군':'적군')+'</span>';
 $('battleHint').textContent=b.outcome?'전투 종료':locked?'적군 행동 중…':battleMode==='move'?'파란 칸: 이동':battleMode==='attack'?'빨간 칸: 공격':skillPreview?'진한 칸: 실제 효과 범위 · 다시 선택 또는 실행':'색 칸: 사거리 · 범위기술은 대상 선택 후 실행';$('battleCount').textContent='아군 '+G.living(b,'ally').length+' · 적군 '+G.living(b,'enemy').length;T.update(battleSel,battleMode,skillPreview);renderTop();
}
function selectBattle(id){let b=s.battle,u=b.units.find(v=>v.id===id&&v.hp>0&&v.side==='ally');if(!u||u.done||locked)return;battleSel=id;skillPreview=null;battleMode=u.moved?'attack':'move';renderBattle();}
function completeIf(){let b=s.battle;if(!b?.outcome)return false;locked=true;save();renderBattle();setTimeout(()=>{if(s.battle!==b)return;let result=G.finishBattle(s,b.outcome);locked=false;T.stop();chosenCity=s.location;tab='map';save();render();if(s.status==='won'&&s.unification&&!s.unification.continued){showEnding();return;}showModal(result.won?'전투 승리':'전투 패배','<p style="font-size:18px;color:'+(result.won?'#eecb82':'#efaa98')+'">'+esc(result.msg)+'</p>'+(s.status==='won'?'<h2 class="gold">천하통일 달성!</h2>':'')+'<p>출전 장수는 이번 달 행동 완료 상태입니다. '+(G.readyHeroes(s).length?'남은 장수로 다시 출전하거나 다음 달로 진행하세요.':'다음 달에 활동이 회복됩니다.')+'</p><div class="modal-footer">'+(s.defenseQueue?.length?button('다음 침공 방어','defense','','primary'):button('천하 지도로','close','','primary'))+'</div>');},700);return true;}
function finishAllyAction(delay=0){
 const b=s.battle;if(!b)return;skillPreview=null;
 if(completeIf())return;
 const next=G.readyAllies(b)[0];
 if(next){battleSel=next.id;battleMode=next.moved?'attack':'move';save();renderBattle();}
 else enemyTurn(false,delay);
}
function cellClick(x,y){let b=s.battle;if(!b||b.phase!=='player'||locked||b.outcome)return;let a=b.units.find(v=>v.id===battleSel&&v.hp>0&&v.side==='ally'),t=G.unitAt(b,x,y);if(t?.side==='ally'&&(!['skill','ultimate'].includes(battleMode)||!a||!G.canSkill(a,t,battleMode))){selectBattle(t.id);return;}if(!a||a.done){toast('행동할 장수를 선택하세요.',true);return;}
 if(battleMode==='move'){const from={x:a.x,y:a.y};if(!G.moveBattle(b,a,x,y)){toast('이동 가능 범위를 선택하세요.',true);return;}T.play(a.id,'walk',390,from);battleMode='attack';skillPreview=null;save();renderBattle();return;}
 if(!t){skillPreview=null;renderBattle();toast('공격 또는 기술 대상을 선택하세요.',true);return;}
 const mode=battleMode, spec=['skill','ultimate'].includes(mode)?G.skillRange(a,mode):null;
 if(spec?.area>0&&G.canSkill(a,t,mode)&&skillPreview!==t.id){skillPreview=t.id;renderBattle();return;}
 executeBattleAction(b,a,t);
}
function executeBattleAction(b,a,t){if(!b||b.phase!=='player'||locked||b.outcome||!a||a.side!=='ally'||!t)return;let before=new Map(b.units.map(u=>[u.id,u.hp]));if(!G.action(b,a,t,battleMode==='ultimate'?'ultimate':battleMode==='skill')){toast('사거리 또는 기력을 확인하세요.',true);return;}skillPreview=null;T.play(a.id,'attack',480);for(let v of b.units){if(before.get(v.id)>v.hp)T.play(v.id,v.hp<=0?'death':'hurt',600);}finishAllyAction(620);}
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function enemyTurn(resume=false,delay=0){let b=s.battle;if(!b||locked||b.outcome||b.phase!==(resume?'enemy':'player'))return;
 locked=true;skillPreview=null;
 if(!resume){
  b.phase='enemy';
  for(let u of G.living(b,'ally'))u.done=true;G.endSide(b,'ally');G.beginSide(b,'enemy');
  G.addCombat(b,b.turn+'턴 · 적군 행동');
 }
 save();renderBattle();
 if(delay)await pause(delay);
 for(const e of G.living(b,'enemy')){
  if(s.battle!==b||b.outcome)break;
  if(e.done)continue;
  let targets=G.living(b,'ally');if(!targets.length)break;let target=targets.sort((a,z)=>G.dist(e,a)-G.dist(e,z)||a.hp-z.hp)[0];
  if(!e.moved&&!G.canAttack(e,target)){let reach=G.reachable(b,e),choices=[...reach.entries()].map(([k,cost])=>{let [x,y]=k.split(',').map(Number);let d=G.dist({x,y},target);return {x,y,score:(d>=e.range[0]&&d<=e.range[1]?0:Math.abs(d-e.range[1])*10)+cost*.08};}).sort((a,z)=>a.score-z.score);let p=choices[0];if(p&&(p.x!==e.x||p.y!==e.y)){let from={x:e.x,y:e.y};e.x=p.x;e.y=p.y;e.moved=true;save();T.play(e.id,'walk',300,from);await pause(320);}}
  let victims=G.living(b,'ally').sort((a,z)=>a.hp-z.hp),friends=G.living(b,'enemy').filter(x=>x.hp<x.maxHp*.7);let victim=null,skill=false;if(e.ultimate&&!e.ultimateUsed){victim=(e.ultimate.target==='ally'?friends:victims).find(x=>G.canSkill(e,x,'ultimate'));if(victim)skill='ultimate';}if(!victim&&e.kind==='heal'){victim=friends.find(x=>G.canSkill(e,x));if(victim)skill=true;}if(!victim&&e.kind&&e.kind!=='guard'){victim=victims.find(x=>G.canSkill(e,x));if(victim)skill=true;}if(!victim)victim=victims.find(x=>G.canAttack(e,x));if(victim){const hp=victim.hp;G.action(b,e,victim,skill);save();T.play(e.id,'attack',350);if(victim.hp<hp)T.play(victim.id,victim.hp<=0?'death':'hurt',450);renderBattle();await pause(370);}else{e.done=true;save();await pause(110);}G.checkBattle(b);if(b.outcome)break;
 }
 if(s.battle!==b)return;
 if(b.outcome){completeIf();return;}b.turn++;G.checkBattle(b);if(b.outcome){completeIf();return;}b.phase='player';G.endSide(b,'enemy');G.beginSide(b,'ally');battleSel=G.readyAllies(b)[0]?.id;battleMode='move';locked=false;G.addCombat(b,b.turn+'턴 · 아군 행동');save();renderBattle();if(!G.readyAllies(b).length)enemyTurn();
}
function resumeBattle(){if(!s.battle&&s.status==='won'&&s.unification){showEnding();return;}if(!s.battle&&s.defenseQueue?.length){showDefense();return;}if(s.battle?.outcome)completeIf();else if(s.battle?.phase==='enemy')enemyTurn(true);else if(s.battle&&!G.readyAllies(s.battle).length)enemyTurn();}
function download(){let blob=new Blob([JSON.stringify(s,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='3star_save_'+s.turn+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function handle(act,v){if(locked&&!['help','settings','save','close','export','menu','battle-detail','battle-log','fullscreen'].includes(act))return;
 switch(act){
 case 'ending':if(!s.battle)showEnding();break;
 case 'end-continue':G.continueRule(s);closeModal();save();render();break;
 case 'end-next':s=G.nextStage(s);resetView();toast(s.stage+'단계가 시작되었습니다.');break;
 case 'select-city':chosenCity=v;renderMap();break;
 case 'resources':showResources();break;
 case 'finance':showBudget();break;
 case 'defense':showDefense();break;
 case 'defense-support':G.toggleSupport(s,v);save();showDefense();break;
 case 'defense-start':launchDefense();break;
 case 'defense-auto':{const result=G.autoDefense(s);closeModal();save();chosenCity=s.location;tab='map';render();showModal(result.won?'자동 방어 성공':'자동 방어 실패','<p>'+esc(result.msg)+'</p><div class="modal-footer">'+(s.defenseQueue?.length?button('다음 침공','defense','','primary'):button('확인','close','','primary'))+'</div>');break;}
 case 'menu':showMenu();break;
 case 'fullscreen':setFullscreen();break;
 case 'city-detail':showCityDetail(v);break;
 case 'map-alert':showMapAlert(v);break;
 case 'city-roster':showCityRoster(v);break;
 case 'prisoner-list':showModal('포로 현황',prisonersHtml());break;
 case 'manage-recruit':closeModal();chosenCity=v;cityView='recruit';tab='city';render();break;
 case 'city-view':cityView=v;renderCity();break;
 case 'battle-detail':showBattleDetail();break;
 case 'battle-log':showBattleLog();break;
 case 'city-overview':showCityOverview();break;
 case 'inspect-city':closeModal();chosenCity=v;tab='map';render();break;
 case 'mission':showMission(v);break;
 case 'mission-attempt':runMission(v);break;
 case 'ransom':confirm('포로 구출',G.hero(s,v).name+'의 몸값으로 금화 300을 지불하시겠습니까?',()=>stateChange(()=>G.ransom(s,v),'포로 구출 완료'),'구출');break;
 case 'release':confirm('포로 석방',esc(G.hero(s,v).name)+'을(를) 기존 세력으로 돌려보내시겠습니까? 멸망한 세력은 재야로 전환됩니다.',()=>{stateChange(()=>G.releasePrisoner(s,v),'포로 석방 완료');showModal('포로 현황',prisonersHtml());},'석방');break;
 case 'prisoner-recruit':{const h=G.hero(s,v),actor=G.prisonerActor(s,h);if(!actor||h.lastPrisonerAttempt===s.turn)throw Error('이번 달 등용할 수 없습니다.');const chance=G.prisonerChance(actor,h);confirm('포로 등용',esc(actor.name)+' → '+esc(h.name)+' · 성공률 '+chance+'%<p>실패해도 금화 100과 담당 장수 활동 1을 소모합니다. 포로당 월 1회만 가능합니다.</p>',()=>{let result;stateChange(()=>{result=G.recruitPrisoner(s,v,actor.id);});showModal(result.won?'등용 성공':result.died?'등용 실패 · 사망':'등용 거절','<p>'+esc(result.msg)+'</p>'+button('포로 목록','prisoner-list','','primary full'));},'등용 시도');break;}
 case 'prisoner-purge':confirm('포로 숙청',esc(G.hero(s,v).name)+'을(를) 숙청하시겠습니까? 영구 사망하며 복구할 수 없고, 기존 세력과의 관계에도 영향을 줍니다.',()=>{stateChange(()=>G.purgePrisoner(s,v),'숙청 완료');showModal('포로 현황',prisonersHtml());},'숙청');break;
 case 'reward':stateChange(()=>G.rewardItem(s,v,$('rewardItem').value),'상품 포상 완료');break;
 case 'open-map':tab='map';render();break;
 case 'open-heroes':tab='heroes';render();break;
 case 'open-dip':tab='diplomacy';render();break;
 case 'manage':chosenCity=v;cityView='develop';tab='city';render();break;
 case 'hero-select':chosenHero=v;renderHeroes();break;
 case 'hero-ready':heroReadyOnly=!heroReadyOnly;renderHeroes();break;
 case 'bulk-reward':showBulkReward(true);break;
 case 'bulk-toggle':if(bulkRewardIds.has(v))bulkRewardIds.delete(v);else bulkRewardIds.add(v);showBulkReward();break;
 case 'bulk-all':bulkRewardIds=new Set(G.activeHeroes(s).filter(h=>h.loyalty<100&&G.city(s,h.city)?.owner===s.player).map(h=>h.id));showBulkReward();break;
 case 'bulk-clear':bulkRewardIds.clear();showBulkReward();break;
 case 'bulk-execute':{const ids=[...bulkRewardIds];stateChange(()=>G.rewardMany(s,ids),'일괄 포상 완료');closeModal();bulkRewardIds.clear();break;}
 case 'allocate-all':stateChange(()=>G.autoAllocateAll(s),'전 성 병력 자동 배정 완료');break;
 case 'appoint-all':confirm('빈 성주 자동 임명','성주가 없는 성에 현지 행동 가능한 장수를 지력·매력 합계 순으로 임명합니다.',()=>stateChange(()=>G.autoAppointAll(s),'빈 성주 임명 완료'),'임명');break;
 case 'transfer':beginTransfer(v);break;
 case 'transfer-toggle':{const d=transferDraft;if(!d?.to||!G.readyHeroes(s,d.from).some(h=>h.id===v))throw Error('도착 성과 행동 가능한 장수를 선택하세요.');if(d.ids.has(v))d.ids.delete(v);else d.ids.add(v);showTransfer();break;}
 case 'transfer-all':if(transferDraft?.to){transferDraft.ids=new Set(G.readyHeroes(s,transferDraft.from).map(h=>h.id));showTransfer();}break;
 case 'transfer-clear':if(transferDraft){transferDraft.ids.clear();showTransfer();}break;
 case 'transfer-execute':{const d=transferDraft;if(!d)throw Error('부대 이동 명령을 선택하세요.');stateChange(()=>{G.transferGroup(s,d.from,d.to,[...d.ids]);chosenCity=d.to;tab='map';},'부대를 이동했습니다.');closeModal();transferDraft=null;break;}
 case 'rest':showHealing(v||s.location);break;
 case 'heal':{const [id,method]=v.split('|'),cid=G.hero(s,id).city;stateChange(()=>G.healHero(s,id,method),'회복 완료');showHealing(cid);break;}
 case 'buy-medicine':{const [cid,id]=v.split('|');stateChange(()=>G.buy(s,id,cid),'구매 완료');showHealing(cid);break;}
 case 'discover':{let found;stateChange(()=>{found=G.discover(s,v,selectedActor(v));});toast(found?found.name+' 발견!':'탐색 실패');break;}
 case 'auto-order':{const [cid,order]=v.split('|');stateChange(()=>G.setAuto(s,cid,order),'자동 경영 설정 완료');break;}
 case 'battle-potion':{const u=s.battle?.units.find(x=>x.id===battleSel);G.battlePotion(s,u,v);closeModal();finishAllyAction();break;}
 case 'upgrade':{let [id,k]=v.split('|');stateChange(()=>G.upgrade(s,id,k,selectedActor(id)),'개발 완료');break;}
 case 'train':stateChange(()=>G.trainTroops(s,v,selectedActor(v)),'군사 훈련 완료 · 활동 소모');break;
 case 'allocate':{const input=$('troops-'+v);if(!input||input.value.trim()==='')throw Error('배정할 병력 수를 입력하세요.');stateChange(()=>G.allocateTroops(s,v,Number(input.value)),'병력 배정 완료');break;}
 case 'allocate-max':{const h=G.hero(s,v);stateChange(()=>G.allocateTroops(s,v,Math.min(G.commandCapacity(h),(h.troops||0)+G.reserveTroops(s,h.city))),'최대 병력 배정 완료');break;}
 case 'allocate-zero':stateChange(()=>G.allocateTroops(s,v,0),'미배정 병력으로 반환 완료');break;
 case 'allocate-auto':stateChange(()=>G.autoAllocateTroops(s,v),'미배정 병력 자동 배정 완료');break;
 case 'troops':stateChange(()=>G.recruitTroops(s,v,selectedActor(v)),'병력 모집 완료');break;
 case 'appoint':{let [c,h]=v.split('|');stateChange(()=>G.appoint(s,c,h),'성주 임명 완료');break;}
 case 'recruit':{let h=G.hero(s,v),actor=G.hero(s,selectedActor(h.city)),chance=G.recruitChance(actor,h,s);
 confirm('재야 장수 등용',actor.name+' (매력 '+actor.charm+') → '+h.name+'<br>등용 성공률 '+chance+'%. 시도 시 금화 100과 '+actor.name+'의 활동 1을 소모합니다. 거절되어도 소모됩니다.',()=>{
  let result;stateChange(()=>{result=G.recruit(s,v,actor.id);});
  showModal(result.won?'YES · 등용 성공':'NO · 등용 거절','<p>'+esc(result.msg)+'</p><p class="subtle">성공률 '+result.chance+'% · 이번 달 담당 장수 행동 완료</p><div class="modal-footer">'+button('확인','close','','primary')+'</div>');
 },'등용 시도');break;}
 case 'gift':stateChange(()=>G.gift(s,v),'포상 완료');break;
 case 'buy':stateChange(()=>G.buy(s,v,contextCity()),'장비 구매 완료');break;
 case 'class':stateChange(()=>G.changeClass(s,v,$('classSelect').value),'병종 전직 완료');break;
 case 'dip':{let [id,cmd]=v.split('|'),actor=selectedActor(contextCity());if(cmd==='war')confirm('선전포고',G.faction(id).name+'과(와)의 협정을 해제하고 적대 관계로 전환하시겠습니까?',()=>stateChange(()=>G.diplomacy(s,id,cmd,actor),'선전포고 완료'),'선전포고');else stateChange(()=>G.diplomacy(s,id,cmd,actor),'외교 명령 완료');break;}
 case 'next':{if(s.defenseQueue?.length){showDefense();break;}const before=new Map(s.heroes.map(h=>[h.id,{faction:h.faction,capturedBy:h.capturedBy,appeared:h.appeared,city:h.city,ownCity:G.city(s,h.city)?.owner===s.player}]));stateChange(()=>G.nextTurn(s),'다음 달이 시작되었습니다.');
 if(s.status==='won'&&s.unification){showEnding();break;}
 if(s.defenseQueue?.length){showDefense();break;}const changed=s.heroes.flatMap(h=>{const old=before.get(h.id);if(old.faction==='free'&&h.faction===s.player)return [h.name+' · 아군 합류 ('+h.lastAction+')'];if(!old.appeared&&h.appeared&&old.ownCity)return [G.city(s,h.city).name+' · '+(h.discovered?'재야 '+h.name+' 등장':'새로운 인재 소문')];if(h.capturedBy===s.player&&!old.capturedBy)return [h.name+' · 적 사절 관문 포획'];if(old.faction===s.player&&h.faction!==s.player&&h.faction!=='free')return [h.name+' · '+G.faction(h.faction).name+'으로 귀순'];if(old.faction==='free'&&old.ownCity&&h.faction!==s.player&&h.faction!=='free')return [h.name+' · '+G.faction(h.faction).name+'에 등용됨'];return [];});
 for(const [id,raid] of Object.entries(s.raids||{}))if(raid.turn===s.turn+1)changed.push('⚠ '+G.faction(id).name+' · 다음 달 '+G.city(s,raid.to).name+' 침공 경보');
 if(changed.length)showModal('이번 달 소식',changed.map(v=>'<div class="log-line">'+esc(v)+'</div>').join('')+'<div class="modal-footer">'+button('월간 재정','finance','','small')+button('확인','close','','primary')+'</div>');break;}
 case 'hunt':beginDispatch('hunt',v||chosenCity);break;
 case 'siege-from':beginDispatch('siege',v);break;
 case 'siege':beginDispatch('siege',v,true);break;
 case 'dispatch-toggle':{const d=dispatchDraft;if(!d||!G.readyHeroes(s,d.from).some(h=>h.id===v))throw Error('출발 성의 행동 가능한 장수를 선택하세요.');if(d.ids.has(v))d.ids.delete(v);else if(d.ids.size<5)d.ids.add(v);else throw Error('최대 5명까지 출전할 수 있습니다.');showDispatch();break;}
 case 'dispatch-all':if(dispatchDraft){const d=dispatchDraft;d.ids=new Set(G.readyHeroes(s,d.from).sort(byAbility('war')).slice(0,5).map(h=>h.id));showDispatch();}break;
 case 'dispatch-clear':if(dispatchDraft){dispatchDraft.ids.clear();showDispatch();}break;
 case 'dispatch-execute':executeDispatch();break;
 case 'battle-mode':battleMode=v;skillPreview=null;renderBattle();break;
 case 'undo-move':{const b=s.battle,u=b?.units.find(x=>x.id===battleSel);const from=u?{x:u.x,y:u.y}:null;if(!G.undoMove(b,u))throw Error('행동을 완료했거나 이전 자리로 돌아갈 수 없습니다.');skillPreview=null;battleMode='move';T.play(u.id,'walk',250,from);save();renderBattle();break;}
 case 'skill-confirm':{const b=s.battle;executeBattleAction(b,b?.units.find(x=>x.id===battleSel),b?.units.find(x=>x.id===skillPreview));break;}
 case 'battle-select':selectBattle(v);break;
 case 'wait':{let b=s.battle,u=b?.units.find(x=>x.id===battleSel&&x.side==='ally'&&x.hp>0);if(b&&G.waitBattle(b,u))finishAllyAction();break;}
 case 'enemy-turn':enemyTurn();break;
 case 'retreat':confirm('전투 퇴각',s.battle.mode==='defense'?'성을 포기하면 적군에게 점령됩니다. 정말 포기하시겠습니까?':s.battle.mode==='hunt'?'사냥을 중단합니다. 현재 HP·MP가 유지되며 정규군은 손실되지 않습니다.':'이번 전투를 포기하고 성으로 돌아갑니다. 전투에서 잃은 병력과 퇴각 시 남은 병력의 약 10%를 잃습니다.',()=>{let r=G.finishBattle(s,'retreat');chosenCity=s.location;save();render();toast(r.msg);if(s.defenseQueue?.length)showDefense();},'퇴각');break;
 case 'help':help();break;
 case 'settings':settings();break;
 case 'save':if(M.open)closeModal();save(true);break;
 case 'export':download();break;
 case 'import':$('importFile').click();break;
 case 'new':confirm('새로운 천하','현재 브라우저의 진행은 새 게임을 시작하면 덮어씁니다. 미리 JSON 백업을 내려받는 것을 권장합니다.',()=>{boot=false;showStart();},'세력 선택');break;
 case 'choose-faction':{let name=$('lordName')?.value||'';chosenFaction=v;showStart();$('lordName').value=name;break;}
 case 'start':{let name=$('lordName')?.value||'';s=G.newGame(chosenFaction,name);for(const k of Object.keys(actorByCity))delete actorByCity[k];boot=false;locked=false;chosenCity=lastOwnCity=s.location;chosenHero=G.localHeroes(s)[0]?.id;heroFilter='all';heroReadyOnly=false;skillPreview=null;tab='map';closeModal();save();render();toast('새로운 천하가 열렸습니다.');break;}
 case 'close':if(boot)return;closeModal();break;
 case 'confirm':{let fn=confirmFn;closeModal();if(fn)fn();break;}
 }}
 document.addEventListener('toggle',e=>{const key=e.target.dataset?.fold;if(key){if(e.target.open)openFolds.add(key);else openFolds.delete(key);}},true);
 document.addEventListener('click',e=>{let t=e.target.closest('[data-tab],[data-act]');if(!t||t.disabled)return;try{if(t.dataset.tab){if(s.battle)return;tab=t.dataset.tab;render();}else handle(t.dataset.act,t.dataset.value||'');}catch(err){toast(err.message||'명령을 실행할 수 없습니다.',true);}});
 document.addEventListener('change',e=>{try{if(dispatchDraft&&['dispatchOrigin','dispatchTarget','dispatchDifficulty'].includes(e.target.id)){const d=dispatchDraft;if(e.target.id==='dispatchOrigin'){d.from=e.target.value;d.ids.clear();}else if(e.target.id==='dispatchTarget'){d.to=e.target.value;d.ids.clear();}else d.difficulty=Number(e.target.value);showDispatch();}if(e.target.id==='transferDestination'&&transferDraft){transferDraft.to=e.target.value;showTransfer();}if(e.target.id==='missionActor'){showMission(missionCity,e.target.value);}if(e.target.dataset.actorCity){actorByCity[e.target.dataset.actorCity]=e.target.value;render();}if(e.target.id==='recruitSort'){recruitSort=e.target.value;renderCity();}if(e.target.id==='heroFilter'){heroFilter=e.target.value;renderHeroes();}if(e.target.id==='heroSort'&&['war','intel','charm','loyalty','level'].includes(e.target.value)){heroSort=e.target.value;renderHeroes();}if(e.target.id==='mapCitySelect'){chosenCity=e.target.value;renderMap();}if(e.target.id==='citySelect'){chosenCity=e.target.value;renderCity();}if(e.target.dataset.equip){stateChange(()=>G.equip(s,chosenHero,e.target.dataset.equip,e.target.value),'장비 변경 완료');}}catch(err){toast(err.message,true);render();}});
 $('importFile').addEventListener('change',async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;try{if(f.size>3000000)throw Error('백업 파일이 너무 큽니다.');let data=JSON.parse(await f.text());if(!G.validSave(data))throw Error('이 게임의 올바른 백업 파일이 아닙니다.');confirm('저장 데이터 불러오기','현재 진행을 불러온 저장 데이터로 교체하시겠습니까?',()=>{s=G.normalizeSave(data);for(const k of Object.keys(actorByCity))delete actorByCity[k];boot=false;chosenCity=lastOwnCity=s.location;chosenHero=G.localHeroes(s)[0]?.id;battleSel=null;skillPreview=null;heroFilter='all';heroReadyOnly=false;locked=false;save();render();resumeBattle();toast('백업을 불러왔습니다.');},'불러오기');}catch(err){toast(err.message,true);}});
 M.addEventListener('cancel',e=>{if(boot||endingOpen)e.preventDefault();else {dispatchDraft=null;transferDraft=null;confirmFn=null;}});
 render();if(boot)showStart();else{save();resumeBattle();}
// 050: native selects remain the source of values and existing change events.
// A compact, accessible game-themed picker replaces Android's system chooser.
function installGameSelects(){
 if(typeof MutationObserver!=='function'||!document.body||!document.createElement)return;
 const picker=document.createElement('dialog');
 if(typeof picker.showModal!=='function')return; // Keep normal native controls on older browsers.
 picker.id='gameSelectPicker';picker.className='game-select-picker';
 const list=document.createElement('div');list.className='game-select-options';list.setAttribute('role','listbox');
 picker.append(list);document.body.append(picker);
 const proxies=new WeakMap();let current=null;
 const equipLabels={weapon:'무기',armor:'갑옷',horse:'명마',relic:'보물'};
 function labelFor(select){
  if(select.dataset.equip)return equipLabels[select.dataset.equip]||'장비 장착';
  if(select.id==='classSelect')return '병종 전직';
  return select.getAttribute('aria-label')||Array.from(select.closest('label')?.childNodes||[]).filter(n=>n.nodeType===3).map(n=>n.textContent.trim()).filter(Boolean).join(' ')||'항목 선택';
 }
 const optionText=o=>o?.label||o?.textContent?.trim()||'선택';
 const optionDisabled=o=>o.disabled||(o.parentElement?.tagName==='OPTGROUP'&&o.parentElement.disabled);
 function refresh(select){
  const proxy=proxies.get(select);if(!proxy)return;
  const chosen=select.options[select.selectedIndex],value=optionText(chosen),label=labelFor(select);
  if(proxy.value.textContent!==value)proxy.value.textContent=value;
  if(proxy.button.disabled!==select.disabled)proxy.button.disabled=select.disabled;
  proxy.button.setAttribute('aria-label',label+': '+value);proxy.button.title=value;
 }
 function dismiss(restore=true){
  const previous=current;current=null;
  if(previous)previous.button.setAttribute('aria-expanded','false');
  if(picker.open)picker.close();
  if(restore&&previous?.button.isConnected&&!previous.button.disabled)previous.button.focus({preventScroll:true});
 }
 function sync(){
  if(current&&!current.select.isConnected)dismiss(false);
  for(const select of document.querySelectorAll('#app select,#modalBody select')){
   if(select.dataset.nativeSelect==='true')continue;
   if(proxies.has(select)){refresh(select);continue;}
   const trigger=document.createElement('button'),value=document.createElement('span');
   trigger.type='button';trigger.className='game-select';
   trigger.setAttribute('aria-haspopup','dialog');trigger.setAttribute('aria-expanded','false');trigger.setAttribute('aria-controls',picker.id);
   if(select.id)trigger.dataset.selectId=select.id;
   if(select.dataset.actorCity)trigger.dataset.selectActor=select.dataset.actorCity;
   if(select.dataset.equip)trigger.dataset.selectEquip=select.dataset.equip;
   value.className='game-select-value';trigger.append(value);
   proxies.set(select,{button:trigger,value});refresh(select);
   trigger.addEventListener('click',()=>open(select,trigger));
   select.addEventListener('change',()=>refresh(select));
   // Preserve ids, option lists, disabled state, and the existing delegated change handler.
   select.after(trigger);select.hidden=true;select.tabIndex=-1;select.setAttribute('aria-hidden','true');
  }
 }
 function place(){
  if(!current||!picker.open)return;
  const v=window.visualViewport,top=v?.offsetTop||0,left=v?.offsetLeft||0;
  const w=v?.width||document.documentElement.clientWidth,h=v?.height||document.documentElement.clientHeight;
  const margin=6,gap=3,r=current.button.getBoundingClientRect();
  const target=Math.min(Math.max(1,w-2*margin),Math.max(r.width,current.long?280:160));
  picker.style.width=target+'px';
  const x=Math.max(left+margin,Math.min(r.left,left+w-margin-target));
  const below=Math.max(0,top+h-margin-r.bottom-gap),above=Math.max(0,r.top-top-margin-gap);
  const need=Math.min(300,Math.max(28,list.scrollHeight||current.count*28));
  const down=below>=need||below>=above;
  const best=down?below:above;
  const centered=best<64;
  const limit=Math.max(1,Math.min(300,h-2*margin,centered?h-2*margin:best));
  list.style.maxHeight=Math.max(1,limit-2)+'px';
  const height=picker.getBoundingClientRect().height;
  const y=centered?top+Math.max(margin,(h-height)/2):down?r.bottom+gap:r.top-gap-height;
  picker.style.left=x+'px';picker.style.top=Math.max(top+margin,Math.min(y,top+h-margin-height))+'px';
 }
 function matchingSelect(previous){
  if(previous.select.isConnected)return previous.select;
  const scope=previous.scope;
  return Array.from(scope.querySelectorAll('select')).find(s=>previous.select.id?s.id===previous.select.id:previous.select.dataset.equip?s.dataset.equip===previous.select.dataset.equip:previous.select.dataset.actorCity?s.dataset.actorCity===previous.select.dataset.actorCity:false);
 }
 function choose(index){
  const previous=current;if(!previous)return;
  const select=previous.select,option=select.options[index];
  if(!select.isConnected||select.disabled||!option||optionDisabled(option))return;
  const changed=select.selectedIndex!==index;
  dismiss(true);
  if(changed){
   select.selectedIndex=index;refresh(select);
   // Existing equipment, city, officer, filter, and difficulty handlers keep their original behavior.
   select.dispatchEvent(new Event('change',{bubbles:true}));
   sync();
   const replacement=matchingSelect(previous),trigger=replacement&&proxies.get(replacement)?.button;
   if(trigger?.isConnected&&!trigger.disabled&&(!previous.scope.closest('dialog')||previous.scope.closest('dialog').open))trigger.focus({preventScroll:true});
  }
 }
 function open(select,trigger){
  if(select.disabled||!select.isConnected)return;
  if(current)dismiss(false);
  const entries=Array.from(select.options).map((o,index)=>({o,index})).filter(({o})=>!o.hidden);
  if(!entries.length)return;
  current={select,button:trigger,scope:select.closest('#modalBody')||A,count:entries.length,long:entries.some(({o})=>optionText(o).length>21)};
  const label=labelFor(select);picker.setAttribute('aria-label',label);list.setAttribute('aria-label',label);
  list.replaceChildren();
  for(const {o,index} of entries){
   const row=document.createElement('button'),text=document.createElement('span'),check=document.createElement('span');
   const selected=index===select.selectedIndex;
   row.type='button';row.className='game-select-option'+(selected?' is-selected':'');row.disabled=optionDisabled(o);
   row.setAttribute('role','option');row.setAttribute('aria-selected',String(selected));row.dataset.optionIndex=String(index);
   text.textContent=optionText(o);text.className='game-option-text';check.className='game-option-check';check.textContent=selected?'✓':'';check.setAttribute('aria-hidden','true');
   row.append(text,check);row.addEventListener('click',()=>choose(index));list.append(row);
  }
  trigger.setAttribute('aria-expanded','true');
  picker.style.visibility='hidden';
  try{picker.showModal();}
  catch(err){
   // Rare unsupported top-layer configuration: expose the original control, never trap the user.
   dismiss(false);select.dataset.nativeSelect='true';select.hidden=false;select.removeAttribute('tabindex');select.removeAttribute('aria-hidden');trigger.remove();proxies.delete(select);return;
  }
  place();picker.style.visibility='visible';
  const chosen=list.querySelector('.is-selected:not(:disabled)')||list.querySelector('button:not(:disabled)');
  if(chosen){chosen.focus({preventScroll:true});chosen.scrollIntoView({block:'nearest'});}
  else picker.focus({preventScroll:true});
 }
 picker.addEventListener('cancel',e=>{e.preventDefault();dismiss(true);});
 picker.addEventListener('close',()=>{if(current&&!picker.open)dismiss(true);});
 picker.addEventListener('click',e=>{
  if(e.target!==picker)return;
  const r=picker.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dismiss(true);
 });
 picker.addEventListener('keydown',e=>{
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();dismiss(true);return;}
  const rows=Array.from(list.querySelectorAll('button:not(:disabled)'));if(!rows.length)return;
  const i=rows.indexOf(document.activeElement);let j;
  if(e.key==='ArrowDown')j=Math.min(rows.length-1,i+1);
  else if(e.key==='ArrowUp')j=Math.max(0,i-1);
  else if(e.key==='Home')j=0;
  else if(e.key==='End')j=rows.length-1;
  else if(e.key==='Tab'){j=(i+(e.shiftKey?-1:1)+rows.length)%rows.length;}
  else return;
  e.preventDefault();rows[j].focus({preventScroll:true});rows[j].scrollIntoView({block:'nearest'});
 });
 window.addEventListener('resize',place);
 window.visualViewport?.addEventListener('resize',place);
 window.visualViewport?.addEventListener('scroll',place);
 const observer=new MutationObserver(records=>{
  if(records.some(r=>r.type==='childList'||r.target.tagName==='SELECT'||r.target.tagName==='OPTION'))sync();
 });
 for(const root of [A,MB])observer.observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['disabled','selected','label']});
 sync();
}

 installGameSelects();
 window.GameUIBuild='031';
})();
