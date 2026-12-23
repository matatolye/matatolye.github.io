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
const {layout,drawPage,drawKey,builderView,testsView}=await import('../test.js');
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

test('Test listesi yüklenemezse hata metni güvenle gösterilir ve tekrar denenebilir',async()=>{
 let calls=0;
 const {ctx}=context({listTests:async()=>{if(++calls===1)throw Error('<b>Bağlantı hatası</b>');return [];}});
 await testsView(ctx);
 assert.equal($('.notice.err[role="alert"] span').textContent,'<b>Bağlantı hatası</b>');
 $('.retry').click();
 await until(()=>$('#tl .drop'));
 assert.equal(calls,2);
});

test('Tüm yerel JS bağımlılıkları aynı sürümlü importmap içinde',()=>{
 const html=readFileSync('index.html','utf8');
 const imports=JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports;
 for(const f of readdirSync('.').filter(f=>f.endsWith('.js'))){
  const s=readFileSync(f,'utf8');
  for(const m of s.matchAll(/from ["'](\.\/[\w.-]+\.js)["']/g))assert.equal(imports[m[1]],m[1]+'?v=43',m[1]);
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

const {mapLimit,memo,pageSlice,presencePolicy,canHeartbeat,onDetach}=await import('../perf.js');
const {bankaView}=await import('../soru.js');
test('Girişte oyun ve PDF modülleri indirilmez; tüm dinamik yollar sürümlü ve geçerli',async()=>{
 const source=readFileSync('app.js','utf8');
 const statics=[...source.matchAll(/from ["'](\.\/[\w.-]+\.js)["']/g)].map(m=>m[1]);
 assert.deepEqual(statics.sort(),['./admin.js','./config.js','./fb.js']);
 const imports=JSON.parse(readFileSync('index.html','utf8').match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports;
 for(const m of source.matchAll(/import\("([^"]+)"\), "([^"]+)"/g)){
   assert.equal(imports[m[1]],m[1]+'?v=43');
   const mod=await import('../'+m[1].slice(2));
   assert.equal(typeof mod[m[2]],'function',m[2]);
 }
});
test('Görsel önbelleği: ortak istek, ağırlık sınırı, en eski erişimin silinmesi',async()=>{
 const c=memo({maxEntries:3,maxWeight:6,weight:v=>v.length});let calls=0;
 const load=async()=>{calls++;await tick();return 'aa'};
 assert.deepEqual(await Promise.all([c.read('a',load),c.read('a',load),c.read('a',load)]),['aa','aa','aa']);
 assert.equal(calls,1);
 c.set('b','bb');c.set('c','cc');c.get('a');c.set('d','dd');
 assert.equal(c.get('b'),undefined);assert.equal(c.get('a'),'aa');
 assert.deepEqual(c.stats(),{entries:3,weight:6,pending:0});
 c.set('big','1234567');assert.equal(c.get('big'),undefined);
});
test('Önbellek hatayı ve boş cevabı saklamaz, silinen bekleyen istek geri dönmez',async()=>{
 const c=memo();let calls=0;
 await assert.rejects(c.read('x',()=>{throw Error('offline')}),/offline/);
 assert.equal(await c.read('x',()=>null),null);
 assert.equal(await c.read('x',()=>++calls),1);
 let finish;const slow=c.read('slow',()=>new Promise(r=>finish=r));
 await tick();c.delete('slow');finish('old');assert.equal(await slow,'old');assert.equal(c.get('slow'),undefined);
 const other=memo();assert.equal(other.get('x'),undefined);
});
test('Ağ işlerinin paralellik sınırı ve sırası korunur; hata sonrası yeni iş açılmaz',async()=>{
 let active=0,peak=0;
 const result=await mapLimit(Array.from({length:30},(_,i)=>i),6,async i=>{
  active++;peak=Math.max(peak,active);await tick((30-i)%5+1);active--;return i*2;
 });
 assert.equal(peak,6);assert.deepEqual(result,Array.from({length:30},(_,i)=>i*2));
 let started=0;
 await assert.rejects(mapLimit([0,1,2,3,4],2,async n=>{started++;if(n===0)throw Error('stop');await tick()}),/stop/);
 assert.equal(started,2);
});
test('Soru bankası: 145 soru, 60 kart, sayfalar arası toplu seçim ve filtre',async()=>{
 const qs=Array.from({length:145},(_,i)=>({id:'q'+i,thumb:'mini',level:i<70?'kolay':'zor',answer:'A'}));
 const {ctx}=context({listQuestions:async()=>qs});await bankaView(ctx);
 assert.equal(document.querySelectorAll('.qc').length,60);
 $('[data-page-step="1"]').click();assert.equal($('.qc').dataset.id,'q60');
 $('#bon').click();$('.qc').click();assert.equal(document.querySelectorAll('.qc.chosen').length,1);
 $('[data-page-step="-1"]').click();assert.equal(document.querySelectorAll('.qc.chosen').length,0);
 $('[data-page-step="1"]').click();assert.equal(document.querySelectorAll('.qc.chosen').length,1);
 $('#ball').click();assert.match($('.bulkbar').textContent,/145 soru seçildi/);
 $('[data-page-step="1"]').click();assert.equal(document.querySelectorAll('.qc').length,25);
 $('#fl').value='kolay';$('#fl').dispatchEvent(new window.Event('change'));
 assert.equal($('.qc').dataset.id,'q0');assert.equal(document.querySelectorAll('.qc').length,60);
 assert.equal(pageSlice(qs,99).index,2);
});
test('Canlılık: aralık, görünürlük, bitiş, kopuş süresi ve ekran temizliği',async()=>{
 for(const [kind,interval,expires,count] of [['grup',15000,45000,240],['bireysel',30000,90000,120]]){
  assert.deepEqual(presencePolicy(kind),{interval,expires});
  let beats=0,last=0;
  for(let t=5000;t<=3600000;t+=5000) if(canHeartbeat(kind,'run',t-last,true,true)){beats++;last=t;}
  assert.equal(beats,count);
  for(const phase of ['end',null])assert.equal(canHeartbeat(kind,phase,interval,true,true),false);
  assert.equal(canHeartbeat(kind,'run',interval,false,true),false);
  assert.equal(canHeartbeat(kind,'run',interval,true,false),false);
 }
 const root=document.createElement('div');document.body.append(root);
 let ended=0;const stop=onDetach(root,()=>ended++);root.innerHTML='<p>oyun</p>';await tick();assert.equal(ended,0);
 root.remove();await until(()=>ended===1,1500);assert.equal(ended,1);stop();assert.equal(ended,1);
});

const {odevListeView}=await import('../odev.js');
const {feedbackView}=await import('../feedback.js');
test('Ödev silme: onay yoksa işlem yok; kesilen silme tekrar denenir; test bankası etkilenmez',async()=>{
 let state={id:'a',title:'Deneme',baslangic:{toMillis:()=>0},bitis:{toMillis:()=>1000},gorunum:'puan',n:1}, calls=0;
 const {ctx}=context({odevListe:async()=>state?[state]:[],odevSil:async (id,uid)=>{
   assert.equal(id,'a');assert.equal(uid,'t');calls++;
   if(calls===1){state.deleting=true;throw Error('offline');}state=null;
 }});
 await odevListeView(ctx);
 globalThis.confirm=()=>false; $('[data-delete]').click();await tick();assert.equal(calls,0);
 globalThis.confirm=()=>true; $('[data-delete]').click();await until(()=>document.body.textContent.includes('Silmeyi tamamla'));
 assert.equal(calls,1);assert.equal($('[data-link]'),null);
 $('[data-delete]').click();await until(()=>document.body.textContent.includes('Henüz ödev yayınlamadın'));
 assert.equal(calls,2);
});
test('Öneri kutusu: gönderim, boş mesaj reddi, güvenli metin ve yönetici durum değişikliği',async()=>{
 const items=[];let status;
 const {ctx}=context({feedbackSend:async (uid,kind,message)=>{assert.equal(uid,'t');items.push({id:'f',uid,kind,message,email:'t@example.org',status:'new'});},feedbackList:async()=>items,feedbackStatus:async(id,v)=>{status=v;items[0].status=v;}});
 await feedbackView(ctx);
 const form=$('#feedbackForm');
 form.elements.message.value='  ';form.dispatchEvent(new window.Event('submit',{cancelable:true}));await tick();assert.equal(items.length,0);
 form.elements.kind.value='istek';form.elements.message.value='<script>test</script>';
 form.dispatchEvent(new window.Event('submit',{cancelable:true}));await until(()=>$('#feedbackList').textContent.includes('<script>test</script>'));
 assert.equal($('#feedbackList script'),null);assert.equal(items.length,1);
 assert.equal($('#feedbackList').textContent.includes('t@example.org'),false);
 await feedbackView(ctx,true);
 assert.match($('#feedbackList').textContent,/t@example.org/);
 $('[data-status]').value='done';$('[data-status]').dispatchEvent(new window.Event('change'));
 await until(()=>$('#feedbackList').textContent.includes('Tamamlandı'));assert.equal(status,'done');
});

test('Yönetici öneri önbelleği: arka plan okumasını paylaşır, 30 sn sonra ve yenilemede günceller', async()=>{
 const {shortCache}=await import('../perf.js');
 let now=0, reads=0, finish;
 const c=shortCache(30000,()=>now), first=()=>{reads++;return new Promise(r=>finish=r)};
 const prefetched=c.read(first), opened=c.read(first);
 await tick();assert.equal(reads,1);finish(['a']);
 assert.deepEqual(await prefetched,['a']);assert.deepEqual(await opened,['a']);
 const fetch=async()=>[++reads];
 now=29999;assert.deepEqual(await c.read(fetch),['a']);assert.equal(reads,1);
 now=30000;assert.deepEqual(await c.read(fetch),[2]);
 assert.deepEqual(await c.read(fetch,true),[3]);
 c.invalidate();assert.deepEqual(await c.read(fetch),[4]);
 const other=shortCache(30000,()=>now);assert.deepEqual(await other.read(fetch),[5]);
 let release;const late=c.read(()=>new Promise(r=>release=r),true);await tick();
 c.invalidate();release(['eski']);await late;assert.deepEqual(await c.read(fetch),[6]);
});
test('Gelen öneriler: durum ve silme işlemi listeyi tekrar indirmez, Yenile sunucu okuması ister',async()=>{
 let reads=0, forced=[], rows=[{id:'f',kind:'istek',message:'Deneme',email:'t@example.org',status:'new'}];
 const {ctx}=context({
   feedbackList:async(uid,admin,force)=>{reads++;forced.push(force);return rows.map(r=>({...r}));},
   feedbackStatus:async(id,status)=>{rows[0].status=status;},feedbackDelete:async()=>{rows=[];}
 });
 await feedbackView(ctx,true);assert.equal(reads,1);
 $('[data-status]').value='done';$('[data-status]').dispatchEvent(new window.Event('change'));
 await until(()=>$('#feedbackList').textContent.includes('Tamamlandı'));assert.equal(reads,1);
 $('#feedbackRefresh').click();await until(()=>reads===2&&!$('#feedbackRefresh').disabled);assert.equal(forced[1],true);
 $('[data-remove]').click();await until(()=>$('#feedbackList').textContent.includes('Henüz mesaj yok'));assert.equal(reads,2);
});

const {adminView}=await import('../admin.js');
test('Yönetici: yavaş ilk okuma sırasında tek sorgu, sekmeler anlık, güncelleme sonrası yeniden okuma yok',async()=>{
 let reads=0, writes=0, resolve, forced=[], teachers=[
  {id:'a',name:'Bekleyen öğretmen',status:'pending',createdAt:{seconds:2}},
  {id:'b',name:'Onaylı öğretmen',status:'approved',createdAt:{seconds:1}}
 ];
 const {ctx}=context({
  listUsers:async(force)=>{reads++;forced.push(force);if(reads===1)await new Promise(r=>resolve=r);return teachers.map(r=>({...r}));},
  feedbackList:async()=>[],
  setStatus:async(id,status)=>{writes++;teachers.find(t=>t.id===id).status=status;}
 });
 const opened=adminView(ctx);
 $('[data-t=all]').click();$('[data-t=pending]').click();$('[data-t=all]').click();
 assert.equal(reads,1);assert.match($('#list').textContent,/Yükleniyor/);
 resolve();await opened;
 assert.match($('#list').textContent,/Bekleyen öğretmen/);assert.match($('#list').textContent,/Onaylı öğretmen/);
 $('[data-t=pending]').click();assert.match($('#list').textContent,/Bekleyen öğretmen/);assert.doesNotMatch($('#list').textContent,/Onaylı öğretmen/);
 $('[data-act=approved]').click();await until(()=>$('#list').textContent.includes('Bekleyen başvuru yok'));
 assert.equal(writes,1);assert.equal(reads,1);
 $('[data-t=all]').click();assert.equal(document.querySelectorAll('#list .st.approved').length,2);
 teachers.push({id:'c',name:'Yeni başvuru',status:'pending'});
 $('#adminRefresh').click();await until(()=>$('#list').textContent.includes('Yeni başvuru'));
 assert.equal(reads,2);assert.equal(forced[1],true);
 $('[data-t=pending]').click();assert.match($('#list').textContent,/Yeni başvuru/);assert.equal(reads,2);
});
test('Yönetici: başarısız onay görünümü değiştirmez, ayrılmış ekrana geç gelen cevap yazılmaz',async()=>{
 let resolve, reads=0;
 const {ctx,errors}=context({listUsers:async()=>{reads++;return [{id:'x',name:'Öğretmen X',status:'pending'}];},feedbackList:async()=>[],setStatus:async()=>{throw Error('offline')}});
 await adminView(ctx);
 $('[data-act=approved]').click();await until(()=>errors.length===1);
 assert.match($('#list').textContent,/Öğretmen X/);assert.equal(reads,1);
 const other=context({listUsers:async()=>new Promise(r=>resolve=r),feedbackList:async()=>[]});
 const pending=adminView(other.ctx);other.ctx.view.remove();resolve([{id:'y',name:'Gizli öğretmen',status:'pending'}]);await pending;
 assert.doesNotMatch(document.body.textContent,/Gizli öğretmen/);
});

test('Açılış: aynı kimlik saklama sırası korunur, kullanılmayan popup/redirect başlatılmaz',()=>{
 const source=readFileSync('fb.js','utf8'), html=readFileSync('index.html','utf8');
 assert.match(source,/initializeAuth\(app,\s*\{\s*persistence:\s*\[indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence\]/);
 assert.doesNotMatch(source,/getAuth\(app\)|popupRedirectResolver\s*:/);
 assert.match(html,/rel="preconnect" href="https:\/\/www\.gstatic\.com"/);
 assert.match(html,/rel="modulepreload" href="https:\/\/www\.gstatic\.com\/firebasejs\/10\.12\.2\/firebase-auth\.js"/);
 assert.match(html,/id="bootRetry" hidden/);
});
test('Açılış ve menü: oturum hazır olmadan giriş gösterilmez, destek kutusu ana sayfadan ayrılır, yönetici listesi profille paralel başlar',async()=>{
 const {ADMIN_EMAIL}=await import('../config.js');
 document.body.classList.add('starting');
 document.body.innerHTML='<header class="top"><a class="brand" href="#/">MatAtölye</a><nav id="nav"></nav></header><main id="view"><div class="startup"><p id="bootStatus">Uygulama hazırlanıyor…</p></div></main>';
 history.replaceState(null,'','/#/');
 let authCallback, hashCallback, user={uid:'t',email:'teacher@example.org',emailVerified:true}, releaseProfile, profileCalls=0, adminReads=0;
 const fake={
  user:()=>user, onAuth:cb=>{authCallback=cb;}, syncToken:async()=>{},
  getProfile:async()=>{profileCalls++;if(user.uid==='admin')return new Promise(r=>releaseProfile=r);return {name:'İpek Öztürk',status:'approved',school:'<b>Okul</b>'};},
  listUsers:async()=>{adminReads++;return [];}, feedbackList:async()=>[], signOut:async()=>{}
 };
 globalThis.__matAppTestFb=fake;
 const oldAdd=globalThis.addEventListener, oldDescriptor=Object.getOwnPropertyDescriptor(globalThis,"addEventListener");
 Object.defineProperty(globalThis,"addEventListener",{configurable:true,value:(event,cb,...args)=>{if(event==='hashchange')hashCallback=cb;else oldAdd(event,cb,...args);}});
 try{
  let src=readFileSync('app.js','utf8').replace('import { fb } from "./fb.js";','const fb = globalThis.__matAppTestFb;');
  src=src.replace(/(["'])(\.\/[\w.-]+\.js)\1/g,(_,q,path)=>q+new URL('../'+path.slice(2),import.meta.url).href+q);
  await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));
  hashCallback();assert.equal(profileCalls,0);assert.match($('#view').textContent,/Oturum açılıyor/);
  authCallback();
  assert.ok(document.body.classList.contains('starting'));
  assert.match($('#bootStatus').textContent,/Oturum doğrulanıyor/);
  await until(()=>document.querySelectorAll('.tile').length===4);
  assert.ok(!document.body.classList.contains('starting'));
  assert.deepEqual([...document.querySelectorAll('.desk .tile')].map(a=>a.getAttribute('href')),
    ['#/kes','#/banka','#/test','#/oyunlar']);
  assert.equal($('.welcome h1').textContent,'Hoş geldin, İpek Öztürk');
  assert.equal($('.welcome p').textContent,'<b>Okul</b>');
  assert.equal($('.welcome p b'),null);
  assert.equal($('.welcome .avatar').textContent,'İÖ');
  assert.equal($(".welcome .avatar").getAttribute("href"),"#/profil");
  assert.ok($("#nav a[href='#/profil']"));
  assert.equal($('#nav [aria-current]').getAttribute('href'),'#/');
  assert.ok(!$('#nav a[href="#/yonetici"]'));
  const toggle=$('#menuToggle'), expanded=toggle.getAttribute('aria-expanded');
  toggle.click();
  assert.notEqual(toggle.getAttribute('aria-expanded'),expanded);
  toggle.click();
  assert.equal(toggle.getAttribute('aria-expanded'),expanded);
  assert.equal($('.tile[href="#/oneri"]'),null);
  assert.ok($('#nav .nav-bottom a[href="#/oneri"]'));
  assert.ok($('#nav .nav-bottom #logout'));
  history.replaceState(null,'','/#/oyunlar');hashCallback();
  await until(()=>$('.games'));
  const games=[...document.querySelectorAll('#gamesGrid a')];
  assert.deepEqual(games.map(a=>a.getAttribute('href')),
    ['#/yarisma','#/jeopardy','#/eslestirme','#/hafiza','#/kaydirma','#/carkifelek','#/milyoner','#/cikis']);
  for(const link of games) assert.ok(readFileSync(link.querySelector('img').getAttribute('src')).length);
  assert.equal(adminReads,0);
  user={uid:'new',email:'<b>teacher</b>@example.org',emailVerified:false};
  fake.reloadUser=async()=>user;
  history.replaceState(null,'','/#/');authCallback();
  await until(()=>$('#done'));
  assert.equal($('.account-step strong').textContent,user.email);
  assert.equal($('.account-step strong b'),null);
  assert.equal($('#re'),null);
  let status='pending';
  const originalProfile=fake.getProfile;
  fake.getProfile=async()=>({name:'Yeni öğretmen',status});
  user.emailVerified=true;
  $('#done').click();
  await until(()=>$('.account-step #re'));
  assert.equal($('.desk'),null);
  status='approved';
  $('#re').click();
  await until(()=>$('.welcome'));
  assert.ok(!document.body.classList.contains('login'));
  fake.getProfile=originalProfile;
  user={uid:'admin',email:ADMIN_EMAIL,emailVerified:true};
  history.replaceState(null,'','/#/yonetici');authCallback();
  await until(()=>typeof releaseProfile==='function');
  assert.ok(!document.body.classList.contains('teacher-home'));
  assert.ok(!$('#menuToggle'));
  assert.ok($('#nav a[href="#/yonetici"]'));
  assert.equal(adminReads,1);await until(()=>$('#list')?.textContent.includes('Bekleyen başvuru yok'));
  assert.equal($('#nav .nav-bottom a[href="#/oneri"]'),null);
  releaseProfile({name:'Yönetici',status:'approved'});
  await until(()=>!!$('#nav .nav-bottom a[href="#/oneri"]'));
 } finally { Object.defineProperty(globalThis,"addEventListener",oldDescriptor);delete globalThis.__matAppTestFb; }
});
