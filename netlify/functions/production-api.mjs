export const config = { path: '/api/*' };

const apiHeaders = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()'
};

function errorResponse(status, error) {
  return Response.json({ error }, { status, headers: apiHeaders });
}

export default async function productionApi(request) {
  const url = new URL(request.url);
  const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
  if (hasBody && request.headers.get('Origin') !== url.origin) {
    return errorResponse(403, 'Origem da solicitação inválida.');
  }

  const upstream = URL.parse(process.env.PRODUCTION_API_ORIGIN || '');
  if (!upstream || upstream.href !== `${upstream.origin}/` || upstream.protocol !== 'https:' || upstream.origin === url.origin) {
    return errorResponse(503, 'Endereço do servidor de produção não configurado.');
  }
  upstream.pathname = url.pathname;
  upstream.search = url.search;

  const headers = new Headers();
  for (const name of ['Content-Type', 'X-Production-Session', 'X-Backup-Timestamp', 'X-Backup-Signature']) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  const sessionCookie = request.headers.get('Cookie')?.match(/(?:^|;\s*)(producao_session=[a-f0-9]{64})(?:;|$)/);
  if (sessionCookie) headers.set('Cookie', sessionCookie[1]);
  if (hasBody) headers.set('Origin', upstream.origin);

  try {
    const response = await fetch(upstream, {
      method: request.method,
      headers,
      redirect: 'manual',
      signal: AbortSignal.timeout(25_000),
      ...(request.body && { body: request.body, duplex: 'half' })
    });
    if (response.status >= 300 && response.status < 400) {
      await response.body?.cancel();
      return errorResponse(502, 'O servidor de produção respondeu com um redirecionamento inesperado.');
    }

    const contentType = response.headers.get('Content-Type') || '';
    const attachment = response.headers.get('Content-Disposition');
    if (!/^application\/json(?:;|$)/i.test(contentType) && !/^attachment\s*;/i.test(attachment || '')) {
      await response.body?.cancel();
      return errorResponse(502, 'O servidor de produção retornou uma resposta inesperada.');
    }

    const resultHeaders = new Headers(apiHeaders);
    for (const name of ['Content-Type', 'Content-Disposition', 'Content-Security-Policy', 'Retry-After']) {
      const value = response.headers.get(name);
      if (value) resultHeaders.set(name, value);
    }
    for (const cookie of response.headers.getSetCookie()) {
      if (cookie.startsWith('producao_session=')) resultHeaders.append('Set-Cookie', cookie);
    }
    return new Response(response.body, { status: response.status, headers: resultHeaders });
  } catch {
    return errorResponse(502, 'Não foi possível conectar ao servidor de produção.');
  }
}
