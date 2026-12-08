import { ChevronDown } from 'lucide-react'
import { type ReactNode, useMemo, useState } from 'react'
import { cx, inputClass, Segmented } from '../components/ui'
import { fKc, fP, fS, fShort, spendTone, TONE_BG, tone } from './format'
import { type KanalRow, MARKETS } from './model'
import { kanalSections } from './sections'

// One table of the channels of a market, in the sections of the daily market overview. Three views of the same
// rows: runrate against target, why (visits, conversion, order value) and costs with marketing profit. Target and
// runrate are the words of the Avengers sheet: the plan of the month and the estimate of where the month ends.

type View = 'trzba' | 'priciny' | 'naklady'

const VIEWS: [View, string][] = [['trzba', 'Tržba'], ['priciny', 'Příčiny'], ['naklady', 'Náklady a profit']]

// Columns marked wide are left out on a phone, so target, runrate and the percentage fit next to the channel.
const WIDE = 'hidden sm:table-cell'
const HEAD: Record<View, [string, string?][]> = {
  trzba: [['Target'], ['Runrate'], ['% targetu'], ['Rozdíl', WIDE], ['', WIDE], ['Hlavní příčina', `text-left ${WIDE}`]],
  priciny: [['% targetu'], ['Návštěvy'], ['Konverze'], ['Hodnota objednávky'], ['Hlavní příčina', 'text-left']],
  naklady: [['Target spendu'], ['Runrate spendu'], ['Čerpání'], ['Target MP1'], ['Runrate MP1'], ['Rozdíl MP1'], ['PNO target'], ['PNO runrate']],
}

const NOTE: Record<View, ReactNode> = {
  trzba: <>Tržba za celý měsíc: target a runrate (odhad, kam měsíc dojde), % targetu je runrate děleno targetem.<span className="hidden sm:inline"> Proužek ukazuje rozdíl: doleva chybí, doprava je navíc.</span></>,
  priciny: 'Návštěvy, konverze a hodnota objednávky v procentech targetu. Návštěvy a objednávky po kanálech jsou odhad z Google Analytics.',
  naklady: 'Celý měsíc, runrate proti targetu. MP1 je marketing profit 1, PNO je spend děleno tržbou. Čerpání: zelená 90 až 110 % targetu.',
}

function Cell({ children, left, bg, className }: { children?: ReactNode; left?: boolean; bg?: string; className?: string }) {
  return <td className={cx('border-t border-line px-1.5 py-1.5 whitespace-nowrap sm:px-2.5', left ? 'text-left' : 'text-right', bg && TONE_BG[bg], className)}>{children}</td>
}

/** Whole crowns; on a phone in short form, so the column stays narrow. */
const Money = ({ v }: { v: number }) => <><span className="sm:hidden">{fShort(v)}</span><span className="hidden sm:inline">{fKc(v)}</span></>

/** The gap to plan as a bar from the middle: left is missing, right is above plan. */
function Bar({ value, max }: { value: number; max: number }) {
  const w = max > 0 ? Math.min(50, (Math.abs(value) / max) * 50) : 0
  return (
    <span className="relative block h-2.5 w-28 rounded-sm bg-raised" aria-hidden>
      <span className="absolute inset-y-[-3px] left-1/2 w-px bg-line-strong" />
      {w > 0 && <span className={cx('absolute inset-y-0 rounded-sm', value < 0 ? 'bg-danger' : 'bg-ok')} style={value < 0 ? { right: '50%', width: `${w}%` } : { left: '50%', width: `${w}%` }} />}
    </span>
  )
}

const spend = (r: KanalRow, text: string): string => (r.sp_plan === 0 && r.sp_rr === 0 ? '–' : text)

function values(r: KanalRow, view: View, max: number, bars: boolean): ReactNode {
  if (view === 'trzba') {
    return (
      <>
        <Cell><Money v={r.plan} /></Cell><Cell><Money v={r.rr} /></Cell><Cell bg={tone(r.plneni)}>{fP(r.plneni, 0)}</Cell>
        <Cell className={WIDE}>{fS(r.rozdil)}</Cell>
        <Cell className={cx('px-1', WIDE)}>{bars && <Bar value={r.rozdil} max={max} />}</Cell>
        <Cell left className={WIDE}>{r.pricina || '–'}</Cell>
      </>
    )
  }
  if (view === 'priciny') {
    return (
      <>
        <Cell bg={tone(r.plneni)}>{fP(r.plneni, 0)}</Cell>
        <Cell bg={tone(r.vis_pct)}>{fP(r.vis_pct, 0)}</Cell><Cell bg={tone(r.cr_pct)}>{fP(r.cr_pct, 0)}</Cell><Cell bg={tone(r.aov_pct)}>{fP(r.aov_pct, 0)}</Cell>
        <Cell left>{r.pricina || '–'}</Cell>
      </>
    )
  }
  return (
    <>
      <Cell>{spend(r, fKc(r.sp_plan))}</Cell><Cell>{spend(r, fKc(r.sp_rr))}</Cell><Cell bg={spendTone(r.sp_cerp)}>{spend(r, fP(r.sp_cerp, 0))}</Cell>
      <Cell>{fKc(r.mp1_plan)}</Cell><Cell>{fKc(r.mp1_rr)}</Cell><Cell>{fS(r.mp1_rozdil)}</Cell>
      <Cell>{spend(r, fP(r.pno_plan, 1))}</Cell><Cell>{spend(r, fP(r.pno_real, 1))}</Cell>
    </>
  )
}

export function Channels({ kanaly }: { kanaly: KanalRow[] }) {
  const [trh, setTrh] = useState('VŠE')
  const [view, setView] = useState<View>('trzba')
  const [closed, setClosed] = useState<string[]>([])
  const { sections, total } = useMemo(() => kanalSections(kanaly, trh), [kanaly, trh])
  const max = Math.max(0, ...sections.flatMap((s) => s.rows.map((r) => Math.abs(r.rozdil))))
  const flip = (name: string) => setClosed((c) => (c.includes(name) ? c.filter((x) => x !== name) : [...c, name]))
  const first = 'sticky left-0 z-[1] bg-canvas'

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted">
        <label className="flex items-center gap-2">
          Trh
          <select className={cx(inputClass, 'w-auto')} value={trh} onChange={(e) => setTrh(e.target.value)} aria-label="Trh pro kanály">
            <option value="VŠE">Všechny trhy</option>
            {MARKETS.map((m) => <option key={m}>{m}</option>)}
          </select>
        </label>
        <Segmented label="Co ukázat" value={view} onChange={setView} options={VIEWS} />
      </div>
      <p className="max-w-[76ch] text-sm text-muted">{NOTE[view]}</p>
      {sections.length === 0 ? <p className="text-sm text-muted">Pro tento trh nejsou kanálová data.</p> : (
        <div className="overflow-x-auto">
          <table className="w-full text-[13px] tabular-nums sm:min-w-max">
            <thead className="text-xs text-muted">
              <tr>
                <th scope="col" className={cx('px-2.5 py-2 text-left font-semibold', first)}>Kanál</th>
                {HEAD[view].map(([h, cls], i) => <th key={`${h}${i}`} scope="col" className={cx('px-1.5 py-2 text-right sm:px-2.5 font-semibold whitespace-nowrap', cls)}>{h}</th>)}
              </tr>
            </thead>
            {sections.map((s) => {
              const open = !closed.includes(s.name)
              return (
                <tbody key={s.name}>
                  <tr className="bg-raised font-semibold">
                    <th scope="rowgroup" className={cx('border-t border-line-strong px-1 py-1.5 text-left', first, 'bg-raised')}>
                      <button type="button" onClick={() => flip(s.name)} aria-expanded={open} className="flex items-start gap-1 rounded px-1.5 text-left text-ink hover:text-accent">
                        <ChevronDown className={cx('mt-0.5 size-4 shrink-0 transition', !open && '-rotate-90')} aria-hidden />
                        <span>{s.name} <span className="font-normal text-muted">({s.rows.length})</span></span>
                      </button>
                    </th>
                    {values(s.sum, view, max, false)}
                  </tr>
                  {open && s.rows.map((r) => (
                    <tr key={r.kanal}>
                      <th scope="row" className={cx('min-w-28 border-t border-line py-1.5 pr-1.5 pl-5 text-left font-normal text-ink sm:max-w-none sm:pl-8 sm:whitespace-nowrap', first)}>{r.kanal}</th>
                      {values(r, view, max, true)}
                    </tr>
                  ))}
                </tbody>
              )
            })}
            {total && (
              <tfoot>
                <tr className="font-semibold [&>*]:border-t-2 [&>*]:border-line-strong">
                  <th scope="row" className={cx('px-2.5 py-1.5 text-left', first)}>Celkem</th>
                  {values(total, view, max, false)}
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      )}
    </div>
  )
}
