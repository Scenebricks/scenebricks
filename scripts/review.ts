import { posix } from 'node:path'
import { parseSync } from 'vite'

const credentials = [
  /\bgh[pousr]_[a-zA-Z0-9]{35,}/,
  /\bgithub_pat_[a-zA-Z0-9_]{40,}/,
  /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/,
  /\bnpm_[a-zA-Z0-9]{32,}/,
  /\bsk-(?:proj-|svcacct-)?[a-zA-Z0-9_-]{30,}/,
  /\bAIza[A-Za-z0-9_-]{35}\b/,
  /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----/,
  /\b(?:password|token|api[_-]?key|secret)\s*[:=]\s*["'][a-z0-9/+._=-]{24,}["']/i,
]

export function inspectText(path: string, text: string) {
  if (credentials.some((re) => re.test(text)))
    throw Error(path + ': possible credential, remove and rotate before sharing')
  if (/[\0\u202a-\u202e\u2066-\u2069]/.test(text))
    throw Error(path + ': binary content or hidden direction override')
  if (path.startsWith('.github/workflows/') && /(?:^|\s)pull_request_target\b/m.test(text))
    throw Error(path + ': privileged pull request trigger disallowed')
}

const restricted = new Set([
  'fetch',
  'XMLHttpRequest',
  'WebSocket',
  'WebTransport',
  'EventSource',
  'sendBeacon',
  'RTCPeerConnection',
  'Worker',
  'SharedWorker',
  'serviceWorker',
  'importScripts',
  'eval',
  'Function',
  'require',
  'process',
  'Bun',
  'Deno',
  'globalThis',
  'WebAssembly',
  'atob',
  'fromCharCode',
  'innerHTML',
  'outerHTML',
  'insertAdjacentHTML',
  '__proto__',
  'localStorage',
  'sessionStorage',
  'indexedDB',
  'cookie',
  'clipboard',
  'getUserMedia',
  'postMessage',
  'requestStorageAccess',
  'sendMessage',
  'BroadcastChannel',
])

/** Review the parsed syntax tree without importing a contributor's code. This
 * flags common sensitive operations. It cannot prove arbitrary code is safe. */
export function inspectSource(path: string, text: string) {
  const parsed = parseSync(path, text)
  if (parsed.errors.length) throw Error(path + ': syntax error')
  const community = path.startsWith('modules/') || path.startsWith('templates/module/')
  const testing = path.endsWith('.test.ts')
  const demo = path.endsWith('/demo.ts') || path.includes('/demo/')
  const safeImports = /^(?:three(?:\/[a-zA-Z0-9._/-]+)?|@dimforge\/rapier3d-compat)$/
  if (community) {
    const requests = [
      ...parsed.module.staticImports.map((entry) => entry.moduleRequest.value),
      ...parsed.module.staticExports.flatMap((line) =>
        line.entries.flatMap((e) => (e.moduleRequest ? [e.moduleRequest.value] : [])),
      ),
    ]
    for (const specifier of requests) {
      if (testing && specifier === 'vitest') continue
      if (safeImports.test(specifier) && !specifier.includes('..')) continue
      if (/^\.\.?\/[A-Za-z0-9_./-]+$/.test(specifier)) {
        const origin = path.startsWith('templates/') ? 'modules/utility/sample-spin/demo.ts' : path
        const target = posix.join(posix.dirname(origin), specifier)
        if (
          target.startsWith('modules/') ||
          target.startsWith('packages/core/') ||
          (demo && target.startsWith('apps/playground/'))
        )
          continue
      }
      throw Error(path + ': unreviewed import. Use local module files, declared peers or demo helpers')
    }
  }
  function report(node: Record<string, unknown>, reason: string): never {
    const line = text.slice(0, Number(node.start)).split('\n').length
    throw Error(path + ':' + line + ' ' + reason + ' requires maintainer review')
  }
  function inspect(value: unknown) {
    if (!value || typeof value !== 'object') return
    const node = value as Record<string, unknown>
    if (node.type === 'ImportExpression' || node.type === 'TSImportEqualsDeclaration')
      report(node, 'Dynamic import or require')
    if (node.type === 'Identifier' || node.type === 'Literal' || node.type === 'TemplateElement') {
      const token =
        node.type === 'Identifier'
          ? node.name
          : node.type === 'TemplateElement'
            ? (node.value as { cooked?: string })?.cooked
            : node.value
      if (typeof token === 'string') {
        if (restricted.has(token) && !(token === 'postMessage' && path === 'apps/playground/host.ts'))
          report(node, 'Sensitive API ' + token)
        if (
          /^(?:(?:https?|wss?|data|javascript|file):|\/\/)/i.test(token.trim()) ||
          /[a-z0-9+/]{1536}/i.test(token)
        )
          report(node, 'External URL or embedded payload')
      }
    }
    if (node.type === 'MemberExpression') {
      const prop = node.property as { name?: string; value?: string }
      const name = prop.name ?? prop.value
      if (name === 'constructor' || (community && name === 'glob'))
        report(node, 'Dynamic code or file discovery')
    }
    if (node.type === 'CallExpression') {
      const callee = node.callee as { name?: string; property?: { name?: string; value?: string } }
      const name = callee.name ?? callee.property?.name ?? callee.property?.value
      const arg = (node.arguments as { type?: string; value?: string }[])?.[0]
      if ((name === 'setTimeout' || name === 'setInterval') && arg?.type === 'Literal')
        report(node, 'String timer')
      if (
        name === 'createElement' &&
        (!arg?.value ||
          /^(script|iframe|link|object|embed|img|video|audio|form|meta|style)$/i.test(arg.value))
      )
        report(node, 'Dynamic document element')
    }
    for (const child of Object.values(node)) inspect(child)
  }
  inspect(parsed.program)
}

export function inspectAsset(path: string, data: Buffer) {
  const ext = posix.extname(path)
  const signatures: Record<string, string> = {
    '.jpg': 'ffd8ff',
    '.png': '89504e470d0a1a0a',
    '.webp': '52494646',
    '.wav': '52494646',
    '.woff2': '774f4632',
    '.ogg': '4f676753',
    '.ktx2': 'ab4b5458203230bb0d0a1a0a',
    '.glb': '676c5446',
  }
  const magic = signatures[ext]
  if (!magic || !data.subarray(0, magic.length / 2).equals(Buffer.from(magic, 'hex')))
    throw Error(path + ': unexpected asset format')
  if (
    (ext === '.webp' || ext === '.wav') &&
    data.subarray(8, 12).toString() !== (ext === '.webp' ? 'WEBP' : 'WAVE')
  )
    throw Error(path + ': malformed media header')
  if (ext === '.glb') {
    if (
      data.length < 20 ||
      data.readUInt32LE(4) !== 2 ||
      data.readUInt32LE(8) !== data.length ||
      data.subarray(16, 20).toString() !== 'JSON'
    )
      throw Error(path + ': malformed GLB')
    const metadata = JSON.parse(data.subarray(20, 20 + data.readUInt32LE(12)).toString('utf8'))
    if (/"(?:uri|url)"\s*:/i.test(JSON.stringify(metadata)))
      throw Error(path + ': embed GLB buffers and images in binary chunks')
  }
}
