import { RECORDER_LABELS, type Recorder } from '../../shared/types'
import { type Env, errorResponse, jsonResponse, resolveRecorderByToken } from '../lib/env'

interface LoginRequestBody {
  role?: Recorder
  passcode?: string
  token?: string
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  let body: LoginRequestBody
  try {
    body = (await context.request.json()) as LoginRequestBody
  } catch {
    return errorResponse('请求体必须是有效的 JSON', 400)
  }

  // 方式 1：直接用个人专属 Token 登录（如专属链接或快捷指令 Token）
  if (typeof body.token === 'string' && body.token.trim()) {
    const recorder = resolveRecorderByToken(body.token, context.env)
    if (!recorder) {
      return errorResponse('专属 Token 无效，请检查是否输入正确', 401)
    }
    return jsonResponse({
      ok: true,
      token: body.token.trim(),
      recorder,
      label: RECORDER_LABELS[recorder],
    })
  }

  // 方式 2：网页端选择“老公 / 媳妇” + 输入家庭口令（或输入本人 Token）
  const role = body.role
  const passcode = typeof body.passcode === 'string' ? body.passcode.trim() : ''

  if (role !== 'husband' && role !== 'wife') {
    return errorResponse('请选择身份（老公或媳妇）', 400)
  }
  if (!passcode) {
    return errorResponse('请输入家庭口令', 400)
  }

  const roleToken = role === 'husband' ? context.env.HUSBAND_TOKEN?.trim() : context.env.WIFE_TOKEN?.trim()
  if (!roleToken) {
    return errorResponse(`服务端尚未配置 ${role === 'husband' ? 'HUSBAND_TOKEN' : 'WIFE_TOKEN'}`, 500)
  }

  const familyPasscode = context.env.FAMILY_PASSCODE?.trim()
  const isFamilyMatch = Boolean(familyPasscode && passcode === familyPasscode)
  const isTokenMatch = passcode === roleToken

  if (!isFamilyMatch && !isTokenMatch) {
    return errorResponse('家庭口令不正确，请重试', 401)
  }

  return jsonResponse({
    ok: true,
    token: roleToken,
    recorder: role,
    label: RECORDER_LABELS[role],
  })
}
