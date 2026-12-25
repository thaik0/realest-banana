const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname,'../public/bootstrap.js'),'utf8').replace(/^import .*\n/, '');
const account = 'owner';
const keyPrefix = 'tracker-v2:owner:';

test('queue survives an offline reload and a lost response, then retries the same operation ID', async () => {
  const model = await import('../lib/tracker-model.mjs');
  const storage = {};
  Object.defineProperties(storage, {
    getItem:{value:key=>storage[key]??null},
    setItem:{value:(key,value)=>{storage[key]=value}},
    removeItem:{value:key=>{delete storage[key]}},
  });
  const data = {
    problems:[{id:'question',url:'https://quantprof.org/problems/example',title:'Example'}],
    attempts:[],zetamac:[],
  };
  storage.setItem(keyPrefix+'cache',JSON.stringify(data));
  const attempt={id:'attempt-1',problemId:'question',date:'2026-01-01',result:'confident'};
  let online=false;
  let loseResponse=true;
  let remote=structuredClone(data);
  const attempts=[];
  const receipts=new Set();
  async function fetch(_, request) {
    if (!online) throw Error('Offline');
    if (!request.body) return {ok:true,json:async()=>({data:remote})};
    const operation=JSON.parse(request.body);
    attempts.push(operation.id);
    if (!receipts.has(operation.id)) {
      remote=model.applyChanges(remote,operation.changes);
      receipts.add(operation.id);
    }
    if (loseResponse) {
      loseResponse=false;
      throw Error('Response lost after commit');
    }
    return {ok:true,json:async()=>({committed:true,data:remote})};
  }
  async function boot() {
    let loaded;
    const ready=new Promise(resolve=>{loaded=resolve});
    const element=()=>({style:{},append(){},setAttribute(){},remove(){}});
    const document={
      querySelector:()=>({content:account}),
      createElement:element,
      body:{appendChild(node){if(node.src==='/app.js')loaded()}},
    };
    const window={addEventListener(){}};
    const context={...model,window,document,fetch,localStorage:storage,crypto,AbortSignal,structuredClone,setInterval(){}};
    vm.runInNewContext(source,context);
    await ready;
    return window;
  }
  const first=await boot();
  assert.equal(await first.syncTracker({...data,attempts:[attempt]}),false);
  const pending=()=>Object.keys(storage).filter(key=>key.startsWith(keyPrefix+'pending:'));
  assert.equal(pending().length,1);
  const offline=await boot();
  assert.deepEqual(JSON.parse(JSON.stringify(offline.trackerInitial.attempts)),[attempt]);
  online=true;
  await boot();
  assert.equal(pending().length,1);
  assert.equal(remote.attempts.length,1);
  const reconnected=await boot();
  assert.equal(pending().length,0);
  assert.equal(reconnected.trackerInitial.attempts.length,1);
  assert.deepEqual(attempts,[attempts[0],attempts[0]]);
});
