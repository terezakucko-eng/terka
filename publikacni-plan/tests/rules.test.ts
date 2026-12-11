/**
 * Security rules against the Firestore emulator. Runs via `npm run test:rules`
 * (firebase emulators:exec); without the emulator the suite is skipped.
 */
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc } from 'firebase/firestore'
import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'

const host = process.env.FIRESTORE_EMULATOR_HOST
const pub = { name: 'Newsletter', dateFrom: '2027-02-01', dateTo: '2027-02-01', domains: [], channels: ['Newsletter'] }
const akce = { name: 'Valentýn', type: 'Hlavní kampaň', dateFrom: '2027-02-01', dateTo: '2027-02-14', domains: [] }
const impact = { akceId: 'a1', name: 'Valentýn', dateFrom: '2027-02-01', dateTo: '2027-02-14', markets: ['RS CZ'], upliftCzk: 100000, confidence: 'stredni', inModel: false, note: '' }

describe.skipIf(!host)('firestore.rules', () => {
  let env: RulesTestEnvironment
  const TEAM_EMAIL = 'tereza@ruzovyslon.cz'
  const team = () => env.authenticatedContext('tereza', { email: TEAM_EMAIL, email_verified: true }).firestore()

  beforeAll(async () => {
    const [h, port] = host!.split(':')
    env = await initializeTestEnvironment({ projectId: 'demo-rules', firestore: { host: h, port: Number(port), rules: readFileSync('firestore.rules', 'utf8') } })
  })
  afterAll(() => env?.cleanup())
  beforeEach(() => env.clearFirestore())

  it('lets the team read and write the plan', async () => {
    const db = team()
    await assertSucceeds(setDoc(doc(db, 'plan_publikace/p1'), pub))
    await assertSucceeds(getDoc(doc(db, 'plan_publikace/p1')))
    await assertSucceeds(setDoc(doc(db, 'plan_akce/a1'), akce))
    await assertSucceeds(setDoc(doc(db, 'plan_settings/lists'), { domains: [], channels: [], akceTypes: [] }))
    await assertSucceeds(setDoc(doc(db, 'plan_settings/templates'), { items: [{ id: 't1', name: 'Newsletter CZ', team: 'CRM', channels: ['Newsletter'], domains: [], stores: [], days: 1, description: '' }] }))
    await assertSucceeds(setDoc(doc(db, 'plan_publikace/p2'), { ...pub, channels: ['TV'], tracking: { supplier: 'TV', documentsIn: false, metrics: [{ name: 'TRP', plan: '320', actual: '' }] } }))
    await assertSucceeds(setDoc(doc(db, 'plan_settings/tracking'), { channels: [{ channel: 'TV', metrics: ['TRP'], documents: 'Post-buy' }] }))
    await assertSucceeds(deleteDoc(doc(db, 'plan_publikace/p1')))
  })

  it('accepts the company domain in any letter case', async () => {
    const db = env.authenticatedContext('x', { email: 'Tereza@RuzovySlon.cz', email_verified: true }).firestore()
    await assertSucceeds(getDoc(doc(db, 'plan_akce/a1')))
  })

  it('keeps out visitors, other domains and unverified e-mails', async () => {
    const outsiders = [
      env.unauthenticatedContext().firestore(),
      env.authenticatedContext('g', { email: 'someone@gmail.com', email_verified: true }).firestore(),
      env.authenticatedContext('u', { email: 'tereza@ruzovyslon.cz', email_verified: false }).firestore(),
      env.authenticatedContext('f', { email: 'tereza@ruzovyslon.cz.evil.com', email_verified: true }).firestore(),
    ]
    for (const db of outsiders) {
      await assertFails(getDoc(doc(db, 'plan_publikace/p1')))
      await assertFails(setDoc(doc(db, 'plan_publikace/p2'), pub))
      await assertFails(setDoc(doc(db, 'plan_akce/a2'), akce))
      await assertFails(getDoc(doc(db, 'plan_settings/lists')))
    }
  })

  it('rejects broken records', async () => {
    const db = team()
    await assertFails(setDoc(doc(db, 'plan_publikace/p'), { ...pub, name: '' }))
    await assertFails(setDoc(doc(db, 'plan_publikace/p'), { ...pub, dateFrom: '1. 2. 2027' }))
    await assertFails(setDoc(doc(db, 'plan_publikace/p'), { ...pub, dateFrom: '2027-02-10', dateTo: '2027-02-01' }))
    await assertFails(setDoc(doc(db, 'plan_publikace/p'), { ...pub, channels: 'Newsletter' }))
    await assertFails(setDoc(doc(db, 'plan_publikace/p'), { ...pub, domains: 'Růžový Slon CZ' }))
    await assertFails(setDoc(doc(db, 'plan_akce/a'), { ...akce, type: 5 }))
  })

  describe('money', () => {
    const as = (email: string) => env.authenticatedContext(email, { email, email_verified: true }).firestore()
    const seedAccess = (data: object) => env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'plan_access/finance'), data))
    const finance = { costs: [{ amount: 1000, tag: 'Brand', note: 'TV' }], results: { revenue: null, orders: null, sessions: null, views: null }, summary: '', link: '', evaluated: false }
    const access = { admins: ['tereza@ruzovyslon.cz'], viewers: ['ppc@ruzovyslon.cz'] }
    const costs = { brand: 20000, performance: 5000, indirect: 0, note: 'PPC' }

    it('shows money to nobody until the access list exists, and the app cannot create the list', async () => {
      const db = team()
      await assertFails(getDocs(collection(db, 'plan_finance')))
      await assertFails(setDoc(doc(db, 'plan_finance/a1'), finance))
      await assertFails(getDoc(doc(db, 'plan_metrics/2026-11')))
      await assertFails(getDocs(collection(db, 'plan_costs')))
      await assertFails(getDoc(doc(db, 'plan_costs/p1')))
      await assertFails(setDoc(doc(db, 'plan_costs/p1'), costs))
      await assertFails(setDoc(doc(db, 'plan_access/finance'), access))
      await assertSucceeds(getDoc(doc(db, 'plan_access/finance')))
    })

    it('lets listed people read and write costs, in any letter case of their e-mail', async () => {
      await seedAccess(access)
      for (const email of ['tereza@ruzovyslon.cz', 'PPC@RuzovySlon.cz']) {
        const db = as(email)
        await assertSucceeds(setDoc(doc(db, 'plan_finance/a1'), finance))
        await assertSucceeds(getDocs(collection(db, 'plan_finance')))
        await assertSucceeds(getDoc(doc(db, 'plan_metrics/2026-11')))
        await assertSucceeds(setDoc(doc(db, 'plan_costs/p1'), costs))
        await assertSucceeds(getDocs(collection(db, 'plan_costs')))
        await assertSucceeds(deleteDoc(doc(db, 'plan_costs/p1')))
      }
      await assertSucceeds(deleteDoc(doc(as('ppc@ruzovyslon.cz'), 'plan_finance/a1')))
    })

    it('keeps the rest of the team and outsiders away from money', async () => {
      await seedAccess(access)
      const others = [
        as('prodejna@ruzovyslon.cz'),
        env.unauthenticatedContext().firestore(),
        env.authenticatedContext('g', { email: 'tereza@gmail.com', email_verified: true }).firestore(),
        env.authenticatedContext('u', { email: 'tereza@ruzovyslon.cz', email_verified: false }).firestore(),
      ]
      for (const db of others) {
        await assertFails(getDocs(collection(db, 'plan_finance')))
        await assertFails(getDoc(doc(db, 'plan_finance/a1')))
        await assertFails(setDoc(doc(db, 'plan_finance/a1'), finance))
        await assertFails(getDoc(doc(db, 'plan_metrics/2026-11')))
        await assertFails(getDocs(collection(db, 'plan_costs')))
        await assertFails(getDoc(doc(db, 'plan_costs/p1')))
        await assertFails(setDoc(doc(db, 'plan_costs/p1'), costs))
        await assertFails(setDoc(doc(db, 'plan_access/finance'), { admins: ['prodejna@ruzovyslon.cz'], viewers: [] }))
      }
    })

    it('lets only admins change the list and load dashboard numbers', async () => {
      await seedAccess(access)
      const admin = as('tereza@ruzovyslon.cz')
      const viewer = as('ppc@ruzovyslon.cz')
      await assertSucceeds(setDoc(doc(admin, 'plan_metrics/2026-11'), { month: '2026-11', rows: [] }))
      await assertFails(setDoc(doc(viewer, 'plan_metrics/2026-11'), { month: '2026-11', rows: [] }))
      await assertFails(setDoc(doc(viewer, 'plan_access/finance'), { admins: ['ppc@ruzovyslon.cz'], viewers: [] }))
      await assertSucceeds(setDoc(doc(admin, 'plan_access/finance'), { ...access, viewers: ['ppc@ruzovyslon.cz', 'crm@ruzovyslon.cz'] }))
      await assertFails(setDoc(doc(admin, 'plan_access/finance'), { admins: [], viewers: [] }))
      await assertFails(deleteDoc(doc(admin, 'plan_access/finance')))
    })
  })

  it('shows the approved invoices to admins only, and nobody writes them from the app', async () => {
    const as = (email: string) => env.authenticatedContext(email, { email, email_verified: true }).firestore()
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'plan_access/finance'), { admins: ['tereza@ruzovyslon.cz'], viewers: ['ppc@ruzovyslon.cz'] })
      await setDoc(doc(ctx.firestore(), 'plan_invoices/2026'), { json: '[]', updatedAt: 1 })
    })
    const admin = as('tereza@ruzovyslon.cz')
    await assertSucceeds(getDocs(collection(admin, 'plan_invoices')))
    await assertFails(setDoc(doc(admin, 'plan_invoices/2026'), { json: '[]', updatedAt: 2 }))
    await assertFails(deleteDoc(doc(admin, 'plan_invoices/2026')))
    for (const db of [as('ppc@ruzovyslon.cz'), as('prodejna@ruzovyslon.cz'), env.unauthenticatedContext().firestore(), as('tereza@gmail.com')]) {
      await assertFails(getDocs(collection(db, 'plan_invoices')))
      await assertFails(getDoc(doc(db, 'plan_invoices/2026')))
    }
  })

  it('shows the state of the spreadsheet export to admins only, and nobody writes it from the app', async () => {
    const as = (email: string) => env.authenticatedContext(email, { email, email_verified: true }).firestore()
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'plan_access/finance'), { admins: ['tereza@ruzovyslon.cz'], viewers: ['ppc@ruzovyslon.cz'] })
      await setDoc(doc(ctx.firestore(), 'plan_export/state'), { sheet: 'x', last: null })
    })
    const admin = as('tereza@ruzovyslon.cz')
    await assertSucceeds(getDoc(doc(admin, 'plan_export/state')))
    await assertFails(setDoc(doc(admin, 'plan_export/state'), { sheet: 'jina' }))
    await assertFails(deleteDoc(doc(admin, 'plan_export/state')))
    for (const db of [as('ppc@ruzovyslon.cz'), as('prodejna@ruzovyslon.cz'), env.unauthenticatedContext().firestore(), as('tereza@gmail.com')]) {
      await assertFails(getDoc(doc(db, 'plan_export/state')))
      await assertFails(setDoc(doc(db, 'plan_export/state'), { sheet: 'jina' }))
    }
  })

  it('leaves the old app collections as they were until the switch', async () => {
    const db = env.unauthenticatedContext().firestore()
    await assertSucceeds(setDoc(doc(db, 'campaigns/c1'), { name: 'x' }))
    await assertSucceeds(getDoc(doc(db, 'yearlyPlans/2026')))
  })

  it('lets only people who see money read published reporting data', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'reporting_meta/latest'), { asOf: '2027-02-01' })
    })
    const db = team()
    await assertFails(getDoc(doc(db, 'reporting_meta/latest')))
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'plan_access/finance'), { admins: [TEAM_EMAIL], viewers: [] }))
    await assertSucceeds(getDoc(doc(db, 'reporting_meta/latest')))
    await assertSucceeds(getDoc(doc(db, 'reporting_month/2027-02')))
    await assertFails(setDoc(doc(db, 'reporting_meta/latest'), { asOf: '2027-02-02' }))
    await assertFails(deleteDoc(doc(db, 'reporting_meta/latest')))
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'reporting_meta/latest')))
    await assertFails(getDoc(doc(env.authenticatedContext('g', { email: 'someone@gmail.com', email_verified: true }).firestore(), 'reporting_meta/latest')))
  })

  it('lets people who see money record campaign impact estimates and rejects broken ones', async () => {
    const db = team()
    await assertFails(setDoc(doc(db, 'reporting_impact/a1'), impact))
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'plan_access/finance'), { admins: [TEAM_EMAIL], viewers: [] }))
    await assertSucceeds(setDoc(doc(db, 'reporting_impact/a1'), impact))
    await assertSucceeds(getDoc(doc(db, 'reporting_impact/a1')))
    await assertFails(setDoc(doc(db, 'reporting_impact/b'), { ...impact, upliftCzk: -1 }))
    await assertFails(setDoc(doc(db, 'reporting_impact/b'), { ...impact, confidence: 'jista' }))
    await assertFails(setDoc(doc(db, 'reporting_impact/b'), { ...impact, dateTo: '2027-01-01' }))
    await assertFails(setDoc(doc(db, 'reporting_impact/b'), { ...impact, extra: 1 }))
    await assertFails(setDoc(doc(env.unauthenticatedContext().firestore(), 'reporting_impact/c'), impact))
    await assertSucceeds(deleteDoc(doc(db, 'reporting_impact/a1')))
  })

  it('keeps the commentary of the monthly report to people who see money', async () => {
    const as = (email: string) => env.authenticatedContext(email, { email, email_verified: true }).firestore()
    const notes = { what: 'Black Friday', why: 'Vyšší konverze', next: 'Zopakovat', updatedAt: 1, updatedBy: { uid: 'u', name: 'Test', email: 'tereza@ruzovyslon.cz' } }
    await assertFails(setDoc(doc(as('tereza@ruzovyslon.cz'), 'plan_reports/2026-11__eshopy'), notes))
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'plan_access/finance'), { admins: ['tereza@ruzovyslon.cz'], viewers: ['ppc@ruzovyslon.cz'] }))
    for (const db of [as('tereza@ruzovyslon.cz'), as('PPC@RuzovySlon.cz')]) {
      await assertSucceeds(setDoc(doc(db, 'plan_reports/2026-11__eshopy'), notes))
      await assertSucceeds(setDoc(doc(db, 'plan_reports/2026-11__Růžový Slon CZ'), notes))
      await assertSucceeds(getDoc(doc(db, 'plan_reports/2026-11__eshopy')))
    }
    for (const db of [as('prodejna@ruzovyslon.cz'), env.unauthenticatedContext().firestore(), as('tereza@gmail.com')]) {
      await assertFails(getDoc(doc(db, 'plan_reports/2026-11__eshopy')))
      await assertFails(setDoc(doc(db, 'plan_reports/2026-11__eshopy'), notes))
    }
  })
})
