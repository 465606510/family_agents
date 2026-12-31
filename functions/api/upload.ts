import type { UploadResponse } from '../../shared/types'
import { type AuthData, type Env, errorResponse, jsonResponse, textResponse } from '../lib/env'
import { extractTransactionsFromImage, extractTransactionsFromText } from '../lib/gemini'
import { formatShortcutMessage, processExtractedTransactions } from '../lib/ledger'

const MAX_IMAGE_BYTES = 10 * 1024 * 1024 // 10MB

export const onRequestPost: PagesFunction<Env, string, AuthData> = async (context) => {
  const url = new URL(context.request.url)
  const accept = context.request.headers.get('Accept') || ''
  const wantsJson = url.searchParams.get('format') === 'json' || accept.includes('application/json')

  const contentType = context.request.headers.get('Content-Type') || ''
  let extracted = []

  try {
    if (contentType.includes('multipart/form-data')) {
      const formData = await context.request.formData()
      const imageEntry = formData.get('image')
      const textEntry = formData.get('text')

      if (imageEntry && typeof imageEntry !== 'string') {
        const file = imageEntry as File
        if (file.size === 0) {
          return wantsJson
            ? errorResponse('上传的图片文件为空', 400)
            : textResponse('上传失败：图片为空', 400)
        }
        if (file.size > MAX_IMAGE_BYTES) {
          return wantsJson
            ? errorResponse('图片体积过大（超过 10MB），请压缩后重试', 413)
            : textResponse('上传失败：图片超过 10MB', 413)
        }
        const buffer = await file.arrayBuffer()
        extracted = await extractTransactionsFromImage(
          buffer,
          file.type || 'image/jpeg',
          context.env,
        )
      } else if (typeof textEntry === 'string' && textEntry.trim()) {
        extracted = await extractTransactionsFromText(textEntry.trim(), context.env)
      } else {
        return wantsJson
          ? errorResponse('请上传 image 图片文件或 text 文本字段', 400)
          : textResponse('上传失败：未收到图片字段 image', 400)
      }
    } else if (contentType.includes('application/json')) {
      const body = (await context.request.json()) as { text?: string }
      if (!body.text || !body.text.trim()) {
        return errorResponse('缺少 text 字段', 400)
      }
      extracted = await extractTransactionsFromText(body.text.trim(), context.env)
    } else {
      return wantsJson
        ? errorResponse('请使用 multipart/form-data 上传图片', 400)
        : textResponse('上传失败：请使用表单(multipart/form-data)上传 image', 400)
    }

    const items = await processExtractedTransactions(
      context.env.DB,
      extracted,
      context.data.recorder,
    )

    const insertedCount = items.filter((i) => i.action === 'inserted').length
    const warningCount = items.filter((i) => i.action === 'duplicate_warning').length
    const skippedCount = items.filter((i) => i.action === 'skipped').length
    const message = formatShortcutMessage(items)

    if (!wantsJson) {
      return textResponse(message, 200)
    }

    const payload: UploadResponse = {
      ok: true,
      message,
      insertedCount,
      warningCount,
      skippedCount,
      items,
    }
    return jsonResponse(payload, 200)
  } catch (err) {
    const msg = err instanceof Error ? err.message : '识别失败'
    console.error('[Upload Error]', err)
    if (!wantsJson) {
      return textResponse(`记账失败：${msg}`, 500)
    }
    return errorResponse(msg, 500)
  }
}
