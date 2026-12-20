import {initializeTestEnvironment,assertFails,assertSucceeds} from '@firebase/rules-unit-testing';
import {writeBatch,doc,setDoc,getDoc,updateDoc,deleteDoc,collection,getDocs,serverTimestamp,setLogLevel,query,where} from 'firebase/firestore';
import {readFileSync} from 'node:fs';
setLogLevel('silent');
const env = await initializeTestEnvironment({projectId:'demo-mat',firestore:{
  host:'127.0.0.1',port:8080,rules:readFileSync('firestore.rules','utf8')
}});
let count = 0;
async function check(allowed, op) {
  await (allowed ? assertSucceeds : assertFails)(op);
  console.log('OK', ++count);
}
try {
  await env.clearFirestore();
  const teacher = env.authenticatedContext('t',{email_verified:true,email:'teacher@example.org'}).firestore();
  const student = env.authenticatedContext('s').firestore();
  const T = path => doc(teacher,path), S = path => doc(student,path);
  const now = Date.now(), past = new Date(now-60000), future = new Date(now+300000);
  const hw = {owner:'t',n:1,sure:1,baslangic:past,bitis:future,gorunum:'puan',published:false,createdAt:serverTimestamp()};
  await env.withSecurityRulesDisabled(async ctx=>{
    const db=ctx.firestore();
    await setDoc(doc(db,'users/t'),{status:'approved',role:'teacher'});
    for (const mode of ['dogru','yok','expired']) {
      const root='odev/'+mode;
      await setDoc(doc(db,root),{...hw,published:true,gorunum:mode==='expired'?'puan':mode,bitis:mode==='expired'?future:past});
      await setDoc(doc(db,root+'/anahtar/0'),{cevap:'A'});
      if(mode==='expired') await setDoc(doc(db,root+'/starts/s'),{at:new Date(now-120000)});
      else await setDoc(doc(db,root+'/teslim/s'),{ad:'X'});
    }
  });
  await check(false,updateDoc(T('users/t'),{role:'admin'}));
  await check(true,setDoc(T('users/t/questions/a'),{x:1}));
  await check(false,getDoc(S('users/t/questions/a')));
  await check(true,setDoc(T('odev/a'),hw));
  await check(false,getDoc(S('odev/a')));
  await check(true,setDoc(T('odev/a/anahtar/0'),{cevap:'A'}));
  await check(true,setDoc(T('odev/a/sorular/0'),{img:'x'}));
  await check(true,updateDoc(T('odev/a'),{published:true}));
  await check(false,getDocs(collection(student,'odev')));
  await check(true,getDocs(query(collection(teacher,'odev'),where('owner','==','t'))));
  await check(false,getDoc(S('odev/a/sorular/0')));
  await check(true,setDoc(S('odev/a/starts/s'),{at:serverTimestamp()}));
  await check(false,setDoc(S('odev/a/starts/s'),{at:serverTimestamp()}));
  await check(true,getDoc(S('odev/a/sorular/0')));
  const submission={ad:'X',cevaplar:{0:'A'},at:serverTimestamp()};
  await check(true,setDoc(S('odev/a/teslim/s'),submission));
  await check(false,setDoc(S('odev/a/teslim/s'),submission));
  await check(false,getDoc(S('odev/a/anahtar/0')));
  await check(false,getDoc(S('odev/yok/anahtar/0')));
  await check(true,getDoc(S('odev/dogru/anahtar/0')));
  await check(false,setDoc(S('odev/expired/teslim/s'),submission));
  await check(true,setDoc(T('odev/a/puan/s'),{d:1}));
  await check(true,getDoc(S('odev/a/puan/s')));
  await check(false,setDoc(S('odev/a/puan/s'),{d:0}));
  const game={owner:'t',kind:'birey',phase:'ready',run:false,st:0,qi:0,types:{'0_0':'coktan','0_1':'dy'},flow:'soru',left:60000,hint:true};
  await check(true,setDoc(T('live/l'),game));
  const player=S('live/l/p/s');
  await check(true,setDoc(player,{name:'X',slot:null,joined:now,a:{},h:{},spin:{},beat:serverTimestamp()}));
  const answer={'a.0_0':'A',last:'0_0'};
  await check(false,updateDoc(player,answer));
  await check(true,updateDoc(T('live/l'),{phase:'run',run:true,at:serverTimestamp()}));
  await check(true,getDoc(S('live/l/q/0_0')));
  await check(false,getDoc(S('live/l/q/0_1')));
  await check(false,updateDoc(player,{'a.0_1':'D',last:'0_1'}));
  await check(true,updateDoc(player,answer));
  await check(false,updateDoc(player,{'a.0_0':'B'}));
  await check(true,updateDoc(player,{beat:serverTimestamp()}));
  await check(false,getDoc(S('live/l/key/ans')));
  await check(true,updateDoc(T('live/l'),{phase:'end',run:false}));
  await check(false,updateDoc(player,{name:'Y'}));
  await check(true,setDoc(T('live/g'),{...game,kind:'grup',groups:2,flow:'asama',roster:{'0':'s'},wheel:true,wheelBy:'telefon'}));
  const group=S('live/g/p/s');
  await check(true,setDoc(group,{name:'',slot:0,joined:now,a:{},h:{},spin:{},beat:serverTimestamp()}));
  await check(true,updateDoc(group,{'spin.0':true,last:'0'}));
  await check(true,updateDoc(T('live/g'),{phase:'run',run:true,at:serverTimestamp()}));
  await check(true,updateDoc(group,{'h.0_0':1,last:'0_0'}));
  await check(true,updateDoc(group,{'a.0_1':'D',last:'0_1'}));
  await check(false,updateDoc(group,{slot:3}));
  await check(true,updateDoc(T('live/g'),{run:false}));
  await check(false,updateDoc(group,answer));
  await check(false,getDoc(S('live/g/q/0_0')));
  await check(false,getDoc(S('odev/a/teslim/other')));
  await check(false,updateDoc(T('odev/a'),{owner:'s'}));
  await check(false,getDoc(doc(env.unauthenticatedContext().firestore(),'odev/a')));
  // Öğretmenlerin birbirine ait ödevleri kapatması veya silmesi yasak.
  await env.withSecurityRulesDisabled(async ctx=>{
    await setDoc(doc(ctx.firestore(),'users/other'),{status:'approved',role:'teacher'});
  });
  const other=env.authenticatedContext('other',{email_verified:true,email:'other@example.org'}).firestore();
  const admin=env.authenticatedContext('admin',{email_verified:true,email:'kalmehmet33@gmail.com'}).firestore();
  const O=path=>doc(other,path), A=path=>doc(admin,path);
  await check(false,deleteDoc(T('odev/a')));
  await check(false,deleteDoc(T('odev/a/teslim/s')));
  await check(false,updateDoc(O('odev/a'),{deleting:true}));
  await check(false,updateDoc(S('odev/a'),{deleting:true}));
  await check(false,updateDoc(T('odev/a'),{deleting:true,owner:'other'}));
  await check(true,updateDoc(T('odev/a'),{deleting:true}));
  await check(false,updateDoc(T('odev/a'),{deleting:false}));
  await check(false,updateDoc(T('odev/a'),{published:true}));
  await check(false,getDoc(S('odev/a')));
  await check(false,getDoc(S('odev/a/teslim/s')));
  await check(false,getDoc(S('odev/a/starts/s')));
  await check(false,getDoc(S('odev/a/puan/s')));
  await check(false,getDoc(S('odev/a/sorular/0')));
  await check(false,setDoc(S('odev/a/teslim/s'),submission));
  await check(false,setDoc(T('odev/a/puan/s'),{d:0}));
  await check(false,setDoc(T('odev/a/sorular/1'),{img:'y'}));
  for(const path of ['starts/s','sorular/0','anahtar/0','puan/s','teslim/s']){
    await check(false,deleteDoc(O('odev/a/'+path)));
    await check(true,getDocs(collection(teacher,'odev/a/'+path.split('/')[0])));
    await check(true,deleteDoc(T('odev/a/'+path)));
  }
  await check(true,setDoc(T('odev/a'),{owner:'t',deleting:true,deleted:true}));
  await check(false,setDoc(O('odev/a'),{...hw,owner:'other'}));
  await check(false,setDoc(T('odev/a'),hw));
  await check(false,getDoc(S('odev/a')));
  // Öneri kutusu: kimlik sahteciliği, rol yükseltme, başka öğretmenin kaydı.
  const idea={uid:'t',email:'teacher@example.org',kind:'oneri',message:'Yeni bir araç',status:'new',createdAt:serverTimestamp()};
  await check(true,setDoc(T('feedback/f'),idea));
  await check(false,setDoc(S('feedback/x'),idea));
  await check(false,setDoc(T('feedback/x'),{...idea,uid:'other'}));
  await check(false,setDoc(T('feedback/x'),{...idea,email:'other@example.org'}));
  await check(false,setDoc(T('feedback/x'),{...idea,status:'done'}));
  await check(false,setDoc(T('feedback/x'),{...idea,message:'x'.repeat(1501)}));
  await check(true,getDoc(T('feedback/f')));
  await check(false,getDoc(O('feedback/f')));
  await check(false,getDocs(collection(teacher,'feedback')));
  await check(true,getDocs(query(collection(teacher,'feedback'),where('uid','==','t'))));
  await check(true,getDocs(collection(admin,'feedback')));
  await check(false,updateDoc(T('feedback/f'),{status:'done'}));
  await check(false,deleteDoc(T('feedback/f')));
  await check(false,updateDoc(A('feedback/f'),{message:'changed'}));
  await check(true,updateDoc(A('feedback/f'),{status:'review'}));
  await check(true,updateDoc(A('feedback/f'),{status:'done'}));
  await check(true,deleteDoc(A('feedback/f')));

  const session='dosya/ABCDEFGHJKLMNPQRSTUV';
  const meta={owner:'t',open:true,createdAt:serverTimestamp(),expiresAt:future};
  await check(false,setDoc(S(session),meta));
  await check(false,setDoc(T(session),{...meta,expiresAt:new Date(now+3600000)}));
  await check(true,setDoc(T(session),meta));
  await check(true,getDoc(S(session)));
  await check(false,getDocs(collection(student,'dosya')));
  const part={fid:'f_test',sender:'s',data:'YWJj',idx:0};
  const chunk=session+'/chunks/f_test_0';
  await check(false,setDoc(S(chunk),part));
  const upload=writeBatch(student);
  upload.set(S(chunk),part);
  upload.set(S(session+'/files/f_test'),{sender:'s',name:'test.txt',note:'',size:3,type:'text/plain',chunks:1,createdAt:serverTimestamp()});
  await check(true,upload.commit());
  await check(false,getDoc(S(chunk)));
  await check(true,getDoc(T(chunk)));
  await check(false,updateDoc(S(session),{open:false}));
  await check(true,updateDoc(T(session),{open:false}));
  await check(false,updateDoc(T(session),{open:true}));
  await check(false,setDoc(S(session+'/files/f_closed'),{sender:'s',name:'test.txt',note:'',size:3,type:'text/plain',chunks:1,createdAt:serverTimestamp()}));
  await check(true,deleteDoc(T(chunk)));
} finally {await env.cleanup();}
