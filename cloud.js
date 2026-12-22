async function derive(value,salt,iterations){
 const enc=new TextEncoder(),s=crypto.subtle;
 const k=await s.importKey('raw',enc.encode(value),'PBKDF2',false,['deriveBits']);
 const bytes=await s.deriveBits({name:'PBKDF2',salt:enc.encode(salt),iterations,hash:'SHA-256'},k,256);
 return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')
}
window.connect=async function(admin,ready){
 const root='https://www.gstatic.com/firebasejs/10.14.1/firebase-';
 const [core,A,F]=await Promise.all(['app','auth','firestore'].map(m=>import(root+m+'.js')));
 const app=core.initializeApp(firebaseConfig,admin?'owner':'reader'),auth=A.getAuth(app);
 const db=F.getFirestore(app),ref=F.doc(db,'journeys','alisha');
 await A.setPersistence(auth,admin?A.browserSessionPersistence:A.browserLocalPersistence);
 await auth.authStateReady();
 if(!admin){
  const logRef=()=>F.doc(F.collection(db,'sixActivity'));
  let timer=0,started=0,last=0,phase='',leaving=false,sequence=0;
  function pulse(force=false){
   const now=Date.now();
   if(!started||now-started>=3600000||!navigator.onLine)return;
   const next=leaving?'closed':document.hidden?'away':'visible';
   if(!force&&phase===next&&(next!=='visible'||now-last<7000))return;
   const token=++sequence;
   last=now;phase=next;
   const packet={visible:next==='visible',at:F.serverTimestamp()};
   if(next==='closed')packet.closed=true;
   F.setDoc(F.doc(db,'sixPresence',auth.currentUser.uid),packet).catch(()=>{
    if(token===sequence){phase='';last=0}
   })
  }
  function monitor(){
   if(!timer){
    document.addEventListener('visibilitychange',()=>pulse());
    window.addEventListener('pagehide',()=>{leaving=true;pulse()});
    window.addEventListener('pageshow',()=>{leaving=false;pulse(true)});
    window.addEventListener('online',()=>{if(!leaving)pulse(true)});
    timer=setInterval(()=>pulse(),1000)
   }
   started=Date.now();leaving=false;pulse(true)
  }
  const status=async key=>{
   try{await F.getDocFromServer(F.doc(db,'sixAccessStatus',key));return true}
   catch(e){if(e.code==='permission-denied')return false;throw e}
  };
  const fail=safe=>{throw Object.assign(new Error(safe),{safe})};
  const recovery='Abhi safar band hai. Meherbani karke kuch dair baad dobara koshish karein.';
  const cooldown='5 martaba ghalat code dala gaya. Aakhri koshish ke 15 minute baad dobara koshish karein. Aap ki progress mehfooz hai.';
  const checkAccess=async()=>{
   if(!await status('multi4'))fail('Ask the owner to publish the updated Firebase rules and reload.');
   if(!await status('regular'))fail(recovery);
   if(!await status('configured'))fail('The owner needs to finish private PIN setup.');
  };
  const verify=async(kind,proof)=>{
   const user=auth.currentUser||(await A.signInAnonymously(auth)).user;
   if(kind===0&&!demoVisit)await checkAccess();
   const attempt=F.doc(db,'sixAttempts',user.uid);
   const put=n=>F.setDoc(attempt,{kind,proof,n,at:F.serverTimestamp()});
   try{await put(1)}catch(e){
    if(e.code!=='permission-denied')throw e;
    try{await F.updateDoc(attempt,{kind,proof,n:F.increment(1),at:F.serverTimestamp()})}catch(e){
     if(e.code==='permission-denied'){
      if(!demoVisit)await checkAccess();
      if(await status('cooling'))fail(cooldown);
      fail(kind?'Reopen the journey and check the current level.':'Access unavailable. Ask the owner to check Gift access and Firebase rules.');
     }
     throw e
    }
   }
   try{await F.getDocFromServer(F.doc(db,'sixChecks',user.uid))}
   catch(e){
    if(e.code==='permission-denied'&&!demoVisit){
     await F.setDoc(logRef(),{at:F.serverTimestamp(),kind}).catch(()=>{})
    }
    if(e.code==='permission-denied'){
     if(await status('cooling'))fail(cooldown);
     fail(kind?'Incorrect level code.':'Laadli Madam, PIN durust nahi tha. Dobara koshish karein.');
    }
    throw e}
   return user
  };
  ready({F,ref,db,verify,uid:()=>auth.currentUser?.uid,authorize:async(proof,waiting)=>{
   const user=await verify(0,proof);
   const activate=async()=>{
    const r=F.doc(db,'sixSessions',user.uid);
    const v={uid:user.uid,mode:'active',since:F.serverTimestamp(),locked:false};

    const batch=F.writeBatch(db);
    batch.set(r,v);batch.set(logRef(),{kind:-1,at:F.serverTimestamp()});
    try{await batch.commit()}catch(e){
     if(e.code!=='permission-denied')throw e;
     await F.setDoc(r,v)
    }
    monitor()
   };

   try{await activate();return}catch(e){if(e.code!=='permission-denied')throw e;
    if(!demoVisit){await checkAccess();fail('Could not start this session. Reload and check Gift access.')}}
  }});return
 }
 const login=document.querySelector('#login'),msg=document.querySelector('#status');
 window.logout=async()=>{await A.signOut(auth);location.reload()};
 async function start(){
  try{
   await F.getDocFromServer(F.doc(db,'roles',admin?'admin':'player'));await F.getDocFromServer(ref);
   login.hidden=true;
   ready({F,ref,db});
  }catch(e){msg.textContent='Connection or access error. Check internet, account UID and rules. '+(e.code||'');login.hidden=false}
 }
 login.onsubmit=async e=>{
  e.preventDefault();let btn=login.querySelector('button');btn.disabled=true;
  msg.textContent='Connecting…';
  try{await A.signInWithEmailAndPassword(auth,login.elements.email.value.trim(),login.elements.password.value);login.reset();await start()}
  catch(e){msg.textContent='Sign in failed. Check email and password. '+(e.code||'')}
  finally{btn.disabled=false}
 };
 msg.textContent='';login.hidden=false;
 if(auth.currentUser)await start()
}

window.candyTracker=function({F,db},owner=false,statusFor,cap,onCount){
 const ref=F.doc(db,'candy','box'),empty=()=>({n:0,enabled:true,times:{}});
 const control=F.doc(db,'candy','counting');
 let paused=false,controlOnline=false,boxOnline=false;
 let state,online=false,locked=false,message='';
 const day=t=>new Date(t).toLocaleDateString('en-GB',{timeZone:'Asia/Karachi'});
 const today=times=>Object.values(times).filter(t=>t&&day(t.toMillis())===day(Date.now())).length;
 function draw(){
  const status=owner?'':statusFor(state?.n??0,online&&!!state);
  const box=document.getElementById('candyBox');
  const dock=!owner&&document.getElementById('dock');
  if(dock)dock.replaceChildren();
  if(!box)return;
  const sticky=dock&&document.getElementById('finishCandy');
  box.style.cssText='margin:16px auto;padding:16px;border-radius:20px;background:'+(owner?'white':'#32091d66')+';text-align:center;line-height:1.6';
  if(!state){box.textContent=message||'🍬 Connecting…';return}
  const {n,times}=state,enabled=!paused;
  const open=box.querySelector('details')?.open;
  box.innerHTML='<b>🍬 My Candy Journey</b><div>'+n+' / 50 eaten · '+(50-n)+' left</div><div style="margin:10px auto;height:7px;background:#c8879044;border-radius:8px;overflow:hidden"><div style="height:100%;background:#ef8294;width:'+2*n+'%"></div></div>';
  function btn(label,action,disabled=false){
   const b=document.createElement('button');b.textContent=label;b.disabled=disabled||locked||!online;
   if(!owner)b.className='primary';
   b.style.margin='4px';b.onclick=()=>change(action);(sticky?dock:box).append(b)
  }
  if(owner){
   const days={},list=[];
   for(let i=n;i>0;i--){
    const time=times[i];
    if(time){const d=day(time.toMillis());days[d]=(days[d]||0)+1}
    list.push('#'+i+' · '+(time?fmt(time):'Admin adjustment'))
   }
   box.insertAdjacentHTML('beforeend','<div>Today · '+(days[day(Date.now())]||0)+' taps (Pakistan)</div>');
   btn('−1','minus',!n);btn('+1','plus',n===50);btn(!controlOnline?'Checking…':enabled?'Pause':'Resume',enabled?'pause':'resume');btn('Reset count','reset',!n);
   box.insertAdjacentHTML('beforeend','<details '+(open?'open':'')+'><summary>Daily totals & history</summary>'+Object.entries(days).map(([d,v])=>d+' · '+v).join('<br>')+'<hr>'+list.join('<br>')+'</details>')
  }else{
   box.insertAdjacentHTML('beforeend',status);
   if(box.dataset?.final)return;
   const used=today(times);
   box.insertAdjacentHTML('beforeend',typeof dailyCandy==='function'?dailyCandy(used):'<div>Today · '+used+' / 5 · Pakistan</div>');
   if(sticky){
    const count=document.createElement('div');
    count.textContent=n+' / '+cap()+' · '+Math.max(0,cap()-n)+' baqi';
    dock.append(count)
   }
   btn(!online?'Connecting…':!enabled?'Paused by admin':cap()===0&&n<50?'Unlock level first':n>=cap()&&n<50?'Target complete ♥':n===50?'All 50 complete ♥':used>=5?'Daily limit · Midnight PKT':'🍬 Maine ek candy kha li','eat',!enabled||used>=5||n>=cap());
  }
  const note=document.createElement('div');if(!owner&&message.startsWith('✓ Saved')){note.dir='auto';note.style.cssText='font:16px/1.45 "Noto Naskh Arabic",serif;color:#fff3c4;margin-top:4px'}note.textContent=online?message:'Offline · Check connection or access';(sticky?dock:box).append(note)
 }
 async function change(action){
  if(locked||!online)return;
  const switching=action==='pause'||action==='resume';
  if(switching&&(!owner||!confirm(action==='pause'?'Pause candy counting on all devices until you choose Resume? Saved candies will stay intact.':'Resume candy counting on all devices?')))return;
  if(['reset','minus'].includes(action)&&!confirm(action==='reset'?'Clear candy count and all candy history?':'Remove the latest candy entry?'))return;
  locked=true;message='Saving…';draw();
  const expected=state,previousCount=state.n;
  try{
   await F.runTransaction(db,async tx=>{
    if(switching){
     tx.set(control,{paused:action==='pause',at:F.serverTimestamp()});
     return
    }
    const s=await tx.get(ref),v=s.data()||empty();
    if(v.n!==expected.n||v.enabled!==expected.enabled)throw Error('changed');
    if(owner&&['reset','minus'].includes(action)){
     const journey=await tx.get(F.doc(db,'journeys','alisha'));
     tx.set(F.doc(F.collection(db,'progressBackups')),{journey:journey.data()||null,box:s.data()||null,at:F.serverTimestamp(),reason:'Before '+action})
    }
    v.enabled=true;
    if(action==='reset'){v.n=0;v.times={}}
    else if(action==='minus'){delete v.times[v.n--]}
    else{
     if(v.n>=50||(!owner&&(paused||v.n>=cap()||today(v.times)>=5)))throw Error();
     v.times[++v.n]=owner?null:F.serverTimestamp()
    }
    tx.set(ref,v)
   });
   message=owner?'Saved':typeof sweetNotes==='undefined'?'✓ Saved · Tumhari awaaz jitni meethi koi candy nahi ♥':'✓ Saved · '+sweetNotes[previousCount];
   if(!owner&&document.getElementById('candyBox')){draw();rain()}
  }catch(e){message=e.message==='changed'?'Count updated on another browser. Check the latest total.':'Check the count and connection before retrying.'}
  finally{setTimeout(()=>{locked=false;draw()},owner?100:1200)}
 }
 F.onSnapshot(control,{includeMetadataChanges:true},s=>{
  if(s.metadata.hasPendingWrites)return;
  controlOnline=!s.metadata.fromCache;paused=s.data()?.paused===true;
  online=boxOnline&&controlOnline;draw()
 },()=>{controlOnline=online=false;message='Check counting rules and reload.';draw()});
 F.onSnapshot(ref,{includeMetadataChanges:true},s=>{
  if(s.metadata.hasPendingWrites)return;
  boxOnline=!s.metadata.fromCache;online=boxOnline&&controlOnline;state=s.data()||empty();draw();if(owner&&boxOnline&&onCount)onCount(state)
 },()=>{boxOnline=online=false;state=null;message='Candy tracker unavailable. Check access and Firestore rules, then reload.';draw()});
 if(owner)setInterval(draw,60000);
 else{let last=day(Date.now());setInterval(()=>{let d=day(Date.now());if(d!==last){last=d;message='';draw()}},1000)}
 return draw
}
