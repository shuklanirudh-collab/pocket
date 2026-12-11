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
    return out_({ ok: false });
  } finally { lock.releaseLock(); }
}
