// GET /api/play/pg/<file>.js: a Playables game script generated through GAME_ENGINE=playables (copied out of the
// playables server's drafts by engines/playables-bridge.ts). Loaded by public/playables/host.html in the sandboxed frame.
import { readGeneratedScript } from '@/lib/server/engines/playables-bridge'

// Generated code: never cached, never sniffed, and inert if opened as a document (it runs only inside the sandboxed
// host page, whose CSP is set in next.config.ts).
const HEADERS = {
  'content-type': 'text/javascript; charset=utf-8',
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'content-security-policy': "sandbox; default-src 'none'",
}

export async function GET(_req: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params
  const code = readGeneratedScript(file)
  if (code === null) return new Response('// not found\n', { status: 404, headers: HEADERS })
  return new Response(code, { headers: HEADERS })
}
