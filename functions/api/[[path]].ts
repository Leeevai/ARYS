/**
 * Cloudflare Pages Function: every /api/* request on the website is handed to the
 * Rust API Worker ("arys") through a service binding. Same origin for the browser,
 * so cookies stay first-party and no CORS is needed. The Worker itself has no
 * public URL.
 */
interface Env {
  API: { fetch: (request: Request) => Promise<Response> }
}

export const onRequest = ({ request, env }: { request: Request; env: Env }) => env.API.fetch(request)
