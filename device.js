const demoVisit=new URLSearchParams(location.search).get('test')==='1';
const trustMarker='six.trust.v1',lockEvent='six.lock.v1';
function deviceKey(op,key){
 return new Promise((resolve,reject)=>{
  const open=indexedDB.open('six-private',1);
  open.onupgradeneeded=()=>open.result.createObjectStore('keys');
  open.onerror=open.onblocked=()=>reject(Error('Storage unavailable'));
  open.onsuccess=()=>{
   const db=open.result;
   try{
    const tx=db.transaction('keys',op==='get'?'readonly':'readwrite'),store=tx.objectStore('keys');
    const req=op==='put'?store.put(key,'gift'):store[op]('gift');
    tx.oncomplete=()=>resolve(req.result);
    tx.onabort=()=>reject(tx.error);
   }catch(e){reject(e)}finally{db.close()}
  }
 })
}
let leaving=false,watching=false;
async function lockGift(){
 if(leaving)return;
 leaving=true;document.body.hidden=true;
 try{localStorage.removeItem(trustMarker);localStorage.setItem(lockEvent,String(Date.now()))}catch{}
 try{await deviceKey('delete')}catch{}
 location.reload()
}
window.addEventListener('storage',e=>{
 if(!leaving&&e.key===lockEvent){document.body.hidden=true;location.reload()}
});
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
async function remember(key){
 try{
  await deviceKey('put',key);
  localStorage.setItem(trustMarker,cloud.uid());
 }catch{alert('This browser could not remember your device. Use your PIN next time.')}
}
async function restoreDevice(c){
 if(demoVisit||!c||!c.uid())return false;
 try{
  if(localStorage.getItem(trustMarker)!==c.uid())return false;
  const key=await deviceKey('get');
  if(!key)return false;
  await c.F.getDocFromServer(c.ref);
  if(leaving||localStorage.getItem(trustMarker)!==c.uid())return false;
  data=await readLetter(key);
  return true
 }catch(e){
  if(e.code==='permission-denied'){try{localStorage.removeItem(trustMarker);await deviceKey('delete')}catch{}}
  return false
 }
}
function watchAccess(c){
 if(!c||watching)return;
 watching=true;
 const check=()=>{if(!document.hidden&&!leaving)c.F.getDocFromServer(c.ref).catch(e=>{if(e.code==='permission-denied')lockGift()})};
 c.F.onSnapshot(c.ref,()=>{},e=>{if(e.code==='permission-denied')lockGift()});
 window.addEventListener('online',check);
 document.addEventListener('visibilitychange',check);
 setInterval(check,60000)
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
