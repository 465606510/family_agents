import {
  type Category,
  type CategorySummaryItem,
  type MonthlySummaryResponse,
  type RecorderSummary,
  type Transaction,
} from '../../shared/types'
import { type AuthData, type Env, getBeijingMonthString, jsonResponse } from '../lib/env'

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

export const onRequestGet: PagesFunction<Env, string, AuthData> = async (context) => {
  const url = new URL(context.request.url)
  const month = url.searchParams.get('month') || getBeijingMonthString()

  const rowsRes = await context.env.DB.prepare(
    `SELECT amount, category, ownership, recorder, status
     FROM transactions
     WHERE substr(tx_date, 1, 7) = ?`,
  )
    .bind(month)
    .all<Pick<Transaction, 'amount' | 'category' | 'ownership' | 'recorder' | 'status'>>()

  const rows = rowsRes.results ?? []

  let sharedAmount = 0
  let personalAmount = 0
  let internalAmount = 0
  let txCount = 0
  let pendingCount = 0

  const categoryMap = new Map<Category, { amount: number; count: number }>()
  const byRecorder: { husband: RecorderSummary; wife: RecorderSummary } = {
    husband: { total: 0, shared: 0, personal: 0, count: 0 },
    wife: { total: 0, shared: 0, personal: 0, count: 0 },
  }

  for (const row of rows) {
    if (row.status === 'pending' || row.status === 'duplicate_warning') {
      pendingCount += 1
    }

    if (row.ownership === 'internal') {
      internalAmount += row.amount
      continue
    }

    txCount += 1
    const rec = row.recorder === 'wife' ? byRecorder.wife : byRecorder.husband
    rec.total += row.amount
    rec.count += 1

    if (row.ownership === 'shared') {
      sharedAmount += row.amount
      rec.shared += row.amount
    } else {
      personalAmount += row.amount
      rec.personal += row.amount
    }

    const catEntry = categoryMap.get(row.category) ?? { amount: 0, count: 0 }
    catEntry.amount += row.amount
    catEntry.count += 1
    categoryMap.set(row.category, catEntry)
  }

  const totalAmount = round2(sharedAmount + personalAmount)

  const byCategory: CategorySummaryItem[] = Array.from(categoryMap.entries())
    .map(([category, val]) => ({
      category,
      amount: round2(val.amount),
      count: val.count,
      ratio: totalAmount > 0 ? Math.round((val.amount / totalAmount) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.amount - a.amount)

  const husbandShared = round2(byRecorder.husband.shared)
  const wifeShared = round2(byRecorder.wife.shared)
  const sharedDiff = round2(husbandShared - wifeShared)

  const summary: MonthlySummaryResponse = {
    month,
    totalAmount,
    sharedAmount: round2(sharedAmount),
    personalAmount: round2(personalAmount),
    internalAmount: round2(internalAmount),
    txCount,
    pendingCount,
    byCategory,
    byRecorder: {
      husband: {
        total: round2(byRecorder.husband.total),
        shared: husbandShared,
        personal: round2(byRecorder.husband.personal),
        count: byRecorder.husband.count,
      },
      wife: {
        total: round2(byRecorder.wife.total),
        shared: wifeShared,
        personal: round2(byRecorder.wife.personal),
        count: byRecorder.wife.count,
      },
    },
    settlement: {
      sharedDiff,
      halfDiff: round2(Math.abs(sharedDiff) / 2),
      morePaidBy: sharedDiff > 0.01 ? 'husband' : sharedDiff < -0.01 ? 'wife' : 'even',
    },
  }

  return jsonResponse(summary)
}
