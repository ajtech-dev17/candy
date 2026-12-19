async function setupVault(F,db){
 const by=id=>document.getElementById(id),msg=by('seedMsg'),btn=by('seedBtn');
 const doc=id=>F.doc(db,'sixVault',id);
 try{if((await F.getDocFromServer(doc('keys'))).exists())return}
 catch{by('live').textContent='Check Spark Firestore rules before setup.';return}
 by('seed').hidden=false;
 btn.onclick=async()=>{
  btn.disabled=true;msg.textContent='Checking…';
  try{
   const file=by('seedFile').files[0],pin=by('seedPin').value;
   if(!file||!/^\d{4}$/.test(pin))throw Error('Choose Private-Import.json and enter your original PIN.');
   const {html}=JSON.parse(await file.text());
   const enc=new TextEncoder(),cryptoApi=crypto.subtle;
   const sha=async text=>Array.from(new Uint8Array(await cryptoApi.digest('SHA-256',enc.encode(text))),x=>x.toString(16).padStart(2,'0')).join('');
   if(await sha(html)!=='8ed90576e32703487b730f445578adfa87ea7976e16106b7d6eef968a5fd640a')throw Error('Choose the original import file from this ZIP.');
   const raw=Uint8Array.from(atob(html.match(/atob\('([^']+)'/)[1]),c=>c.charCodeAt(0));
   const k=await cryptoApi.importKey('raw',enc.encode(pin),'PBKDF2',false,['deriveKey']);
   const key=await cryptoApi.deriveKey({name:'PBKDF2',salt:raw.slice(0,16),iterations:450000,hash:'SHA-256'},k,{name:'AES-GCM',length:256},false,['decrypt']);
   let data;
   try{data=JSON.parse(new TextDecoder().decode(await cryptoApi.decrypt({name:'AES-GCM',iv:raw.slice(16,28)},key,raw.slice(28))))}catch{throw Error('Check the original main PIN.')}
   const old=JSON.parse(html.match(/const chapterKeys=(.*?);/)[1]);
   const codes=[await derive(pin,'six-spark-main-v1',450000)];
   const list=by('seedCodes').value.trim().toUpperCase().split(/[\s,]+/);
   if(list.length!==6)throw Error('Enter all 6 original level codes, separated by spaces.');
   const batch=F.writeBatch(db);
   for(let i=0;i<6;i++){
    msg.textContent='Checking level '+(i+1);
    if(await derive(list[i],old[i][0],200000)!==old[i][1])throw Error('Check level '+(i+1)+' code.');
    codes.push(await derive(list[i],'spark5-'+old[i][0],200000));
    batch.set(F.doc(db,'sixLetters',String(i)),{name:data.name[i],art:data.art[i],notes:data.notes[i]})
   }
   batch.set(F.doc(db,'sixLetters','6'),{letter:data.letter,end:data.end});
   batch.set(doc('preview'),{html});batch.set(doc('keys'),{codes});
   await batch.commit();
   by('seed').hidden=true;by('live').textContent='Private import complete ♥'
  }catch(e){msg.textContent=e.message}
  finally{btn.disabled=false;by('seedPin').value='';by('seedCodes').value=''}
 }
}
