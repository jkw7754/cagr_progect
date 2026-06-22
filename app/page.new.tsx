'use client'

import { useEffect, useMemo, useState } from 'react'

type Cashflow = {
  id: string
  amount: number
  date: string
}

type InvalidMetrics = {
  valid: false
  message: string
}

type ValidMetrics = {
  valid: true
  totalDays: number
  netProfit: number
  weightedPrincipal: number
  returnFactor: number
  simpleReturn: number
  cagr: number
}

type Metrics = InvalidMetrics | ValidMetrics

const DAY_MS = 1000 * 60 * 60 * 24
const QUICK_INCREMENTS = [50000, 100000, 500000, 1000000]

function toDate(value: string): Date | null {
  if (!value) return null
  const date = new Date(`${value}T00:00:00`)
  return Number.isNaN(date.getTime()) ? null : date
}

function parsePastedRows(rawText: string): Cashflow[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)

  const parsed: Cashflow[] = []

  for (const line of lines) {
    const dateMatch = line.match(/\b(\d{4})[./-](\d{1,2})[./-](\d{1,2})\b/)
    if (!dateMatch) continue

    const [, year, month, day] = dateMatch
    const normalizedDate = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`
    if (!toDate(normalizedDate)) continue

    const lineWithoutDate = line.replace(dateMatch[0], ' ')
    const amountMatches = [...lineWithoutDate.matchAll(/[-+]?\d[\d,]*(?:\.\d+)?\s*원?/g)]
    if (amountMatches.length === 0) continue

    const amountRaw = amountMatches[0][0].replace(/\s*원/g, '').replaceAll(',', '').trim()
    const amount = Number(amountRaw)
    if (!Number.isFinite(amount)) continue

    parsed.push({
      id: crypto.randomUUID(),
      amount,
      date: normalizedDate,
    })
  }

  return parsed
}

export default function Page() {
  const [startDate, setStartDate] = useState('')
  const [evaluationDate, setEvaluationDate] = useState('')
  const [realizedPnL, setRealizedPnL] = useState('')
  const [unrealizedPnL, setUnrealizedPnL] = useState('')
  const [bulkInput, setBulkInput] = useState('')
  const [cashflows, setCashflows] = useState<Cashflow[]>([])

  const [recurringStartDate, setRecurringStartDate] = useState('')
  const [recurringEndDate, setRecurringEndDate] = useState('')
  const [recurringDayOfMonth, setRecurringDayOfMonth] = useState('1')
  const [recurringAmount, setRecurringAmount] = useState('')
  const [showEngineTip, setShowEngineTip] = useState(false)

  const parsedPreview = useMemo(() => parsePastedRows(bulkInput), [bulkInput])

  useEffect(() => {
    setCashflows(parsedPreview)
  }, [parsedPreview])

  function updateCashflow(id: string, patch: Partial<Omit<Cashflow, 'id'>>) {
    setCashflows((prev) => prev.map((flow) => (flow.id === id ? { ...flow, ...patch } : flow)))
  }

  function removeCashflow(id: string) {
    setCashflows((prev) => prev.filter((flow) => flow.id !== id))
  }

  function addAmountQuickly(id: string, increment: number) {
    setCashflows((prev) =>
      prev.map((flow) => (flow.id === id ? { ...flow, amount: flow.amount + increment } : flow))
    )
  }

  function addRecurringDeposits() {
    const start = toDate(recurringStartDate)
    const end = toDate(recurringEndDate)
    const day = Number(recurringDayOfMonth)
    const amount = Number(recurringAmount)

    if (!start || !end || end < start) return
    if (!Number.isInteger(day) || day < 1 || day > 31) return
    if (!Number.isFinite(amount) || amount === 0) return

    const generated: Cashflow[] = []
    let year = start.getFullYear()
    let month = start.getMonth()

    while (true) {
      const daysInMonth = new Date(year, month + 1, 0).getDate()
      const clampedDay = Math.min(day, daysInMonth)
      const txDate = new Date(year, month, clampedDay)

      if (txDate >= start && txDate <= end) {
        generated.push({
          id: crypto.randomUUID(),
          amount,
          date: `${txDate.getFullYear()}-${String(txDate.getMonth() + 1).padStart(2, '0')}-${String(txDate.getDate()).padStart(2, '0')}`,
        })
      }

      if (year === end.getFullYear() && month === end.getMonth()) break
      month += 1
      if (month > 11) {
        month = 0
        year += 1
      }
    }

    setCashflows((prev) => [...prev, ...generated].sort((a, b) => a.date.localeCompare(b.date)))
  }

  const metrics: Metrics = useMemo(() => {
    const start = toDate(startDate)
    const evalDate = toDate(evaluationDate)
    if (!start || !evalDate || evalDate < start) {
      return { valid: false, message: '투자 시작일/평가일을 올바르게 입력해 주세요.' }
    }

    // 핵심 계산 로직: 절대 수정 금지 영역
    const totalDays = Math.max(1, Math.floor((evalDate.getTime() - start.getTime()) / DAY_MS))
    const netProfit = (Number(realizedPnL) || 0) + (Number(unrealizedPnL) || 0)
    const weightedPrincipal = cashflows.reduce((acc, flow) => {
      const txDate = toDate(flow.date)
      if (!txDate) return acc

      const activeFrom = txDate < start ? start : txDate
      const activeDays = Math.max(0, Math.floor((evalDate.getTime() - activeFrom.getTime()) / DAY_MS))
      return acc + flow.amount * (activeDays / totalDays)
    }, 0)

    if (!Number.isFinite(weightedPrincipal) || weightedPrincipal <= 0) {
      return { valid: false, message: '가중평균원금이 0 이하입니다. 입출금 내역을 확인해 주세요.' }
    }

    const returnFactor = (weightedPrincipal + netProfit) / weightedPrincipal
    if (returnFactor <= 0) {
      return { valid: false, message: '수익배율이 0 이하입니다. 입력값을 확인해 주세요.' }
    }

    return {
      valid: true,
      totalDays,
      netProfit,
      weightedPrincipal,
      returnFactor,
      simpleReturn: (netProfit / weightedPrincipal) * 100,
      cagr: (Math.pow(returnFactor, 365 / totalDays) - 1) * 100,
    }
  }, [cashflows, evaluationDate, realizedPnL, startDate, unrealizedPnL])

  const cagrTone = useMemo(() => {
    if (!metrics.valid) {
      return {
        panelClass: 'bg-slate-800 shadow-xl shadow-slate-900/10',
        borderClass: 'ring-1 ring-slate-600/60',
        accentClass: 'text-slate-100',
      }
    }

    if (metrics.cagr < 0) {
      return {
        panelClass: 'bg-slate-800 shadow-xl shadow-slate-900/10',
        borderClass: 'ring-1 ring-rose-400/40',
        accentClass: 'text-rose-300',
      }
    }

    if (metrics.cagr < 10) {
      return {
        panelClass: 'bg-slate-800 shadow-xl shadow-slate-900/10',
        borderClass: 'ring-1 ring-slate-500/50',
        accentClass: 'text-slate-100',
      }
    }

    if (metrics.cagr < 20) {
      return {
        panelClass: 'bg-slate-800 shadow-xl shadow-slate-900/10',
        borderClass: 'ring-1 ring-blue-400/40',
        accentClass: 'text-blue-300',
      }
    }

    return {
      panelClass: 'bg-slate-800 shadow-xl shadow-slate-900/10',
      borderClass: 'ring-1 ring-emerald-400/45',
      accentClass: 'text-emerald-300',
    }
  }, [metrics])

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <nav className="sticky top-0 z-10 border-b border-slate-200/80 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-xl bg-slate-900" />
            <span className="text-sm font-semibold tracking-tight">실전 수익률 계산기</span>
          </div>
          <div className="group relative">
            <button
              type="button"
              onClick={() => setShowEngineTip((prev) => !prev)}
              className="min-h-[44px] rounded-full bg-blue-50 px-3 py-2 text-xs font-medium text-blue-700"
            >
              평균 보유 원금 적용
            </button>
            <div
              className={`pointer-events-none absolute right-0 top-12 z-20 w-60 rounded-xl bg-slate-900 p-3 text-xs leading-relaxed text-slate-100 shadow-xl transition group-hover:opacity-100 ${
                showEngineTip ? 'opacity-100' : 'opacity-0'
              }`}
            >
              투자 기간 동안 실제로 계좌에 머물러 일한 평균 원금을 의미해요.
            </div>
          </div>
        </div>
      </nav>

      <section className="mx-auto grid w-full max-w-6xl gap-6 px-4 py-6 sm:py-10 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="space-y-6 rounded-3xl bg-white p-4 shadow-sm ring-1 ring-slate-200 sm:p-6">
          <div className="space-y-2">
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">가중 평균 원금 기반 CAGR 계산기</h1>
            <p className="text-sm leading-relaxed text-slate-500">
              단순 원금 계산기는 입금액을 수익으로 착각합니다. 시간 가중 원금으로 당신의 진짜 실력을 확인하세요.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1 text-sm">
              <span className="font-medium">투자 시작일</span>
              <input
                type="date"
                value={startDate}
                onChange={(event) => setStartDate(event.target.value)}
                className="h-11 w-full rounded-xl border border-slate-200 px-3 py-2 outline-none transition focus:border-blue-500"
              />
            </label>
            <label className="space-y-1 text-sm">
              <span className="font-medium">자산 평가일</span>
              <input
                type="date"
                value={evaluationDate}
                onChange={(event) => setEvaluationDate(event.target.value)}
                className="h-11 w-full rounded-xl border border-slate-200 px-3 py-2 outline-none transition focus:border-blue-500"
              />
            </label>
            <label className="space-y-1 text-sm">
              <span className="font-medium">누적 실현손익</span>
              <input
                type="text"
                inputMode="decimal"
                value={realizedPnL}
                onChange={(event) => setRealizedPnL(event.target.value)}
                className="h-11 w-full rounded-xl border border-slate-200 px-3 py-2 outline-none transition focus:border-blue-500"
              />
            </label>
            <label className="space-y-1 text-sm">
              <span className="font-medium">현재 미실현손익</span>
              <input
                type="text"
                inputMode="decimal"
                value={unrealizedPnL}
                onChange={(event) => setUnrealizedPnL(event.target.value)}
                className="h-11 w-full rounded-xl border border-slate-200 px-3 py-2 outline-none transition focus:border-blue-500"
              />
            </label>
          </div>

          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <label className="text-sm font-medium text-slate-700">입출금 내역 붙여넣기 (금액 날짜)</label>
              <div className="group relative">
                <button
                  type="button"
                  className="flex h-11 min-h-[44px] w-11 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-500"
                >
                  ?
                </button>
                <div className="pointer-events-none absolute left-1/2 top-7 z-10 w-72 -translate-x-1/2 rounded-xl bg-slate-900 p-3 text-xs leading-relaxed text-slate-100 opacity-0 shadow-xl transition group-hover:opacity-100">
                  <p>💡 팁: 증권사 앱의 입출금 내역을 그대로 복사해서 붙여넣어 보세요!</p>
                  <p className="mt-1">날짜와 금액만 자동으로 똑똑하게 추출합니다.</p>
                </div>
              </div>
            </div>

            <textarea
              value={bulkInput}
              onChange={(event) => setBulkInput(event.target.value)}
              placeholder={'예시:\n2026.02.24 입금 900,008원\n2026/03/11 출금 -300,000원'}
              className="min-h-[132px] w-full rounded-2xl border border-slate-200/80 bg-slate-50/60 px-4 py-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-blue-300 focus:bg-white focus:ring-4 focus:ring-blue-100"
            />

            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>붙여넣기 즉시 파싱됨: {parsedPreview.length}건</span>
              <span>유효하지 않은 행은 자동 제외</span>
            </div>

            <p className="text-xs leading-relaxed text-slate-400">
              입력조차 귀찮다면? 총 투입 원금의 합을 &#39;투자 시작일&#39;에 한 번만 입력해도 대략적인 수익률을
              확인할 수 있습니다.
            </p>
          </div>

          <details className="group rounded-2xl border border-slate-200 bg-slate-50/50 p-3">
            <summary className="cursor-pointer list-none text-sm font-semibold text-slate-700">
              정기 입금 일괄 추가
              <span className="ml-2 text-xs font-normal text-slate-400 group-open:hidden">탭해서 열기</span>
            </summary>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-xs">
                <span className="font-medium text-slate-500">시작일</span>
                <input
                  type="date"
                  value={recurringStartDate}
                  onChange={(event) => setRecurringStartDate(event.target.value)}
                  className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 outline-none transition focus:border-blue-400"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-medium text-slate-500">종료일</span>
                <input
                  type="date"
                  value={recurringEndDate}
                  onChange={(event) => setRecurringEndDate(event.target.value)}
                  className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 outline-none transition focus:border-blue-400"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-medium text-slate-500">매월 특정일 (1~31)</span>
                <input
                  type="number"
                  min={1}
                  max={31}
                  value={recurringDayOfMonth}
                  onChange={(event) => setRecurringDayOfMonth(event.target.value)}
                  className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 outline-none transition focus:border-blue-400"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-medium text-slate-500">1회 입금액</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={recurringAmount}
                  onChange={(event) => setRecurringAmount(event.target.value)}
                  className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 outline-none transition focus:border-blue-400"
                />
              </label>
            </div>
            <button
              type="button"
              onClick={addRecurringDeposits}
              className="mt-3 min-h-[44px] w-full rounded-xl bg-slate-900 px-3 py-2 text-sm font-medium text-white transition hover:bg-slate-800 sm:w-auto"
            >
              생성
            </button>
          </details>

          <div className="rounded-2xl border border-slate-200 p-3">
            <p className="mb-2 text-sm font-medium">입출금 리스트 (개별 수정/삭제)</p>
            <div className="max-h-72 space-y-2 overflow-auto text-sm">
              {cashflows.length === 0 ? (
                <p className="text-slate-400">아직 파싱된 내역이 없습니다.</p>
              ) : (
                cashflows.map((flow) => (
                  <div key={flow.id} className="space-y-2 rounded-xl bg-slate-50 p-2">
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_auto]">
                      <input
                        type="number"
                        value={flow.amount}
                        onChange={(event) => updateCashflow(flow.id, { amount: Number(event.target.value) })}
                        className="h-11 rounded-lg border border-slate-200 bg-white px-2 py-1.5 outline-none transition focus:border-blue-500"
                      />
                      <input
                        type="date"
                        value={flow.date}
                        onChange={(event) => updateCashflow(flow.id, { date: event.target.value })}
                        className="h-11 rounded-lg border border-slate-200 bg-white px-2 py-1.5 outline-none transition focus:border-blue-500"
                      />
                      <button
                        type="button"
                        onClick={() => removeCashflow(flow.id)}
                        className="min-h-[44px] rounded-lg border border-rose-200 px-3 py-1.5 text-rose-600 transition hover:bg-rose-50"
                      >
                        삭제
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {QUICK_INCREMENTS.map((increment) => (
                        <button
                          key={increment}
                          type="button"
                          onClick={() => addAmountQuickly(flow.id, increment)}
                          className="min-h-[44px] rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-medium text-slate-600 transition hover:border-blue-300 hover:text-blue-600"
                        >
                          +{(increment / 10000).toLocaleString()}만
                        </button>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center">
          <div className={`relative w-full overflow-hidden rounded-3xl p-6 text-white sm:p-8 ${cagrTone.panelClass} ${cagrTone.borderClass}`}>
            <div className="relative">
              <p className={`mb-4 text-xs tracking-[0.2em] ${cagrTone.accentClass}`}>나의 투자 성적</p>

              {!metrics.valid ? (
                <p className="text-sm text-slate-200">{metrics.message}</p>
              ) : (
                <div className="space-y-6">
                  <div>
                    <p className="text-xs uppercase tracking-widest text-slate-300">순 금융소득</p>
                    <p className="mt-2 text-4xl font-bold">{metrics.netProfit.toLocaleString()}원</p>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-left">
                    <div className="rounded-2xl bg-white/5 p-3">
                      <p className="text-[11px] uppercase tracking-wider text-slate-300">단순 수익률</p>
                      <p className="mt-1 text-2xl font-semibold">{metrics.simpleReturn.toFixed(2)}%</p>
                    </div>
                    <div className="rounded-2xl bg-white/5 p-3">
                      <p className="text-[11px] uppercase tracking-wider text-slate-300">가중평균원금</p>
                      <p className="mt-1 text-lg font-semibold">{metrics.weightedPrincipal.toLocaleString()}원</p>
                    </div>
                  </div>

                  <div>
                    <p className={`text-xs uppercase tracking-widest ${cagrTone.accentClass}`}>CAGR</p>
                    <p className={`mt-2 text-5xl font-extrabold sm:text-6xl ${cagrTone.accentClass}`}>
                      {metrics.cagr.toFixed(2)}%
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-200 bg-white/90">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-5 text-xs text-slate-500">
          <span>Precision CAGR Service</span>
          <span>Time-Weighted Principal, Zero Cashflow Noise</span>
        </div>
      </footer>
    </main>
  )
}
