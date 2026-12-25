function accountContainsPendingData(local, account) {
  if (!local || !account) return false;
  const correctedTitles = new Map([
    ['https://www.quantguide.io/questions/up-or-down', ['Animal Farm', 'Up or Down']],
    ['https://www.quantguide.io/questions/three-repeat', ['Option Dice II', 'Three Repeat I']],
  ]);
  const serialized = value => JSON.stringify(value, (_, item) =>
    item && typeof item === 'object' && !Array.isArray(item)
      ? Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]]))
      : item
  );
  const recordLists = ['problems', 'attempts', 'zetamac'];
  return Object.entries(local).every(([key, value]) => {
    if (!recordLists.includes(key)) return serialized(value) === serialized(account[key]);
    if (!Array.isArray(value)) return false;
    const accountRecords = new Map((account[key] || []).map(record => [record.id, record]));
    return value.every(record => {
      const saved = accountRecords.get(record.id);
      if (!saved) return false;
      const titles = key === 'problems' && correctedTitles.get(record.url);
      const comparable = titles && record.title === titles[0] && saved.title === titles[1]
        ? {...record, title: saved.title}
        : record;
      return serialized(comparable) === serialized(saved);
    });
  });
}

(async()=>{
 const key='quant-tracker-v1';
 const banner=(message)=>{let n=document.createElement('div');n.style.cssText='position:fixed;z-index:9999;top:0;left:0;right:0;background:#832d31;color:white;padding:14px;text-align:center';n.textContent=message;document.body.appendChild(n);return n};

 const pendingKey='quant-tracker-unsynced';
 const localSnapshot=localStorage.getItem(key);
 let local;try{local=JSON.parse(localSnapshot)}catch{};
 const showPending=(message)=>{
  const notice=banner(message+' ');
  const button=document.createElement('button');
  button.textContent='Download browser backup';
  button.onclick=()=>{
   const snapshot=localStorage.getItem(key);
   if(!snapshot)return;
   const href=URL.createObjectURL(new Blob([snapshot],{type:'application/json'}));
   const link=document.createElement('a');
   link.href=href;
   link.download='quantguide-browser-backup.json';
   link.click();
   setTimeout(()=>URL.revokeObjectURL(href),1000);
  };
  notice.appendChild(button);
 };
 try {
  const response=await fetch('/api/tracker',{cache:'no-store'});if(!response.ok)throw Error('Account storage unavailable');
  let remote=await response.json(), revision=remote.revision;
  let pending=localStorage.getItem(pendingKey)==='1';
  if(pending && localStorage.getItem(key)===localSnapshot && accountContainsPendingData(local,remote.data)){
   try{
    localStorage.setItem('quant-tracker-recovery-'+crypto.randomUUID(),localSnapshot);
    localStorage.setItem(key,JSON.stringify(remote.data));
    localStorage.removeItem(pendingKey);
    pending=false;
   }catch{}
  }
  const initial=(pending&&local)||remote.data||local||{problems:[],attempts:[]};
  if(pending)showPending('This browser has pending changes. Download a backup before clearing any site data.');

  if(!remote.data){try{initial.zetamac=JSON.parse(localStorage.getItem('quant-tracker-zetamac-v1'))||[]}catch{initial.zetamac=[]}}window.trackerInitial=initial;let queue=Promise.resolve(),blocked=pending;
  window.syncTracker=(value)=>{let snapshot=JSON.stringify(value);queue=queue.then(async()=>{if(blocked)return false;try{let res=await fetch('/api/tracker',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({data:JSON.parse(snapshot),revision})});if(!res.ok){blocked=true;showPending('Account sync failed. Your changes are saved in this browser.');return false}revision=(await res.json()).revision;if(localStorage.getItem(key)===snapshot)localStorage.removeItem('quant-tracker-unsynced');return true}catch{blocked=true;showPending('Account sync failed. Your changes are saved in this browser.');return false}});return queue};
  if(!remote.data && ((local && ((local.problems||[]).length || (local.attempts||[]).length)) || (initial.zetamac||[]).length)) await window.syncTracker(initial);
  let script=document.createElement('script');script.src='/app.js';document.body.appendChild(script);
 }catch(e){banner('Could not connect to account storage. Your saved browser data was not changed.');}
})();
