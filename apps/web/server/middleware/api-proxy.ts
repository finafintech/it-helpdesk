import { defineEventHandler, proxyRequest } from 'h3';

// The browser calls /api/** on the web origin. This server-side proxy adds the
// shared API key, so the key is never included in the client bundle or requests.
export default defineEventHandler((event) => {
  if (!event.path.startsWith('/api/')) return;

  const target = process.env.NUXT_API_PROXY_TARGET || 'http://127.0.0.1:3001';
  const apiKey = process.env.API_HEADER_KEY;
  if (apiKey) event.node.req.headers['x-api-key'] = apiKey;

  return proxyRequest(event, `${target}${event.path}`);
});
