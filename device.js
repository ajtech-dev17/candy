const demoVisit=new URLSearchParams(location.search).get('test')==='1';
const handleKey='six.secure.4',lockKey='six.lock.v1';
const rand=n=>crypto.getRandomValues(new Uint8Array(n));
let leaving=false,watching=false,lastActivity=Date.now();
try{localStorage.removeItem('six.trust.v1');indexedDB.deleteDatabase('six-private')}catch{}
function clearTrust(){try{localStorage.removeItem(handleKey)}catch{}}
async function protect(id,salt){
 const credential=await navigator.credentials.get({publicKey:{challenge:rand(32),allowCredentials:[{id:new Uint8Array(id),type:'public-key'}],userVerification:'required',timeout:60000,extensions:{prf:{eval:{first:new Uint8Array(salt)}}}}});
 const bytes=credential.getClientExtensionResults().prf?.results?.first;
 if(!bytes)throw Error('PRF unavailable');
 return crypto.subtle.importKey('raw',bytes,'AES-GCM',false,['encrypt','decrypt'])
}
async function remember(proof){
 clearTrust();
 try{
  const cred=await navigator.credentials.create({publicKey:{rp:{name:'Six Chapters'},user:{id:rand(32),name:'Candy Journey',displayName:'Candy Journey'},challenge:rand(32),pubKeyCredParams:[{type:'public-key',alg:-7},{type:'public-key',alg:-257}],authenticatorSelection:{authenticatorAttachment:'platform',userVerification:'required'},timeout:60000,extensions:{prf:{}}}});
  if(!cred.getClientExtensionResults().prf?.enabled)throw Error();
  const id=[...new Uint8Array(cred.rawId)],salt=[...rand(32)],iv=rand(12);
  const key=await protect(id,salt);
  const blob=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(proof));
  localStorage.setItem(handleKey,JSON.stringify({uid:cloud.uid(),expires:Date.now()+30*86400000,id,salt,iv:[...iv],blob:[...new Uint8Array(blob)]}))
 }catch{alert('Device unlock unavailable or cancelled. Use your 4-digit PIN next time.')}
}
function offerUnlock(c){
 if(demoVisit)return;
 let r;try{r=JSON.parse(localStorage.getItem(handleKey))}catch{}
 if(!r||r.uid!==c.uid()||r.expires<Date.now())return;
 const b=document.createElement('button');b.className='primary';b.textContent='Unlock with device';
 form.before(b);
 b.onclick=async()=>{
  b.disabled=true;
  try{
   const key=await protect(r.id,r.salt);
   const proof=(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:new Uint8Array(r.iv)},key,new Uint8Array(r.blob))));
   await c.authorize(proof,()=>{});await resume()
  }catch(e){err.textContent='Use your PIN to continue.';if(e.safe||e.code==="permission-denied")clearTrust()}
  finally{b.disabled=false}
 }
}
async function lockGift(){
 if(leaving)return;
 leaving=true;document.body.hidden=true;clearTrust();
 try{localStorage.setItem(lockKey,String(Date.now()))}catch{}
 try{await Promise.race([cloud.F.updateDoc(cloud.F.doc(cloud.db,'roles','player'),{locked:true}),new Promise(r=>setTimeout(r,1500))])}catch{}
 location.reload()
}
window.addEventListener('storage',e=>{if(e.key===lockKey&&!leaving){document.body.hidden=true;location.reload()}});
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
function watchAccess(c){
 if(watching)return;
 watching=true;lastActivity=Date.now();
 let pending=false;
 const hide=()=>{document.body.style.visibility='hidden'};
 const check=async()=>{
  if(leaving||pending||document.hidden)return;
  if(!navigator.onLine||Date.now()-lastActivity>=300000){hide();return location.reload()}
  pending=true;
  try{
   const result=(await c.F.getDocFromServer(c.ref)).data()||{step:0};
   if(result.step!==j.step&&!busy)return location.reload();
   if(!document.hidden&&navigator.onLine&&!leaving)document.body.style.visibility=''
  }catch(e){hide();if(e.safe||e.code==="permission-denied")clearTrust();location.reload()}
  finally{pending=false}
 };
 for(const name of ['pointerdown','keydown','scroll'])window.addEventListener(name,()=>{if(Date.now()-lastActivity>=300000){hide();location.reload()}else lastActivity=Date.now()},{passive:true});
 window.addEventListener('offline',()=>{hide();location.reload()});
 window.addEventListener('pagehide',hide);
 document.addEventListener('visibilitychange',()=>document.hidden?hide():check());
 c.F.onSnapshot(c.ref,()=>{},e=>{if(e.code==='permission-denied')lockGift()});
 setInterval(check,30000)
}
let installEvent;
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvent=e});
async function addHome(){
 if(installEvent){
  const p=installEvent;installEvent=null;
  try{await p.prompt();await p.userChoice;return}catch{}
 }
 alert('Android Chrome → Menu ⋮ → Add to Home screen.\n\niPhone Safari → Share → Add to Home Screen.\n\nChoose a browser shortcut if offered. Use the same browser for your saved access. Install before entering your PIN if opening as a separate app.')
}
