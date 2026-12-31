import { type AuthData, type Env, errorResponse, resolveRecorderByToken } from './lib/env'

const PUBLIC_API_PATHS = new Set(['/api/health', '/api/login'])

export const onRequest: PagesFunction<Env, string, AuthData> = async (context) => {
  const url = new URL(context.request.url)

  // 非 /api 请求直接交给静态前端资源
  if (!url.pathname.startsWith('/api/')) {
    return context.next()
  }

  // 处理 CORS 预检
  if (context.request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Authorization, Content-Type, Accept',
      },
    })
  }

  try {
    if (!PUBLIC_API_PATHS.has(url.pathname)) {
      const authHeader = context.request.headers.get('Authorization') || ''
      const match = authHeader.match(/^Bearer\s+(.+)$/i)
      const token = match ? match[1].trim() : ''

      const recorder = resolveRecorderByToken(token, context.env)
      if (!recorder) {
        return errorResponse('未授权或口令无效，请重新验证身份', 401)
      }
      context.data.recorder = recorder
    }

    const response = await context.next()
    return response
  } catch (err) {
    const message = err instanceof Error ? err.message : '服务器内部错误'
    console.error('[API Error]', url.pathname, err)
    return errorResponse(message, 500)
  }
}
