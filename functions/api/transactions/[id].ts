import {
  CATEGORIES,
  type Category,
  type Ownership,
  type Transaction,
  type UpdateTransactionPayload,
} from '../../../shared/types'
import { type AuthData, type Env, errorResponse, jsonResponse } from '../../lib/env'
import { upsertMerchantRule } from '../../lib/ledger'

const CATEGORY_SET = new Set<string>(CATEGORIES)

function parseId(raw: string | string[] | undefined): number | null {
  if (typeof raw !== 'string') return null
  const id = Number(raw)
  return Number.isInteger(id) && id > 0 ? id : null
}

export const onRequestPatch: PagesFunction<Env, 'id', AuthData> = async (context) => {
  const id = parseId(context.params.id)
  if (!id) return errorResponse('无效的账单 ID', 400)

  const existing = await context.env.DB.prepare('SELECT * FROM transactions WHERE id = ?')
    .bind(id)
    .first<Transaction>()
  if (!existing) return errorResponse('账单记录不存在', 404)

  let body: UpdateTransactionPayload
  try {
    body = (await context.request.json()) as UpdateTransactionPayload
  } catch {
    return errorResponse('请求体格式错误', 400)
  }

  const nextTxDate =
    typeof body.tx_date === 'string' && body.tx_date.trim()
      ? body.tx_date.trim().replace('T', ' ').slice(0, 19)
      : existing.tx_date
  const normalizedDate = nextTxDate.length === 16 ? `${nextTxDate}:00` : nextTxDate

  const nextAmount =
    body.amount !== undefined && Number.isFinite(Number(body.amount)) && Number(body.amount) > 0
      ? Math.round(Math.abs(Number(body.amount)) * 100) / 100
      : existing.amount

  const nextMerchant =
    typeof body.merchant === 'string' && body.merchant.trim()
      ? body.merchant.trim().slice(0, 80)
      : existing.merchant

  const nextCategory: Category =
    body.category && CATEGORY_SET.has(body.category) ? body.category : existing.category

  const nextOwnership: Ownership =
    body.ownership === 'shared' || body.ownership === 'personal' || body.ownership === 'internal'
      ? body.ownership
      : existing.ownership

  const nextRecorder =
    body.recorder === 'husband' || body.recorder === 'wife' ? body.recorder : existing.recorder

  const nextPaymentMethod =
    typeof body.payment_method === 'string' && body.payment_method.trim()
      ? body.payment_method.trim().slice(0, 20)
      : existing.payment_method

  const nextStatus =
    body.status === 'pending' ||
    body.status === 'confirmed' ||
    body.status === 'duplicate_warning'
      ? body.status
      : 'confirmed'

  const nextNote = typeof body.note === 'string' ? body.note.trim().slice(0, 120) : existing.note

  await context.env.DB.prepare(
    `UPDATE transactions
     SET tx_date = ?, amount = ?, merchant = ?, category = ?, ownership = ?,
         recorder = ?, payment_method = ?, status = ?, note = ?
     WHERE id = ?`,
  )
    .bind(
      normalizedDate,
      nextAmount,
      nextMerchant,
      nextCategory,
      nextOwnership,
      nextRecorder,
      nextPaymentMethod,
      nextStatus,
      nextNote,
      id,
    )
    .run()

  if (body.save_rule && nextOwnership !== 'internal') {
    const keyword = (body.rule_keyword || nextMerchant).trim()
    await upsertMerchantRule(context.env.DB, keyword, nextCategory, nextOwnership)
  }

  const updated = await context.env.DB.prepare('SELECT * FROM transactions WHERE id = ?')
    .bind(id)
    .first<Transaction>()

  return jsonResponse({ ok: true, transaction: updated })
}

export const onRequestDelete: PagesFunction<Env, 'id', AuthData> = async (context) => {
  const id = parseId(context.params.id)
  if (!id) return errorResponse('无效的账单 ID', 400)

  const res = await context.env.DB.prepare('DELETE FROM transactions WHERE id = ?').bind(id).run()
  if ((res.meta.changes ?? 0) === 0) {
    return errorResponse('账单记录不存在', 404)
  }
  return jsonResponse({ ok: true, deletedId: id })
}
