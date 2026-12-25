const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const {Miniflare} = require('miniflare');

const fixture = {
  problems: [{id:'question-1', url:'https://www.quantguide.io/questions/example', title:'Example', tags:['Stopping Times'], extra:{fixture:true}}],
  attempts: [{id:'attempt-1', problemId:'question-1', date:'2026-01-01', result:'hint', recognition:'Hint Needed'}],
  zetamac: [{id:'game-1', timestamp:'2026-01-01', duration:120, score:24, source:'zetamac'}],
};
const appendAttempt = (changeId, problemId = 'question-1') => ({
  collection:'attempts', id:changeId, before:null,
  after:{id:changeId, problemId, result:'confident', date:'2026-02-01'},
});
const op = (id, ...changes) => ({id, kind:'save', changes});

async function database(t) {
  const runtime = new Miniflare({
    modules:true, script:'export default {fetch() {return new Response("test")}}',
    d1Databases:['DB'],
  });
  t.after(() => runtime.dispose());
  const db = await runtime.getD1Database('DB');
  for (const name of ['0000_premium_butterfly.sql', '0001_tracker_records.sql']) {
    const source = fs.readFileSync(path.join(__dirname, '../drizzle', name), 'utf8');
    await db.batch(source.split('--> statement-breakpoint').map(sql => db.prepare(sql.trim())));
  }
  return db;
}
async function seed(db, payload, user='owner') {
  await db.prepare('INSERT INTO tracker_data (user_id,payload,revision) VALUES (?,?,154)')
    .bind(user, JSON.stringify(payload)).run();
}

test('backfill preserves IDs, metadata, attempts, sessions and frozen recovery row', async t => {
  const {initializeTracker, readTracker} = await import('../lib/tracker-store.mjs');
  const db = await database(t);
  const backup = process.env.TRACKER_REHEARSAL_BACKUP;
  const data = backup ? JSON.parse(fs.readFileSync(backup, 'utf8')).data : fixture;
  await seed(db, data);
  const [first, retried] = await Promise.all([initializeTracker(db,'owner'),initializeTracker(db,'owner')]);
  assert.deepEqual(first.data, data);
  assert.deepEqual(retried, first);
  assert.equal(await readTracker(db, 'another-user'), null);
  assert.deepEqual(await db.prepare('SELECT payload,revision FROM tracker_data WHERE user_id=?').bind('owner').first(),
    {payload:JSON.stringify(data),revision:154});
  await assert.rejects(db.prepare('UPDATE tracker_data SET revision=155 WHERE user_id=?').bind('owner').run(), /Tracker has migrated/);
  assert.equal((await db.prepare('SELECT count(*) AS total FROM tracker_attempts WHERE user_id=?').bind('owner').first()).total,
    data.attempts.length);
});

test('invalid migration leaves the legacy row available and no normalized account', async t => {
  const {initializeTracker, readTracker} = await import('../lib/tracker-store.mjs');
  const db = await database(t);
  const broken = {...fixture, attempts:[{...fixture.attempts[0],problemId:'missing'}]};
  await seed(db, broken);
  await assert.rejects(initializeTracker(db,'owner'), /missing question/);
  assert.equal(await readTracker(db,'owner'), null);
  await db.prepare('UPDATE tracker_data SET revision=155 WHERE user_id=?').bind('owner').run();
});

test('concurrent attempts persist and lost acknowledgements are safe to replay', async t => {
  const {initializeTracker, readTracker, commitOperation} = await import('../lib/tracker-store.mjs');
  const db = await database(t);
  await seed(db, fixture);
  await initializeTracker(db,'owner');
  const first = op('operation-1', appendAttempt('attempt-2'));
  const second = op('operation-2', appendAttempt('attempt-3'));
  await Promise.all([commitOperation(db,'owner',first),commitOperation(db,'owner',second)]);
  await commitOperation(db,'owner',first);
  await assert.rejects(commitOperation(db,'owner',op('operation-1', appendAttempt('different'))), /already been used/);
  const state = await readTracker(db,'owner');
  assert.deepEqual(new Set(state.data.attempts.map(row=>row.id)),new Set(['attempt-1','attempt-2','attempt-3']));
  assert.equal(state.generation,2);
});

test('simultaneous first saves share one question and keep both attempt IDs', async t => {
  const {initializeTracker, readTracker, commitOperation} = await import('../lib/tracker-store.mjs');
  const db = await database(t);
  await initializeTracker(db,'owner');
  const first = op('op-1', {collection:'problems',id:'p1',before:null,after:{...fixture.problems[0],id:'p1'}}, appendAttempt('a1','p1'));
  const second = op('op-2', {collection:'problems',id:'p2',before:null,after:{...fixture.problems[0],id:'p2'}}, appendAttempt('a2','p2'));
  await Promise.all([commitOperation(db,'owner',first),commitOperation(db,'owner',second)]);
  const {data} = await readTracker(db,'owner');
  assert.equal(data.problems.length,1);
  assert.equal(data.attempts.length,2);
  assert.ok(data.attempts.every(row=>row.problemId===data.problems[0].id));
});

test('conflicting edit and delete are atomic, including an unexpected new child attempt', async t => {
  const {initializeTracker, readTracker, commitOperation} = await import('../lib/tracker-store.mjs');
  const db = await database(t);
  await seed(db, fixture);
  await initializeTracker(db,'owner');
  const attempt = fixture.attempts[0];
  const update = note => ({collection:'attempts',id:attempt.id,before:attempt,after:{...attempt,note}});
  await commitOperation(db,'owner',op('edit-a',update('first')));
  await assert.rejects(commitOperation(db,'owner',op('edit-b',update('stale'),appendAttempt('unexpected'))),/changed on another device/);
  await assert.rejects(commitOperation(db,'owner',op('delete',
    {collection:'problems',id:'question-1',before:fixture.problems[0],after:null})),/missing question/);
  const {data} = await readTracker(db,'owner');
  assert.equal(data.attempts.length,1);
  assert.equal(data.attempts[0].note,'first');
  assert.equal(data.problems.length,1);
});

test('failed imports never mutate the input or partially write operations; Zetamac imports survive', async t => {
  const {mergeImport, changesBetween} = await import('../lib/tracker-model.mjs');
  const {initializeTracker, readTracker, commitOperation} = await import('../lib/tracker-store.mjs');
  const db = await database(t);
  const previous = structuredClone(fixture);
  const incoming = {...fixture, problems:[...fixture.problems,{id:'question-2',url:'https://quantprof.org/problems/other',title:'Other'}]};
  assert.throws(()=>mergeImport(previous,{...incoming,attempts:[{...incoming.attempts[0],problemId:'missing'}]}),/missing question/);
  assert.deepEqual(previous,fixture);
  await seed(db, fixture);
  await initializeTracker(db,'owner');
  const next = mergeImport(previous,{...incoming,zetamac:[...incoming.zetamac,{...fixture.zetamac[0],id:'game-2'}]});
  const operation = {id:'import-1',kind:'import',changes:changesBetween(previous,next)};
  await assert.rejects(commitOperation(db,'owner',{...operation,changes:[...operation.changes,appendAttempt('orphan','missing')]}),/missing question/);
  assert.deepEqual((await readTracker(db,'owner')).data,fixture);
  await commitOperation(db,'owner',operation);
  assert.deepEqual((await readTracker(db,'owner')).data,next);
});

test('built Worker serves the tracker and enforces account boundaries over HTTP', {
  skip:!fs.existsSync(path.join(__dirname,'../dist/server/index.js')),
}, async t => {
  const root=path.join(__dirname,'../dist/server');
  const scripts=fs.globSync('**/*.js',{cwd:root}).filter(name=>name!=='index.js');
  const runtime=new Miniflare({
    modulesRoot:root,
    modules:['index.js',...scripts].map(name=>({type:'ESModule',path:path.join(root,name)})),
    compatibilityDate:'2026-05-15',compatibilityFlags:['nodejs_compat'],
    d1Databases:['DB'],
  });
  t.after(()=>runtime.dispose());
  const db=await runtime.getD1Database('DB');
  for(const name of ['0000_premium_butterfly.sql','0001_tracker_records.sql']){
    const ddl=fs.readFileSync(path.join(__dirname,'../drizzle',name),'utf8');
    await db.batch(ddl.split('--> statement-breakpoint').map(sql=>db.prepare(sql.trim())));
  }
  const origin='http://localhost';
  const endpoint=origin+'/api/tracker/operations';
  const headers={'oai-authenticated-user-id':'local-owner','oai-authenticated-user-email':'owner@example.test',
    'x-tracker-account':'local-owner',origin,'content-type':'application/json'};
  assert.equal((await runtime.dispatchFetch(endpoint)).status,401);
  assert.equal((await runtime.dispatchFetch(endpoint,{headers:{...headers,'x-tracker-account':'other'}})).status,403);
  const page=await runtime.dispatchFetch(origin+'/',{headers});
  assert.match(await page.text(),/name="tracker-account" content="local-owner"/);
  const model=await runtime.dispatchFetch(origin+'/tracker-model.js',{headers});
  assert.match(await model.text(),/export function validateTracker/);
  const post=(body,overrides={})=>runtime.dispatchFetch(endpoint,{
    method:'POST',headers:{...headers,...overrides},body:JSON.stringify({account:'local-owner',...body}),
  });
  assert.equal((await post({initialize:true},{origin:'http://elsewhere'})).status,403);
  assert.deepEqual((await (await post({initialize:true})).json()).data,{problems:[],attempts:[],zetamac:[]});
  const operation=op('save-1',{collection:'problems',id:'question-1',before:null,after:fixture.problems[0]},appendAttempt('a'));
  assert.equal((await post(operation)).status,200);
  assert.equal((await post(operation)).status,200);
  const result=await runtime.dispatchFetch(endpoint,{headers});
  assert.deepEqual((await result.json()).data,{problems:fixture.problems,attempts:[operation.changes[1].after],zetamac:[]});
  assert.equal((await runtime.dispatchFetch(origin+'/api/tracker',{method:'PUT',headers,body:'{}'})).status,409);
});

test('post-cutover export can be restored as legacy data in a separate account', async t => {
  const {initializeTracker, readTracker, commitOperation} = await import('../lib/tracker-store.mjs');
  const db=await database(t);
  await seed(db,fixture);
  await initializeTracker(db,'owner');
  await commitOperation(db,'owner',op('new-save',appendAttempt('post-cutover')));
  const current=(await readTracker(db,'owner')).data;
  await seed(db,current,'restore-rehearsal');
  const restored=await initializeTracker(db,'restore-rehearsal');
  assert.deepEqual(restored.data,current);
  await commitOperation(db,'restore-rehearsal',op('new-save',appendAttempt('isolated')));
  assert.deepEqual((await readTracker(db,'owner')).data,current);
});
