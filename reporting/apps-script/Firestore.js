/**
 * Minimal Firestore REST client for Apps Script.
 * Authenticates with the OAuth token of the account the script runs as (needs IAM role
 * "Cloud Datastore User" or higher in the Firebase project). Security rules do not apply to it.
 * Pure helpers (fsEncode_, fsDecode_) have no Apps Script dependencies, so tests can run them.
 */

/** JS value → Firestore REST Value. Numbers become doubles (integers stay exact up to 2^53). */
function fsEncode_(v) {
  if (v === null || v === undefined) return { nullValue: null }
  if (typeof v === 'boolean') return { booleanValue: v }
  if (typeof v === 'number') {
    if (!isFinite(v)) return { nullValue: null }
    return { doubleValue: v }
  }
  if (typeof v === 'string') return { stringValue: v }
  if (v instanceof Date) return { timestampValue: v.toISOString() }
  if (Array.isArray(v)) return { arrayValue: { values: v.map(fsEncode_) } }
  if (typeof v === 'object') {
    var fields = {}
    Object.keys(v).forEach(function (k) { if (v[k] !== undefined) fields[k] = fsEncode_(v[k]) })
    return { mapValue: { fields: fields } }
  }
  throw new Error('Unsupported value type: ' + typeof v)
}

/** Firestore REST Value → JS value. */
function fsDecode_(val) {
  if (!val || 'nullValue' in val) return null
  if ('booleanValue' in val) return val.booleanValue
  if ('doubleValue' in val) return Number(val.doubleValue)
  if ('integerValue' in val) return Number(val.integerValue)
  if ('stringValue' in val) return val.stringValue
  if ('timestampValue' in val) return val.timestampValue
  if ('arrayValue' in val) return (val.arrayValue.values || []).map(fsDecode_)
  if ('mapValue' in val) {
    var out = {}
    var f = val.mapValue.fields || {}
    Object.keys(f).forEach(function (k) { out[k] = fsDecode_(f[k]) })
    return out
  }
  return null
}

/**
 * Payload documents store their data as one JSON string field ("json") next to a few small
 * metadata fields: thousands of numbers as Firestore arrays would hit the 40k index-entries
 * limit per document and arrays cannot nest. Keep each string under ~900 kB (doc limit 1 MiB).
 */

function fsBase_() {
  var project = PropertiesService.getScriptProperties().getProperty('FIREBASE_PROJECT')
  if (!project) throw new Error('Chybí vlastnost skriptu FIREBASE_PROJECT.')
  return { project: project, url: 'https://firestore.googleapis.com/v1/projects/' + project + '/databases/(default)/documents' }
}

function fsHeaders_(project) {
  return { Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), 'x-goog-user-project': project }
}

/** Reads one document; returns null when it does not exist. */
function fsGet_(path) {
  var b = fsBase_()
  var res = UrlFetchApp.fetch(b.url + '/' + path, { method: 'get', headers: fsHeaders_(b.project), muteHttpExceptions: true })
  if (res.getResponseCode() === 404) return null
  if (res.getResponseCode() !== 200) throw new Error('Firestore čtení ' + path + ' selhalo: HTTP ' + res.getResponseCode())
  var doc = JSON.parse(res.getContentText())
  return fsDecode_({ mapValue: { fields: doc.fields || {} } })
}

/** Lists documents of a collection (ids + data). */
function fsList_(collection) {
  var b = fsBase_()
  var out = []
  var token = ''
  do {
    var res = UrlFetchApp.fetch(b.url + '/' + collection + '?pageSize=300' + (token ? '&pageToken=' + encodeURIComponent(token) : ''), {
      method: 'get', headers: fsHeaders_(b.project), muteHttpExceptions: true,
    })
    if (res.getResponseCode() !== 200) throw new Error('Firestore výpis ' + collection + ' selhal: HTTP ' + res.getResponseCode())
    var body = JSON.parse(res.getContentText())
    ;(body.documents || []).forEach(function (d) {
      out.push({ id: d.name.split('/').pop(), data: fsDecode_({ mapValue: { fields: d.fields || {} } }) })
    })
    token = body.nextPageToken || ''
  } while (token)
  return out
}

/**
 * Writes whole documents atomically in batches of up to 400 writes.
 * docs: [{ path: 'reporting_month/2026-12', data: {...} }]
 */
function fsCommit_(docs) {
  var b = fsBase_()
  var prefix = 'projects/' + b.project + '/databases/(default)/documents/'
  for (var i = 0; i < docs.length; i += 400) {
    var writes = docs.slice(i, i + 400).map(function (d) {
      return { update: { name: prefix + d.path, fields: fsEncode_(d.data).mapValue.fields } }
    })
    var res = UrlFetchApp.fetch(b.url + ':commit', {
      method: 'post', contentType: 'application/json', headers: fsHeaders_(b.project),
      payload: JSON.stringify({ writes: writes }), muteHttpExceptions: true,
    })
    if (res.getResponseCode() !== 200) {
      // The body may echo document content; report only the status and Google's error status text.
      var status = ''
      try { status = JSON.parse(res.getContentText()).error.status } catch (e) { status = '' }
      throw new Error('Firestore zápis selhal: HTTP ' + res.getResponseCode() + ' ' + status)
    }
  }
}
