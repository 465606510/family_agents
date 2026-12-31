import {
  CATEGORIES,
  type Category,
  type ManualCreatePayload,
  type ManualCreateResponse,
  type Ownership,
  type Recorder,
  type Transaction,
  type TransactionsListResponse,
} from '../../shared/types'
import {
  type AuthData,
  type Env,
  errorResponse,
  getBeijingMonthString,
  getBeijingNowString,
  jsonResponse,
} from '../lib/env'
import { checkDuplicate, computeDedupHash, upsertMerchantRule } from '../lib/ledger'

const CATEGORY_SET = new Set<string>(CATEGORIES)

export const onRequestGet: PagesFunction<Env, string, AuthData> = async (context) => {
  const url = new URL(context.request.url)
  const month = url.searchParams.get('month') || getBeijingMonthString()
  const status = url.searchParams.get('status') || 'all'
  const ownership = url.searchParams.get('ownership') || 'all'
  const recorder = url.searchParams.get('recorder') || 'all'

  const conditions: string[] = ['substr(tx_date, 1, 7) = ?']
  const params: unknown[] = [month]

  if (status === 'review') {
    conditions.push("status IN ('pending', 'duplicate_warning')")
  } else if (status === 'pending' || status === 'confirmed' || status === 'duplicate_warning') {
    conditions.push('status = ?')
    params.push(status)
  }

  if (ownership === 'shared' || ownership === 'personal' || ownership === 'internal') {
    conditions.push('ownership = ?')
    params.push(ownership)
  }

  if (recorder === 'husband' || recorder === 'wife') {
    conditions.push('recorder = ?')
    params.push(recorder)
  }

  const sql = `SELECT * FROM transactions WHERE ${conditions.join(' AND ')} ORDER BY tx_date DESC, id DESC LIMIT 500`
  const listRes = await context.env.DB.prepare(sql).bind(...params).all<Transaction>()

  const pendingRes = await context.env.DB.prepare(
    `SELECT COUNT(*) AS cnt FROM transactions
     WHERE substr(tx_date, 1, 7) = ? AND status IN ('pending', 'duplicate_warning')`,
  )
    .bind(month)
    .first<{ cnt: number }>()

  const payload: TransactionsListResponse = {
    transactions: listRes.results ?? [],
    pendingCount: pendingRes?.cnt ?? 0,
  }
  return jsonResponse(payload)
}

export const onRequestPost: PagesFunction<Env, string, AuthData> = async (context) => {
  let body: ManualCreatePayload
  try {
    body = (await context.request.json()) as ManualCreatePayload
  } catch {
    return errorResponse('请求体格式错误', 400)
  }

  const amount = Math.round(Math.abs(Number(body.amount)) * 100) / 100
  if (!Number.isFinite(amount) || amount <= 0) {
    return errorResponse('请输入有效的消费金额', 400)
  }

  const merchant = typeof body.merchant === 'string' ? body.merchant.trim() : ''
  if (!merchant) {
    return errorResponse('请输入商户名或消费项目', 400)
  }

  const category: Category = CATEGORY_SET.has(body.category) ? body.category : '其他'
  const ownership: Ownership =
    body.ownership === 'shared' || body.ownership === 'personal' || body.ownership === 'internal'
      ? body.ownership
      : 'shared'
  const recorder: Recorder =
    body.recorder === 'husband' || body.recorder === 'wife' ? body.recorder : context.data.recorder
  const txDate =
    typeof body.tx_date === 'string' && body.tx_date.trim()
      ? body.tx_date.trim().replace('T', ' ').slice(0, 19)
      : getBeijingNowString()
  const normalizedDate = txDate.length === 16 ? `${txDate}:00` : txDate
  const paymentMethod =
    typeof body.payment_method === 'string' && body.payment_method.trim()
      ? body.payment_method.trim().slice(0, 20)
      : '未知'
  const note = typeof body.note === 'string' ? body.note.trim().slice(0, 120) : ''

  // 手动录入前置查重：同天同金额时提醒用户二次确认（除非 force=true）
  if (!body.force) {
    const dup = await checkDuplicate(
      context.env.DB,
      { tx_date: normalizedDate, amount, merchant },
      recorder,
    )
    if (dup.kind !== 'none' && dup.matches.length > 0) {
      const resp: ManualCreateResponse = {
        ok: true,
        needsConfirmation: true,
        duplicates: dup.matches,
      }
      return jsonResponse(resp, 200)
    }
  }

  const dedupHash = computeDedupHash({ tx_date: normalizedDate, amount, merchant })
  const insertRes = await context.env.DB.prepare(
    `INSERT INTO transactions
     (tx_date, amount, merchant, category, ownership, recorder, payment_method, status, dedup_hash, note)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'confirmed', ?, ?)`,
  )
    .bind(
      normalizedDate,
      amount,
      merchant.slice(0, 80),
      category,
      ownership,
      recorder,
      paymentMethod,
      dedupHash,
      note,
    )
    .run()

  if (body.save_rule && ownership !== 'internal') {
    await upsertMerchantRule(context.env.DB, merchant, category, ownership)
  }

  const saved = await context.env.DB.prepare('SELECT * FROM transactions WHERE id = ?')
    .bind(insertRes.meta.last_row_id)
    .first<Transaction>()

  const resp: ManualCreateResponse = {
    ok: true,
    transaction: saved ?? undefined,
  }
  return jsonResponse(resp, 201)
}
