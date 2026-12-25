import {applyChanges, changesBetween, mergeImport, validateTracker} from '/tracker-model.js';

const account = document.querySelector('meta[name=tracker-account]').content;
const prefix = 'tracker-v2:' + account + ':';
const cacheKey = prefix + 'cache';
const pendingPrefix = prefix + 'pending:';
const endpoint = '/api/tracker/operations';
const legacyKey = 'quant-tracker-v1';
let baseline;
let activeFlush;
let notice;
let lastTime = 0;

function pending() {
  return Object.keys(localStorage).filter(key => key.startsWith(pendingPrefix)).sort()
    .map(key => ({key, operation: JSON.parse(localStorage.getItem(key))}))
    .filter(entry => entry.operation);
}

function download(data, name) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], {type: 'application/json'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function show(message, {retry = false, discard = false, recovery = true} = {}) {
  notice?.remove();
  notice = document.createElement('div');
  notice.style.cssText = 'position:fixed;z-index:9999;bottom:0;left:0;right:0;background:#832d31;color:white;padding:12px;text-align:center';
  notice.setAttribute('role', 'status');
  notice.textContent = message + ' ';
  const add = (label, action) => {
    const button = document.createElement('button');
    button.textContent = label;
    button.onclick = action;
    notice.append(button, ' ');
  };
  if (retry) add('Retry sync', flush);
  if (recovery && account) add('Download recovery backup', () => download({
    data: window.trackerSnapshot?.() ?? baseline,
    pending: account ? pending().map(entry => entry.operation) : [],
    legacy: localStorage.getItem(legacyKey),
  }, 'tracker-recovery.json'));
  if (discard) add('Discard conflicting operation', () => {
    const key = discard;
    if (!confirm('Discard this operation from the sync queue? Download a recovery backup first if you want to keep its changes.')) return;
    localStorage.removeItem(key);
    location.reload();
  });
  document.body.appendChild(notice);
}

async function request(body) {
  const response = await fetch(endpoint, {
    cache: 'no-store',
    signal: AbortSignal.timeout(12000),
    headers: {'Content-Type': 'application/json', 'X-Tracker-Account': account},
    ...(body ? {method: 'POST', body: JSON.stringify(body)} : {}),
  });
  const result = await response.json();
  if (!response.ok) throw Object.assign(Error(result.error || 'Sync failed'), {status: response.status});
  return result;
}

async function sendPending() {
  for (const {key, operation} of pending()) {
    try {
      const {data, committed} = await request(operation);
      if (!committed) throw Error('Missing save receipt');
      localStorage.setItem(cacheKey, JSON.stringify(validateTracker(data)));
      localStorage.removeItem(key);
    } catch (error) {
      const review = [400, 409, 413].includes(error.status);
      show(review ? error.message + ' Review the recovery backup before discarding this change.'
        : 'Sync interrupted. Pending changes are stored in this browser.',
      {retry: true, discard: review ? key : false});
      return false;
    }
  }
  if (pending().length) return sendPending();
  notice?.remove();
  return true;
}

function flush() {
  if (!activeFlush) activeFlush = sendPending().finally(() => { activeFlush = null; });
  return activeFlush;
}

window.trackerModel = {mergeImport, validateTracker};
window.syncTracker = async (value, kind = 'save') => {
  validateTracker(value);
  const changes = changesBetween(baseline, value);
  if (!changes.length) return true;
  const operation = {id: crypto.randomUUID(), account, kind, changes};
  const serialized = JSON.stringify(operation);
  if (serialized.length > 2000000 || changes.length > 5000) throw Error('This change exceeds the sync limit.');
  lastTime = Math.max(Date.now(), lastTime + 1);
  localStorage.setItem(pendingPrefix + lastTime + ':' + operation.id, serialized);
  baseline = structuredClone(value);
  const synced = await flush();
  return synced && !pending().some(entry => entry.operation.id === operation.id);
};

async function start() {
  if (!account) {
    show('Sign in to open your tracker.');
    return;
  }
  let data;
  try {
    await flush();
    data = (await request()).data;
    if (!data) data = (await request({initialize: true, account})).data;
    localStorage.setItem(cacheKey, JSON.stringify(validateTracker(data)));
  } catch (error) {
    if ([401, 403].includes(error.status)) {
      show('Account changed. Reopen the tracker after signing in.', {recovery: false});
      return;
    }
    data = JSON.parse(localStorage.getItem(cacheKey));
    if (!data) {
      show('Account storage is unavailable. Reopen the tracker when you are connected.');
      return;
    }
    show('Working from the saved account copy. New changes will sync when connected.', {retry: true});
  }
  for (const {operation} of pending()) {
    try {
      data = applyChanges(data, operation.changes, {mergeNewQuestions: operation.kind !== 'import'});
    } catch {
      break; // Conflicting and dependent changes remain in the recovery queue.
    }
  }
  baseline = structuredClone(data);
  window.trackerInitial = data;
  window.exportTracker = async () => {
    const state = await request();
    download(validateTracker(state.data), 'tracker-account-backup.json');
  };
  const script = document.createElement('script');
  script.src = '/app.js';
  document.body.appendChild(script);
  if (!pending().length && localStorage.getItem('quant-tracker-unsynced') === '1') {
    show('An older browser copy has unsynced changes. Download it before clearing browser storage.');
  }
  window.addEventListener('online', flush);
  window.addEventListener('focus', () => { if (pending().length) flush(); });
  setInterval(() => { if (pending().length && navigator.onLine) flush(); }, 30000);
}
start().catch(() => show('Browser storage could not be opened. Check your browser settings before saving.'));
