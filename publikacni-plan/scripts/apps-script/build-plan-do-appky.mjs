/**
 * Builds the Apps Script "Plán do appky" into one file to paste into Apps Script: plan-do-appky.gs.
 * The parsing of the sheet comes from the app's own code (src/lib), so the script fills IDs and shortens links
 * exactly like the app. `node scripts/apps-script/build-plan-do-appky.mjs` writes the file; with `--check` it
 * only fails if the file in the repository is not what the code builds (tests/planDoAppky.test.ts does the same).
 */
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { rolldown } from 'rolldown'

const here = dirname(fileURLToPath(import.meta.url))
export const OUT = join(here, 'plan-do-appky.gs')
const ENTRY = join(here, 'plan-do-appky', 'main.ts')
const FUNCTIONS = ['odeslat', 'nastavit', 'zastavit', 'poZmene', 'kontrola']

const HEADER = `/**
 * Plán do appky – Google Apps Script.
 *
 * Po každé změně v Google Tabulce „Publikační plán“ (a nejpozději každých 5 minut) pošle plán do appky
 * publikacni-plan.web.app. Appka ho pak ukáže bez „Připojit Google Tabulky“. Skript taky doplní ID řádkům,
 * které ho nemají, a zkrátí dlouhé odkazy, stejně jako to dělala appka.
 *
 * Návod na nastavení: publikacni-plan/README.md, oddíl „Plán do appky bez připojování“.
 * Tenhle soubor se vyrábí ze zdrojů v scripts/apps-script/plan-do-appky/ (npm run build:apps-script),
 * ručně ho neupravujte. Funkce ke spuštění: odeslat, nastavit, zastavit.
 */
`

/** The whole .gs file as the current code builds it. */
export async function buildPlanDoAppky() {
  const bundle = await rolldown({ input: ENTRY, platform: 'neutral', logLevel: 'silent', transform: { target: 'es2019' } })
  const { output } = await bundle.generate({ format: 'iife', name: 'PlanDoAppky', minify: false })
  await bundle.close()
  const code = output[0].code.trim()
  const version = createHash('sha256').update(code).digest('hex').slice(0, 8)
  // Apps Script runs functions that are declared at the top of a file, so each one is passed on from the bundle.
  const globals = FUNCTIONS.map((f) => `function ${f}(e) { return PlanDoAppky.${f}(e) }`).join('\n')
  return `${HEADER}\nvar VERZE_SKRIPTU = '${version}'\n\n${globals}\n\n${code}\n`
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const built = await buildPlanDoAppky()
  if (process.argv.includes('--check')) {
    let current = ''
    try { current = readFileSync(OUT, 'utf8') } catch { /* missing counts as different */ }
    if (current !== built) {
      console.error('plan-do-appky.gs neodpovídá kódu. Spusťte npm run build:apps-script.')
      process.exit(1)
    }
  } else {
    writeFileSync(OUT, built)
    console.log(`Hotovo: ${OUT}`)
  }
}
