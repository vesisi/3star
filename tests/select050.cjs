// 050: exercise the actual picker controller without requiring an installed browser.
// The browser integration suite separately checks the real layout and modal stacking.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../js/ui.js'),'utf8');
const controller=source.slice(source.indexOf('function installGameSelects(){'),source.indexOf('\n installGameSelects();'));
assert(controller.startsWith('function installGameSelects(){'));
let document,observer;
class Element{
 constructor(tag){this.tagName=tag.toUpperCase();this.children=[];this.dataset={};this.attrs={};this.style={};this.handlers={};this.disabled=false;this.hidden=false;this.open=false;this.id='';this.className='';this.textContent='';this.selectedIndex=0;this.rect={left:20,top:100,right:180,bottom:124,width:160,height:24};}
 get isConnected(){return this===document.body||!!this.parentElement?.isConnected;}
 get options(){return this.children.filter(e=>e.tagName==='OPTION');}
 get childNodes(){return this.children;}
 get scrollHeight(){return this.children.length*27;}
 get nextElementSibling(){const a=this.parentElement?.children||[];return a[a.indexOf(this)+1];}
 get value(){return this.options[this.selectedIndex]?.val||'';}
 append(...els){for(const e of els){e.parentElement=this;this.children.push(e);}}
 after(e){const a=this.parentElement.children;e.parentElement=this.parentElement;a.splice(a.indexOf(this)+1,0,e);}
 remove(){const a=this.parentElement?.children;if(a)a.splice(a.indexOf(this),1);this.parentElement=null;}
 replaceChildren(...els){for(const e of this.children)e.parentElement=null;this.children=[];this.append(...els);}
 setAttribute(k,v){this.attrs[k]=String(v);}
 getAttribute(k){return this.attrs[k]??null;}
 removeAttribute(k){delete this.attrs[k];}
 addEventListener(k,fn){(this.handlers[k]??=[]).push(fn);}
 dispatchEvent(e){e.target??=this;for(const fn of this.handlers[e.type]||[])fn(e);if(e.bubbles&&this.parentElement)this.parentElement.dispatchEvent(e);return true;}
 click(){if(!this.disabled)this.dispatchEvent({type:'click',target:this,clientX:50,clientY:110});}
 focus(){document.activeElement=this;}
 scrollIntoView(){}
 showModal(){this.open=true;}
 close(){this.open=false;this.dispatchEvent({type:'close',target:this});}
 closest(s){for(let e=this;e;e=e.parentElement){if(s==='label'&&e.tagName==='LABEL'||s==='dialog'&&e.tagName==='DIALOG'||s==='#modalBody'&&e.id==='modalBody')return e;}return null;}
 querySelectorAll(s){const all=[];const walk=e=>{for(const c of e.children){all.push(c);walk(c);}};walk(this);
  if(s==='select')return all.filter(e=>e.tagName==='SELECT');
  if(s==='button:not(:disabled)')return all.filter(e=>e.tagName==='BUTTON'&&!e.disabled);
  if(s==='.is-selected:not(:disabled)')return all.filter(e=>e.className.split(' ').includes('is-selected')&&!e.disabled);
  throw Error('Unexpected selector '+s);
 }
 querySelector(s){return this.querySelectorAll(s)[0]||null;}
 getBoundingClientRect(){if(this.tagName!=='DIALOG'||this.id!=='gameSelectPicker')return this.rect;
  const left=Number.parseFloat(this.style.left)||0,top=Number.parseFloat(this.style.top)||0,width=Number.parseFloat(this.style.width)||160,height=Math.min(this.children[0].scrollHeight,Number.parseFloat(this.children[0].style.maxHeight)||300)+2;return {left,top,width,height,right:left+width,bottom:top+height};}
}
const body=new Element('body'),app=new Element('main'),modal=new Element('dialog'),modalBody=new Element('div');app.id='app';modal.id='modal';modalBody.id='modalBody';modal.append(modalBody);body.append(app,modal);
document={body,documentElement:{clientWidth:390,clientHeight:720},activeElement:null,createElement:tag=>new Element(tag),querySelectorAll:s=>{assert.equal(s,'#app select,#modalBody select');return [...app.querySelectorAll('select'),...modalBody.querySelectorAll('select')];}};
const makeSelect=(id,values,parent=app)=>{const select=new Element('select');select.id=id;select.setAttribute('aria-label',id);for(const [val,label,disabled=false] of values){const opt=new Element('option');opt.val=val;opt.label=label;opt.disabled=disabled;select.append(opt);}parent.append(select);return select;};
const city=makeSelect('mapCitySelect',Array.from({length:21},(_,i)=>[String(i),'도시 '+i,i===2]));
const weapon=makeSelect('weapon',[['','장착 해제'],['iron','철검 · 공격 +5 (보유 1)'],['jade','청월도 · 공격 +15 (보유 6)']],modalBody);weapon.dataset.equip='weapon';
const unavailable=makeSelect('disabled',[['','이번 달 활동 가능 장수 없음']]);unavailable.disabled=true;
const context={document,A:app,MB:modalBody,MutationObserver:class{constructor(cb){observer=cb;}observe(){}},Event:class{constructor(type,init){this.type=type;this.bubbles=init.bubbles;}},window:{addEventListener(){}}};
vm.runInNewContext(controller+'\ninstallGameSelects();',context);
const picker=body.children.find(e=>e.id==='gameSelectPicker'),list=picker.children[0],trigger=city.nextElementSibling,weaponTrigger=weapon.nextElementSibling;
assert(city.hidden&&weapon.hidden&&unavailable.hidden);assert(unavailable.nextElementSibling.disabled);assert.equal(trigger.children[0].textContent,'도시 0');
let changes=0;city.addEventListener('change',()=>changes++);
trigger.click();assert(picker.open);assert.equal(list.children.length,21);assert.equal(trigger.getAttribute('aria-expanded'),'true');assert.equal(list.children[0].getAttribute('aria-selected'),'true');
assert(Number.parseFloat(list.style.maxHeight)<=298);assert(list.children[2].disabled);
list.children[2].click();assert(picker.open);assert.equal(changes,0);
list.children[1].click();assert(!picker.open);assert.equal(city.value,'1');assert.equal(changes,1);assert.equal(trigger.children[0].textContent,'도시 1');
trigger.click();list.children[1].click();assert.equal(changes,1,'same selection must not dispatch another change');
trigger.rect={left:20,top:670,right:180,bottom:694,width:160,height:24};trigger.click();assert(picker.getBoundingClientRect().bottom<=670);picker.dispatchEvent({type:'cancel',preventDefault(){}});assert(!picker.open);
modal.showModal();weaponTrigger.click();assert(picker.open&&modal.open);assert.equal(picker.getAttribute('aria-label'),'무기');
picker.dispatchEvent({type:'keydown',key:'Escape',preventDefault(){},stopPropagation(){}});assert(!picker.open&&modal.open);
let gearChange;weapon.addEventListener('change',()=>gearChange=weapon.value);weaponTrigger.click();list.children[2].click();assert.equal(gearChange,'jade');assert(modal.open&&!picker.open);
const newSelect=makeSelect('newSort',[['a','가'],['b','나']]);observer([{type:'childList',target:app}]);assert(newSelect.hidden);assert.equal(newSelect.nextElementSibling.className,'game-select');
newSelect.nextElementSibling.click();picker.dispatchEvent({type:'click',target:picker,clientX:0,clientY:0});assert(!picker.open);
console.log('050: custom picker, disabled options, selection/change, modal isolation, above-anchor placement, outside dismissal and dynamic selects passed.');
