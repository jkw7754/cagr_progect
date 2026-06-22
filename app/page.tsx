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
  totalPrincipal: number
  weightedPrincipal: number
  returnFactor: number
  simpleReturn: number
  cagr: number
}

type Metrics = InvalidMetrics | ValidMetrics

type Snapshot = {
  id: string
  date: string
  cagr: number
  weightedPrincipal: number
  netProfit: number
}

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
    let dateMatch = line.match(/\b(\d{4})[./-\s](\d{1,2})[./-\s](\d{1,2})\b/)
    if (!dateMatch) {
      dateMatch = line.match(/\b(\d{4})(\d{2})(\d{2})\b/)
    }
    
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

  const [snapshots, setSnapshots] = useState<Snapshot[]>([])
  const [isLoaded, setIsLoaded] = useState(false)

  useEffect(() => {
    const saved = localStorage.getItem('cagr_data')
    if (saved) {
      try {
        const parsed = JSON.parse(saved)
        if (parsed.startDate) setStartDate(parsed.startDate)
        if (parsed.evaluationDate) setEvaluationDate(parsed.evaluationDate)
        if (parsed.realizedPnL) setRealizedPnL(parsed.realizedPnL)
        if (parsed.unrealizedPnL) setUnrealizedPnL(parsed.unrealizedPnL)
        if (parsed.bulkInput) setBulkInput(parsed.bulkInput)
        if (parsed.snapshots) setSnapshots(parsed.snapshots)
        if (parsed.cashflows) setCashflows(parsed.cashflows)
      } catch (e) {}
    }
    setIsLoaded(true)
  }, [])

  useEffect(() => {
    if (!isLoaded) return
    const dataToSave = { startDate, evaluationDate, realizedPnL, unrealizedPnL, bulkInput, snapshots, cashflows }
    localStorage.setItem('cagr_data', JSON.stringify(dataToSave))
  }, [startDate, evaluationDate, realizedPnL, unrealizedPnL, bulkInput, snapshots, cashflows, isLoaded])

  const handleAddBulk = () => {
    const parsed = parsePastedRows(bulkInput)
    if (parsed.length > 0) {
      setCashflows((prev) => {
        const combined = [...prev, ...parsed]
        return combined.sort((a, b) => a.date.localeCompare(b.date))
      })
      setBulkInput('')
    }
  }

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

  function resetAll() {
    if (confirm('입력한 모든 데이터를 초기화하시겠습니까?')) {
      setStartDate('')
      setEvaluationDate('')
      setRealizedPnL('')
      setUnrealizedPnL('')
      setBulkInput('')
      setCashflows([])
    }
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

    const validCashflows = cashflows.filter((flow) => {
      return flow.date >= startDate && flow.date <= evaluationDate
    })

    const totalDays = Math.max(1, Math.floor((evalDate.getTime() - start.getTime()) / DAY_MS))
    const netProfit = Math.floor((Number(realizedPnL) || 0) + (Number(unrealizedPnL) || 0))
    const totalPrincipal = Math.floor(validCashflows.reduce((acc, flow) => acc + flow.amount, 0))

    const weightedPrincipal = Math.floor(validCashflows.reduce((acc, flow) => {
      const txDate = toDate(flow.date)
      if (!txDate) return acc

      const activeDays = Math.max(0, Math.floor((evalDate.getTime() - txDate.getTime()) / DAY_MS))
      return acc + flow.amount * (activeDays / totalDays)
    }, 0))

    if (!Number.isFinite(weightedPrincipal) || weightedPrincipal <= 0) {
      return { valid: false, message: '선택한 기간 내 평균 투자금이 0원 이하입니다.' }
    }

    const returnFactor = (weightedPrincipal + netProfit) / weightedPrincipal
    if (returnFactor <= 0) {
      return { valid: false, message: '손실액이 원금보다 클 수 없습니다.' }
    }

    return {
      valid: true,
      totalDays,
      netProfit,
      totalPrincipal,
      weightedPrincipal,
      returnFactor,
      simpleReturn: (netProfit / weightedPrincipal) * 100,
      cagr: (Math.pow(returnFactor, 365 / totalDays) - 1) * 100,
    }
  }, [cashflows, evaluationDate, realizedPnL, startDate, unrealizedPnL])

  function saveSnapshot() {
    if (!metrics.valid) return
    const today = new Date().toLocaleDateString('ko-KR', { year: 'numeric', month: '2-digit', day: '2-digit' })
    const newSnapshot: Snapshot = {
      id: crypto.randomUUID(),
      date: today,
      cagr: metrics.cagr,
      weightedPrincipal: metrics.weightedPrincipal,
      netProfit: metrics.netProfit
    }
    setSnapshots((prev) => [newSnapshot, ...prev])
  }

  function deleteSnapshot(id: string) {
    setSnapshots((prev) => prev.filter((s) => s.id !== id))
  }

  const cagrTone = useMemo(() => {
    if (!metrics.valid) return 'text-slate-500'
    if (metrics.cagr < 0) return 'text-rose-600'
    if (metrics.cagr < 10) return 'text-slate-700'
    if (metrics.cagr < 20) return 'text-blue-600'
    return 'text-emerald-600'
  }, [metrics])

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <nav className="sticky top-0 z-10 border-b border-slate-200/80 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold tracking-tight">연평균 수익률 계산기</span>
          </div>
          <div className="flex items-center gap-4">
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
                투자 기간 동안 계좌에 있었던 평균 보유 금액을 의미해요.
              </div>
            </div>
          </div>
        </div>
      </nav>

      <section className="mx-auto grid w-full max-w-6xl gap-6 px-4 py-6 sm:py-10 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="space-y-6 rounded-3xl bg-white p-4 shadow-sm ring-1 ring-slate-200 sm:p-6">
          <div className="flex items-start justify-between">
            <div className="space-y-2">
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl text-slate-900">연평균 실질 수익률 계산기</h1>
              <p className="text-sm leading-relaxed text-slate-500">
                자금 유입에 관계 없이 평균 보유 원금을 바탕으로 연평균 수익률을 확인합니다.
              </p>
            </div>
            <button
              type="button"
              onClick={resetAll}
              className="ml-4 shrink-0 rounded-lg bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-200"
            >
              초기화
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1 text-sm">
              <span className="font-medium text-slate-700">투자 시작일</span>
              <input
                type="date"
                value={startDate}
                onChange={(event) => setStartDate(event.target.value)}
                className="h-11 w-full rounded-xl border border-slate-200 px-3 py-2 outline-none transition focus:border-blue-500"
              />
            </label>
            <label className="space-y-1 text-sm">
              <span className="font-medium text-slate-700">자산 평가일</span>
              <input
                type="date"
                value={evaluationDate}
                onChange={(event) => setEvaluationDate(event.target.value)}
                className="h-11 w-full rounded-xl border border-slate-200 px-3 py-2 outline-none transition focus:border-blue-500"
              />
            </label>
            <label className="space-y-1 text-sm">
              <span className="font-medium text-slate-700">누적 실현손익(확정 손익)</span>
              <input
                type="text"
                inputMode="decimal"
                value={realizedPnL}
                onChange={(event) => setRealizedPnL(event.target.value)}
                className="h-11 w-full rounded-xl border border-slate-200 px-3 py-2 outline-none transition focus:border-blue-500"
              />
            </label>
            <label className="space-y-1 text-sm">
              <span className="font-medium text-slate-700">현재 평가손익(미실현손익)</span>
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
            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-slate-700">입출금 내역 붙여넣기 (금액 날짜)</label>
              <p className="text-[11px] text-slate-500 font-medium">
                ※ 주식 매매, 배당금, 환전 등 계좌 내부의 변동 내역은 기록하지 마세요.
              </p>
            </div>

            <textarea
              value={bulkInput}
              onChange={(event) => setBulkInput(event.target.value)}
              placeholder={'예시 1: 2026.02.24 900,000원\n예시 2: 20260101 -10000\n예시 3: 2026 08 22 50000'}
              className="min-h-[100px] w-full rounded-2xl border border-slate-200/80 bg-slate-50/60 px-4 py-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-blue-300 focus:bg-white focus:ring-4 focus:ring-blue-100"
            />
            <button 
              type="button"
              onClick={handleAddBulk}
              className="w-full bg-slate-900 text-white h-11 rounded-xl text-sm font-semibold hover:bg-slate-800 transition-colors"
            >
              내역 추가
            </button>
          </div>

          <div className="rounded-2xl border border-slate-200 p-3">
            <div className="mb-2 flex flex-col gap-1">
              <p className="text-sm font-medium text-slate-800">입출금 리스트</p>
              <p className="text-[11px] text-slate-500 font-medium">
                시작일 전이나 평가일 이후의 내역은 자동으로 계산에서 제외됩니다.
              </p>
            </div>
            <div className="max-h-72 space-y-2 overflow-auto text-sm">
              {cashflows.length === 0 ? (
                <p className="text-slate-400 py-4 text-center">데이터가 없습니다.</p>
              ) : (
                cashflows.map((flow) => {
                  const isOutOfRange = (startDate !== '' && flow.date < startDate) || (evaluationDate !== '' && flow.date > evaluationDate);
                  return (
                    <div key={flow.id} className={`space-y-2 rounded-xl p-2 transition ${isOutOfRange ? 'bg-slate-100 opacity-50' : 'bg-slate-50'}`}>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_auto]">
                        <div className="relative">
                          <input
                            type="number"
                            value={flow.amount}
                            onChange={(event) => updateCashflow(flow.id, { amount: Number(event.target.value) })}
                            className="h-11 w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 outline-none transition focus:border-blue-500"
                          />
                          {isOutOfRange && (
                            <span className="absolute -top-2 -left-1 bg-slate-600 text-[9px] text-white px-1 rounded">제외됨</span>
                          )}
                        </div>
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
                            className="min-h-[32px] rounded-full border border-slate-200 bg-white px-3 text-[11px] font-medium text-slate-600 transition hover:border-blue-300 hover:text-blue-600"
                          >
                            +{(increment / 10000)}만
                          </button>
                        ))}
                      </div>
                    </div>
                  )
                })
              )}
            </div>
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
              <label className="space-y-1 text-xs flex flex-col">
                <span className="font-medium text-slate-500">
                  1회 입금액 <span className="font-normal text-[10px] text-slate-400">(출금은 - 기호)</span>
                </span>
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
        </div>

        <div className="flex items-start">
          <div className="relative w-full overflow-hidden rounded-3xl bg-white text-slate-900 shadow-sm ring-1 ring-slate-200">
            <div className="relative bg-white p-6 pb-4 sm:p-8 sm:pb-6">
              <p className="mb-4 text-xs font-bold tracking-[0.2em] text-slate-500">나의 투자 성적</p>

              {!metrics.valid ? (
                <p className="text-sm text-slate-500">{metrics.message}</p>
              ) : (
                <div className="space-y-6 text-center">
                  
                  <div className="grid grid-cols-2 gap-3 text-left">
                    <div className="rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-100">
                      <p className="text-[11px] uppercase tracking-wider text-slate-400">총 투입 원금</p>
                      <p className="mt-1 text-lg font-semibold text-slate-900">{metrics.totalPrincipal.toLocaleString()}원</p>
                    </div>
                    <div className="rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-100">
                      <p className="text-[11px] uppercase tracking-wider text-slate-400">나의 평균 투자금</p>
                      <p className="mt-1 text-lg font-semibold text-slate-900">{metrics.weightedPrincipal.toLocaleString()}원</p>
                    </div>
                    <div className="rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-100">
                      <p className="text-[11px] uppercase tracking-wider text-slate-400">순 금융소득</p>
                      <p className="mt-1 text-lg font-semibold text-slate-900">{metrics.netProfit.toLocaleString()}원</p>
                    </div>
                    <div className="rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-100">
                      <p className="text-[11px] uppercase tracking-wider text-slate-400">단순 수익률</p>
                      <p className={`mt-1 text-lg font-semibold ${cagrTone}`}>{metrics.simpleReturn.toFixed(2)}%</p>
                    </div>
                  </div>

                  <div className="text-center pt-6 border-t border-slate-100 mt-6">
                    <p className="text-xs font-bold tracking-widest text-slate-500">연평균 실질 수익률 (CAGR)</p>
                    <p className={`mt-2 text-5xl font-extrabold sm:text-6xl ${cagrTone}`}>
                      {metrics.cagr.toFixed(2)}%
                    </p>
                  </div>
                </div>
              )}
            </div>

            {metrics.valid && (
              <div className="px-6 pb-6 sm:px-8 sm:pb-8">
                <button
                  type="button"
                  onClick={saveSnapshot}
                  className="w-full rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800"
                >
                  현재 수익률 기록
                </button>
              </div>
            )}

            {snapshots.length > 0 && (
              <div className="border-t border-slate-100 px-6 py-6 sm:px-8 text-left">
                <p className="mb-3 text-xs font-semibold text-slate-400">과거 수익률 기록</p>
                <div className="space-y-2">
                  {snapshots.map((snap) => (
                    <div key={snap.id} className="flex items-center justify-between rounded-xl bg-slate-50 p-3 text-sm ring-1 ring-slate-200/60">
                      <div>
                        <p className="text-[11px] font-medium text-slate-500">{snap.date}</p>
                        <p className="font-semibold text-slate-800">
                          {snap.cagr.toFixed(2)}%
                          <span className="ml-2 text-[11px] font-normal text-slate-500">
                            ({Math.floor(snap.weightedPrincipal).toLocaleString()}원)
                          </span>
                        </p>
                      </div>
                      <button
                        onClick={() => deleteSnapshot(snap.id)}
                        className="text-xs text-rose-500 hover:text-rose-600"
                      >
                        삭제
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-200 bg-white/90">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-5 text-xs text-slate-400">
          <span>Precision CAGR Service</span>
          <span>jkwon7374@gmail.com</span>
        </div>
      </footer>
    </main>
  )
}