// Pocket sync. Deploy as Web app: Execute as Me, access Anyone. Set TOKEN in Project Settings > Script properties (key TOKEN).
// Never commit the real token. The sheet is created in your own Drive and stays private.
const CHUNK = 40000;
function sheet_() {
  const p = PropertiesService.getScriptProperties();
  let id = p.getProperty('SHEET_ID');
  if (!id) { id = SpreadsheetApp.create('Pocket data').getId(); p.setProperty('SHEET_ID', id); }
  const ss = SpreadsheetApp.openById(id);
  return ss.getSheetByName('data') || ss.insertSheet('data');
}
function libSheets_() {
  const p = PropertiesService.getScriptProperties();
  const ss = SpreadsheetApp.openById(p.getProperty('SHEET_ID'));
  return { lib: ss.getSheetByName('lib') || ss.insertSheet('lib'), keys: ss.getSheetByName('libkeys') || ss.insertSheet('libkeys') };
}
function libFind_(keys, key) {
  const f = keys.createTextFinder(key).matchEntireCell(true).findNext();
  if (!f || f.getColumn() !== 1) return null;
  const r = keys.getRange(f.getRow(), 1, 1, 3).getValues()[0]; return { start: r[1], parts: r[2] };
}
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function doPost(e) {
  let req; try { req = JSON.parse(e.postData.contents); } catch (x) { return out_({ ok: false }); }
  const token = PropertiesService.getScriptProperties().getProperty('TOKEN');
  if (!token || req.token !== token) return out_({ ok: false });
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const sh = sheet_();
    if (req.action === 'put_all') {
      const s = String(req.data || ''); sh.clear();
      const rows = []; for (let i = 0; i < s.length; i += CHUNK) rows.push([s.slice(i, i + CHUNK)]);
      if (rows.length) sh.getRange(1, 1, rows.length, 1).setValues(rows);
      return out_({ ok: true });
    }
    if (req.action === 'get_all') {
      const n = sh.getLastRow(); if (!n) return out_({ ok: true, data: '' });
      return out_({ ok: true, data: sh.getRange(1, 1, n, 1).getValues().map(r => r[0]).join('') });
    }
    if (req.action === 'lib_put') {
      sheet_(); const L = libSheets_();
      (req.items || []).forEach(it => {
        if (libFind_(L.keys, it.key)) return;
        const rows = []; for (let i = 0; i < it.data.length; i += CHUNK) rows.push([it.key, rows.length, it.data.slice(i, i + CHUNK)]);
        const start = L.lib.getLastRow() + 1;
        L.lib.getRange(start, 1, rows.length, 3).setValues(rows);
        L.keys.appendRow([it.key, start, rows.length]);
      });
      return out_({ ok: true });
    }
    if (req.action === 'lib_get') {
      sheet_(); const L = libSheets_(); const f = libFind_(L.keys, req.key);
      if (!f) return out_({ ok: true, data: '' });
      return out_({ ok: true, data: L.lib.getRange(f.start, 3, f.parts, 1).getValues().map(r => r[0]).join('') });
    }
    return out_({ ok: false });
  } finally { lock.releaseLock(); }
}
