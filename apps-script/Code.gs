// Pocket sync. Deploy as Web app: Execute as Me, access Anyone. Set TOKEN in Project Settings > Script properties (key TOKEN).
// Never commit the real token. The sheets are created in your own Drive and stay private.
// App data lives in one small spreadsheet (DATA_ID). The page-image library is spread over "shards"
// (LIB_SHARDS = list of spreadsheet ids): when one is full a new one is made. Old SHEET_ID is shard 0, read-only if full.
const CHUNK = 40000;
function props_() { return PropertiesService.getScriptProperties(); }
function dataSheet_() {
  const p = props_(); let id = p.getProperty('DATA_ID');
  if (!id) {
    const ss = SpreadsheetApp.create('Pocket data 2'); id = ss.getId();
    const sh = ss.getSheets()[0]; sh.setName('data');
    const old = p.getProperty('SHEET_ID');
    if (old) {
      const os = SpreadsheetApp.openById(old).getSheetByName('data'); const n = os ? os.getLastRow() : 0;
      if (n) sh.getRange(1, 1, n, 1).setValues(os.getRange(1, 1, n, 1).getValues());
    }
    p.setProperty('DATA_ID', id);
  }
  const ss = SpreadsheetApp.openById(id);
  return ss.getSheetByName('data') || ss.insertSheet('data');
}
function shards_() {
  const p = props_(); const j = p.getProperty('LIB_SHARDS');
  if (j) return JSON.parse(j);
  const old = p.getProperty('SHEET_ID'); const a = old ? [old] : [];
  p.setProperty('LIB_SHARDS', JSON.stringify(a)); return a;
}
function newShard_() {
  const a = shards_(); const ss = SpreadsheetApp.create('Pocket lib ' + (a.length + 1)); a.push(ss.getId());
  props_().setProperty('LIB_SHARDS', JSON.stringify(a)); return a;
}
function shardSheets_(id) {
  const ss = SpreadsheetApp.openById(id);
  return { lib: ss.getSheetByName('lib') || ss.insertSheet('lib'), keys: ss.getSheetByName('libkeys') || ss.insertSheet('libkeys') };
}
function libMap_() {
  const m = {}; const a = shards_();
  a.forEach((id, si) => {
    const k = SpreadsheetApp.openById(id).getSheetByName('libkeys'); if (!k) return;
    const n = k.getLastRow(); if (!n) return;
    k.getRange(1, 1, n, 3).getValues().forEach(r => { m[r[0]] = { shard: si, start: r[1], parts: r[2] }; });
  });
  return m;
}
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function writeShard_(id, items, map) {
  const L = shardSheets_(id); let next = L.lib.getLastRow() + 1; const libRows = [], keyRows = [];
  items.forEach(it => {
    let parts = 0;
    for (let i = 0; i < it.data.length; i += CHUNK) { libRows.push([it.key, parts, it.data.slice(i, i + CHUNK)]); parts++; }
    keyRows.push([it.key, next, parts]); next += parts;
  });
  L.lib.getRange(L.lib.getLastRow() + 1, 1, libRows.length, 3).setValues(libRows);
  L.keys.getRange(L.keys.getLastRow() + 1, 1, keyRows.length, 3).setValues(keyRows);
}
function doPost(e) {
  let req; try { req = JSON.parse(e.postData.contents); } catch (x) { return out_({ ok: false }); }
  const token = props_().getProperty('TOKEN');
  if (!token || req.token !== token) return out_({ ok: false });
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    if (req.action === 'put_all') {
      const sh = dataSheet_(); const s = String(req.data || '');
      const rows = []; for (let i = 0; i < s.length; i += CHUNK) rows.push([s.slice(i, i + CHUNK)]);
      sh.clear();
      if (rows.length) sh.getRange(1, 1, rows.length, 1).setValues(rows);
      return out_({ ok: true });
    }
    if (req.action === 'get_all') {
      const sh = dataSheet_(); const n = sh.getLastRow(); if (!n) return out_({ ok: true, data: '' });
      return out_({ ok: true, data: sh.getRange(1, 1, n, 1).getValues().map(r => r[0]).join('') });
    }
    if (req.action === 'lib_put') {
      const map = libMap_(); const items = (req.items || []).filter(it => !map[it.key]);
      if (!items.length) return out_({ ok: true });
      let a = shards_(); if (!a.length) a = newShard_();
      try { writeShard_(a[a.length - 1], items, map); }
      catch (x) { a = newShard_(); writeShard_(a[a.length - 1], items, map); }
      return out_({ ok: true });
    }
    if (req.action === 'lib_get') {
      const f = libMap_()[req.key]; if (!f) return out_({ ok: true, data: '' });
      const L = shardSheets_(shards_()[f.shard]);
      return out_({ ok: true, data: L.lib.getRange(f.start, 3, f.parts, 1).getValues().map(r => r[0]).join('') });
    }
    return out_({ ok: false });
  } finally { lock.releaseLock(); }
}
