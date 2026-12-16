import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {Window} from 'happy-dom';
const require = createRequire(import.meta.url);
const {createCanvas} = require('@napi-rs/canvas');
const {PDFDocument} = require('pdf-lib');
const window = new Window({url:'https://mat.example/'});
for(const k of ['document','localStorage','location','history','navigator','matchMedia','addEventListener','removeEventListener','scrollTo','scrollBy','innerHeight','devicePixelRatio']){
  Object.defineProperty(globalThis,k,{value:typeof window[k]==='function'?window[k].bind(window):window[k], configurable:true});
}
globalThis.window=window; globalThis.confirm=()=>true; globalThis.alert=()=>{};
window.__PDFJS_BASE = new URL('./fixtures/',import.meta.url).href;
const backing=new WeakMap(), logs=new WeakMap();
function native(el){
  let c=backing.get(el);
  if(!c||c.width!==el.width||c.height!==el.height){
    c=createCanvas(Math.max(1,el.width),Math.max(1,el.height));backing.set(el,c);logs.set(el,[]);
  }
  return c;
}
window.HTMLCanvasElement.prototype.getContext=function(){
  const el=this, c=native(el).getContext('2d');
  return new Proxy(c,{get(t,k){
    if(k==='drawImage')return (img,...args)=>t.drawImage(img instanceof window.HTMLCanvasElement?native(img):img.canvas||img,...args);
    if(k==='fillText')return (str,x,y,...args)=>{logs.get(el).push({str:String(str),x,y});return t.fillText(str,x,y,...args);};
    const v=t[k];return typeof v==='function'?v.bind(t):v;
  },set(t,k,v){t[k]=v;return true;}});
};
window.HTMLCanvasElement.prototype.toDataURL=function(...args){return native(this).toDataURL(...args);};
globalThis.Image=class {
 set src(v){this.canvas=createCanvas(100,100);queueMicrotask(()=>v==='bad'?this.onerror?.():this.onload?.());}
};
const {layout,drawPage,drawKey,builderView}=await import('../test.js');
const {makePdf}=await import('../pdfyaz.js');
const {deadline,waitFor,odevOgrenciView}=await import('../odev.js');
const {encode,thumb}=await import('../pdfmotor.js');
const {kesView}=await import('../soru.js');
const $=s=>document.querySelector(s);
const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const tick=(ms=20)=>new Promise(r=>setTimeout(r,ms));
async function until(fn,ms=2500){for(let t=Date.now();Date.now()-t<ms;){if(fn())return;await tick();}throw Error('Beklenen durum oluşmadı: '+document.body.textContent.slice(0,400));}
function context(fb){document.body.innerHTML='<main id="view"></main>';window.localStorage.clear();const errors=[];
 return {ctx:{view:$('#view'),$,E,toast:()=>{},run:async(_,fn)=>{try{await fn()}catch(e){errors.push(e.message)}},fb,uid:'t',msg:e=>e.message,profile:{}},errors};
}

test('Tüm yerel JS bağımlılıkları aynı sürümlü importmap içinde',()=>{
 const html=readFileSync('index.html','utf8');
 const imports=JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports;
 for(const f of readdirSync('.').filter(f=>f.endsWith('.js'))){
  const s=readFileSync(f,'utf8');
  for(const m of s.matchAll(/from ["'](\.\/[\w.-]+\.js)["']/g))assert.equal(imports[m[1]],m[1]+'?v=26',m[1]);
 }
});
test('A4 soru yerleşimi: 480 kombinasyon, başlık/altbilgi sınırları ve en-boy oranı',()=>{
 for(const cols of [1,2])for(const student of [true,false])for(const timeScore of [true,false])for(const ab of [true,false])for(const space of [0,10,120])for(const scale of [60,100,140,125,70,85,90,110,115,135]){
  const T={cols,student,timeScore,ab,space,scale,school:student?'Okul':'',lesson:'Matematik'};
  const qs=Array.from({length:15},(_,i)=>({w: i%3===0?100:1000,h:i%3===0?8000:50+i*100,tur:['dy','bosluk','coktan'][i%3]}));
  const L=layout(T,qs), items=L.pages.flatMap(p=>p.items);
  assert.equal(items.length,qs.length);
  assert.deepEqual(items.map(i=>i.n),qs.map((_,i)=>i+1));
  for(const p of L.pages)for(const i of p.items){
    assert(i.y>=p.top && i.y+i.h<=275.000001 && i.w>0 && i.ih>0);
    assert(Math.abs(i.ih/i.w-i.q.h/i.q.w)<1e-6);
    assert(i.x+7+i.w<=198.000001);
  }
 }
});
test('A/B cevap anahtarı: 400 soru, uzun cevaplar ve son sayfa numarası, geçerli PDF',async()=>{
 const T={school:'Uzun bir okul adı '.repeat(15),exam:'Deneme',lesson:'Matematik',ab:true};
 const list=Array.from({length:200},(_,i)=>({tur:i%4===0?'bosluk':'coktan',answer:i%4===0?'abcdefghijk'.repeat(5):i===199?'':'A'}));
 const pages=drawKey(T,[['A kitapçığı',list],['B kitapçığı',list]],3);
 assert(pages.length>2);
 const records=pages.flatMap(c=>logs.get(c));
 for(let i=1;i<=200;i++) assert.equal(records.filter(t=>t.str===i+'.').length,2);
 assert(records.every(t=>t.y<=286));
 assert(records.some(t=>t.str.includes('devam')));
 const bytes=makePdf(pages.map(c=>({w:c.width,h:c.height,jpeg:Buffer.from(c.toDataURL('image/jpeg').split(',')[1],'base64')})));
 const pdf=await PDFDocument.load(bytes);
 assert.equal(pdf.getPageCount(),pages.length);
 const size=pdf.getPage(0).getSize();
 assert(Math.abs(size.width-595.28)<0.01 && Math.abs(size.height-841.89)<0.01);
});
test('Görsel kodlama: boş tuval reddedilir, uzun görsel ve küçük önizleme sınırlanır',()=>{
 const c=document.createElement('canvas');c.width=80;c.height=8000;
 const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);
 for(let i=0;i<c.height;i+=40){ctx.fillStyle='#000';ctx.fillRect(10,i,60,10);}
 const big=encode(c,1400,60000);assert(big.img.startsWith('data:image/'));assert(big.img.length<=60000);
 assert(thumb(c).length<=120000);c.width=0;assert.throws(()=>encode(c),/boş/);
});
test('Eksik görsel otomatik döngü oluşturmaz, boş PDF engellenir, dışa aktarım yeniden dener',async()=>{
 let reads=0;
 const q={id:'q',w:800,h:600,topic:'Test',answer:'<img src=x onerror=alert(1)>',tur:'bosluk',thumb:'bad'};
 const {ctx,errors}=context({listQuestions:async()=>[q],getTest:async()=>({qs:['q']}),getQuestionImg:async()=>{reads++;return null;}});
 await builderView(ctx,'x');await tick(600);assert.equal(reads,1);
 assert.equal($('#pv').querySelectorAll('canvas').length,1);
 await $('#dl').onclick();assert.equal(reads,2);
 assert(errors.some(e=>e.includes('PDF oluşturulmadı')));
 assert(!$('#pane').innerHTML.includes('<img src=x onerror=alert(1)>'));
 ctx.view.innerHTML='';await tick(200);
});
test('İki PDF sayfasındaki parçalar tek soru olarak kaydedilir ve kaynak sayfası korunur',async()=>{
 let saved;
 const {ctx,errors}=context({addQuestion:async(uid,meta,img)=>{saved={meta,img};}});
 kesView(ctx);
 const f=new window.File(['test'],'deneme.pdf',{type:'application/pdf'});
 Object.defineProperty($('#file'),'files',{value:[f],configurable:true});$('#file').onchange({target:$('#file')});
 await until(()=>$('#addpart'));
 $('#ans [data-a=A]').click();$('#addpart').click();
 assert($('#side').textContent.includes('1 parça hazır'));
 $('#next').click();await until(()=>$('#pgno').value==='2');
 assert($('#side').textContent.includes('1 parça hazır'));assert($('#ans [data-a=A]').classList.contains('on'));
 await $('#save').onclick();await until(()=>saved);
 assert.equal(saved.meta.page,1);assert.equal(saved.meta.no,1);assert.equal(saved.meta.answer,'A');
 assert(saved.meta.h>saved.meta.w*0.8);assert.deepEqual(errors,[]);
 ctx.view.innerHTML='';
});
test('Süre sınırı ve bağlantı zaman aşımı',async()=>{
 assert.equal(deadline(100000,1000,0),100000);
 assert.equal(deadline(100000,1000,1),61000);
 assert.equal(deadline(2000,1000,1),2000);
 await assert.rejects(waitFor(new Promise(()=>{}),10),/zaman aşımı/);
 assert.equal(await waitFor(Promise.resolve('ok'),100),'ok');
});
test('Ödev: bağlantı hatasında yeniden dene, cevaplar kalır, ikinci yazma sonrası temizlenir',async()=>{
 let tries=0, payload;
 const ts=x=>({toMillis:()=>x});
 const {ctx}=context({user:()=>({uid:'s'}),odevGet:async()=>({title:'Deneme',n:1,baslangic:ts(Date.now()-60000),bitis:ts(Date.now()+300000),sure:2,gorunum:'yok'}),odevTeslim:async()=>null,odevBaslat:async()=>({at:Date.now(),offset:0}),odevSorular:async()=>[{img:'data:image/png;base64,xx',tur:'coktan'}],odevTeslimGonder:async(id,uid,d)=>{payload=d;if(++tries===1)throw Error('Bağlantı kesildi');}});
 await odevOgrenciView(ctx,'hw');$('#oad').value='Rumuz';$('#ogo').click();await until(()=>$('#oteslim'));
 $('.seg.ans [data-a=A]').click();$('#oteslim').click();await until(()=>$('#oretry'));
 assert.equal(JSON.parse(localStorage.getItem('mt_odev_s_hw')).c[0],'A');
 $('#oretry').click();await until(()=>$('#oc').textContent.includes('Ödevin teslim edildi'));
 assert.equal(tries,2);assert.equal(payload.cevaplar[0],'A');assert.equal(localStorage.getItem('mt_odev_s_hw'),null);
 ctx.view.innerHTML='';
});
test('Ödev: önceden kaydedilmiş teslimde ikinci yazma yapılmaz',async()=>{
 const ts=x=>({toMillis:()=>x});let writes=0;
 const {ctx}=context({user:()=>({uid:'s'}),odevGet:async()=>({title:'Deneme',n:1,baslangic:ts(Date.now()-60000),bitis:ts(Date.now()+300000),sure:2,gorunum:'yok'}),odevTeslim:async()=>({cevaplar:{0:'B'}}),odevTeslimGonder:async()=>{writes++;}});
 await odevOgrenciView(ctx,'hw');assert($('#oc').textContent.includes('Ödevin teslim edildi'));assert.equal(writes,0);
});
test('PDF cevap anahtarı aktarımı sayfaları sırayla üretir',()=>{
 const list=Array.from({length:200},()=>({tur:'bosluk',answer:'abcdefghijk'.repeat(5)}));
 const books=[['A kitapçığı',list],['B kitapçığı',list]];
 const preview=drawKey({},books,1);
 let count=0;const numbers=[];
 const retained=drawKey({},books,1,cv=>{count++;numbers.push(...logs.get(cv).filter(t=>/^\d+\.$/.test(t.str)).map(t=>t.str));cv.width=0;});
 assert.equal(count,preview.length);assert.equal(retained.length,0);assert.equal(numbers.length,400);
});
test('Süre dolduğunda boş cevaplar da otomatik teslim edilir',async()=>{
 const ts=x=>({toMillis:()=>x});let writes=0;
 const {ctx}=context({user:()=>({uid:'s'}),odevGet:async()=>({title:'Deneme',n:1,baslangic:ts(Date.now()-60000),bitis:ts(Date.now()+300000),sure:0.002,gorunum:'yok'}),odevTeslim:async()=>null,odevBaslat:async()=>({at:Date.now(),offset:0}),odevSorular:async()=>[{img:'data:image/png;base64,xx',tur:'coktan'}],odevTeslimGonder:async(id,uid,d)=>{writes++;assert.deepEqual(d.cevaplar,{});}});
 await odevOgrenciView(ctx,'hw');$('#oad').value='Rumuz';$('#ogo').click();await until(()=>$('#oc').textContent.includes('Ödevin teslim edildi'));
 assert.equal(writes,1);ctx.view.innerHTML='';
});
test('Teslimin cevabı kaybolursa sunucu kaydı kontrol edilir ve tekrar yazılmaz',async()=>{
 const ts=x=>({toMillis:()=>x});let reads=0,writes=0;
 const {ctx}=context({user:()=>({uid:'s'}),odevGet:async()=>({title:'Deneme',n:1,baslangic:ts(Date.now()-60000),bitis:ts(Date.now()+300000),sure:2,gorunum:'yok'}),odevTeslim:async()=>++reads===1?null:{cevaplar:{0:'A'}},odevBaslat:async()=>({at:Date.now(),offset:0}),odevSorular:async()=>[{img:'data:image/png;base64,xx',tur:'coktan'}],odevTeslimGonder:async()=>{writes++;throw Error('Yanıt kayıp');}});
 await odevOgrenciView(ctx,'hw');$('#oad').value='Rumuz';$('#ogo').click();await until(()=>$('#oteslim'));
 $('.seg.ans [data-a=A]').click();$('#oteslim').click();await until(()=>$('#oc').textContent.includes('Ödevin teslim edildi'));
 assert.equal(writes,1);assert.equal(reads,2);assert.equal(localStorage.getItem('mt_odev_s_hw'),null);
});
