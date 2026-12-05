/**
 * Spouštěč úloh publikačního plánu – Google Apps Script.
 *
 * GitHub své plánované běhy zpožďuje o hodiny nebo je úplně vynechá. Tenhle skript proto v pevný čas
 * řekne GitHubu „spusť“ (workflow_dispatch) a export do tabulky i data dashboardu běží včas.
 * Návod na nastavení: publikacni-plan/README.md, oddíl „Spouštění z Google Apps Scriptu“.
 *
 * Token GitHubu patří do Nastavení projektu → Vlastnosti skriptu, pod název GITHUB_TOKEN. Do kódu ho nepište.
 */

const REPO = 'terezakucko-eng/terka'

// The jobs and what to send them. The export marks the run as planned, so the app and the sheet show it as automatic.
const JOBS = {
  export: { file: 'export-publikacni-plan.yml', inputs: { planovane: 'true' } },
  dashboard: { file: 'dashboard-publikacni-plan.yml', inputs: null },
}

// Prague time. Google runs a daily trigger within about 15 minutes either side of the given time,
// and nearMinute takes only 0, 15, 30 or 45.
const TIMES = [
  { fn: 'spustitExport', hour: 5, minute: 45 },
  { fn: 'spustitExport', hour: 12, minute: 45 },
  { fn: 'spustitDashboard', hour: 7, minute: 30 },
  { fn: 'spustitDashboard', hour: 10, minute: 30 },
  { fn: 'spustitDashboard', hour: 14, minute: 30 },
]

function spustitExport() { start_('export') }
function spustitDashboard() { start_('dashboard') }

/** Spustí obě úlohy hned teď, na vyzkoušení. */
function vyzkouset() {
  start_('export')
  start_('dashboard')
}

/** Nastaví časovače (spustit jednou; smaže staré časovače tohoto projektu a založí je znovu). */
function nastavitCasovace() {
  ScriptApp.getProjectTriggers().forEach((t) => ScriptApp.deleteTrigger(t))
  TIMES.forEach((t) => {
    ScriptApp.newTrigger(t.fn).timeBased().atHour(t.hour).nearMinute(t.minute).everyDays(1).inTimezone('Europe/Prague').create()
  })
  console.log('Časovače nastavené: ' + TIMES.map((t) => `${t.fn} ${t.hour}:${String(t.minute).padStart(2, '0')}`).join(', '))
}

/** Zruší všechny časovače tohoto projektu. */
function zrusitCasovace() {
  ScriptApp.getProjectTriggers().forEach((t) => ScriptApp.deleteTrigger(t))
  console.log('Časovače zrušené.')
}

function start_(key) {
  const job = JOBS[key]
  const token = (PropertiesService.getScriptProperties().getProperty('GITHUB_TOKEN') || '').trim()
  if (!token) throw new Error('Chybí token. Nastavení projektu → Vlastnosti skriptu → přidat GITHUB_TOKEN.')
  const body = { ref: 'main' }
  if (job.inputs) body.inputs = job.inputs
  const res = UrlFetchApp.fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${job.file}/dispatches`, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(body),
    headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
    muteHttpExceptions: true,
  })
  const code = res.getResponseCode()
  if (code === 204 || code === 200) {
    console.log(`Spuštěno: ${job.file}`)
    return
  }
  const hint = {
    401: 'Token neplatí: je špatně zkopírovaný nebo vypršel. Vytvořte nový a vložte ho do GITHUB_TOKEN.',
    403: 'Token nemá právo spouštět úlohy: u tokenu musí být Actions „Read and write“.',
    404: 'Token nevidí repozitář nebo úlohu: u tokenu musí být vybraný repozitář terka.',
    422: 'GitHub nezná vstup úlohy: je sloučená změna, která do exportu přidala vstup „planovane“?',
  }[code] || 'Neznámá chyba GitHubu, zkuste to za chvíli znovu.'
  throw new Error(`${job.file} se nespustil (HTTP ${code}). ${hint}`)
}
