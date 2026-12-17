window.connect=async function(admin,ready){
 const root='https://www.gstatic.com/firebasejs/10.14.1/firebase-';
 const [core,A,F]=await Promise.all(['app','auth','firestore'].map(m=>import(root+m+'.js')));
 const app=core.initializeApp(firebaseConfig,admin?'owner':'reader'),auth=A.getAuth(app);
 const db=F.getFirestore(app),ref=F.doc(db,'journeys','alisha');
 await A.setPersistence(auth,admin?A.browserSessionPersistence:A.browserLocalPersistence);
 await auth.authStateReady();
 if(!admin){
  ready({F,ref,db,authorize:async(proof,waiting)=>{
   const user=auth.currentUser||(await A.signInAnonymously(auth)).user;
   try{await F.getDocFromServer(ref);return}
   catch(e){if(e.code!=='permission-denied')throw e}
   if(new URLSearchParams(location.search).get('test')!=='1'){
    await F.setDoc(F.doc(db,'roles','player'),{uid:user.uid,mode:'active',proof});
    await F.getDocFromServer(ref);return
   }
   const req=F.doc(db,'requests',user.uid);
   const code=Array.from(crypto.getRandomValues(new Uint8Array(4)),n=>n.toString(16).padStart(2,'0')).join('').toUpperCase();
   await F.setDoc(req,{code,at:F.serverTimestamp()});
   waiting(code);
   await new Promise((resolve,reject)=>{
    const stop=F.onSnapshot(req,{includeMetadataChanges:true},s=>{
     if(s.metadata.fromCache||s.metadata.hasPendingWrites)return;
     if(!s.exists()||s.data().code!==code){stop();resolve()}
    },reject);
   });
   await F.getDocFromServer(ref)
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
