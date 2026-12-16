import { spawn } from 'child_process'
import fs from 'fs'
import os from 'os'
import path from 'path'
import type { DetectAgyResult, QuotaProviderSnapshot } from '../../shared/types'
import { parseCodexRateLimitsResult } from '../../shared/codexParser'

export const CODEX_PROBE_ARGS: readonly string[] = [
  '-c',
  'approval_policy=never',
  '-c',
  'features.plugins=false',
  'app-server'
]

const CODEX_RPC_TIMEOUT_MS = 20000

function isExistingFile(filePath: string): boolean {
  try {
    return fs.statSync(filePath).isFile()
  } catch {
    return false
  }
}

export function detectCodexExecutable(customPath?: string): DetectAgyResult {
  if (customPath && customPath.trim()) {
    const candidate = customPath.trim()
    try {
      const stat = fs.statSync(candidate)
      if (stat.isDirectory()) {
        return {
          found: false,
          path: candidate,
          error: '指定的路径是一个文件夹而非可执行文件，请指向具体的 codex 可执行文件（或留空自动检测）'
        }
      }
      if (stat.isFile()) {
        return { found: true, path: candidate, error: null }
      }
    } catch {
      return {
        found: false,
        path: candidate,
        error: `指定的 codex 路径不存在：${candidate}，请检查路径或留空自动检测`
      }
    }
    return {
      found: false,
      path: candidate,
      error: '指定的 codex 路径无效，请确认指向有效的可执行文件'
    }
  }

  const pathEnv = process.env.PATH || ''
  const pathSep = process.platform === 'win32' ? ';' : ':'
  const exeNames = process.platform === 'win32' ? ['codex.exe', 'codex.cmd'] : ['codex']

  for (const dir of pathEnv.split(pathSep)) {
    if (!dir) continue
    for (const exeName of exeNames) {
      const fullPath = path.join(dir, exeName)
      if (isExistingFile(fullPath)) {
        return { found: true, path: fullPath, error: null }
      }
    }
  }

  const home = os.homedir()
  const fallbackCandidates =
    process.platform === 'win32'
      ? [
          path.join(process.env.APPDATA || path.join(home, 'AppData', 'Roaming'), 'npm', 'codex.cmd'),
          path.join(home, '.codex', 'bin', 'codex.exe')
        ]
      : ['/usr/local/bin/codex', '/opt/homebrew/bin/codex', path.join(home, '.local', 'bin', 'codex')]

  for (const candidate of fallbackCandidates) {
    if (isExistingFile(candidate)) {
      return { found: true, path: candidate, error: null }
    }
  }

  return {
    found: false,
    path: null,
    error: '未检测到本机安装的 Codex CLI (codex)，请先安装或在系统设置中手动指定路径'
  }
}

interface SpawnSpec {
  command: string
  args: string[]
  env: NodeJS.ProcessEnv
}

/**
 * On Windows, npm global shims (`codex.cmd`) spawn `cmd.exe` which can flash a console window.
 * Resolve the underlying `@openai/codex/bin/codex.js` + `node.exe` directly when available so
 * `windowsHide: true` stays 100% silent with zero shell wrapper.
 */
function resolveCodexSpawnSpec(executablePath: string): SpawnSpec {
  const baseEnv: NodeJS.ProcessEnv = { ...process.env }

  if (process.platform === 'win32' && /\.cmd$/i.test(executablePath)) {
    const dir = path.dirname(executablePath)
    const jsEntry = path.join(dir, 'node_modules', '@openai', 'codex', 'bin', 'codex.js')
    if (isExistingFile(jsEntry)) {
      const siblingNode = path.join(dir, 'node.exe')
      if (isExistingFile(siblingNode)) {
        return {
          command: siblingNode,
          args: [jsEntry, ...CODEX_PROBE_ARGS],
          env: baseEnv
        }
      }
      // Fallback to Electron's embedded Node runtime (requires ELECTRON_RUN_AS_NODE=1)
      return {
        command: process.execPath,
        args: [jsEntry, ...CODEX_PROBE_ARGS],
        env: { ...baseEnv, ELECTRON_RUN_AS_NODE: '1' }
      }
    }
  }

  if (/\.js$/i.test(executablePath)) {
    return {
      command: process.execPath,
      args: [executablePath, ...CODEX_PROBE_ARGS],
      env: { ...baseEnv, ELECTRON_RUN_AS_NODE: '1' }
    }
  }

  return {
    command: executablePath,
    args: [...CODEX_PROBE_ARGS],
    env: baseEnv
  }
}

interface JsonRpcResponse {
  id?: number
  result?: unknown
  error?: { code?: number; message?: string }
}

/**
 * Queries official `codex app-server` over stdio JSON-RPC (`account/rateLimits/read`).
 * Zero OAuth token reading, zero direct HTTP calls, zero token consumption.
 */
export function probeCodexRateLimitsViaRpc(executablePath: string): Promise<QuotaProviderSnapshot> {
  return new Promise((resolve, reject) => {
    const spec = resolveCodexSpawnSpec(executablePath)
    const useShell = process.platform === 'win32' && /\.(cmd|bat)$/i.test(spec.command)

    const child = spawn(spec.command, spec.args, {
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
      shell: useShell,
      env: spec.env
    })

    let settled = false
    let stdoutBuffer = ''
    let stderrText = ''

    const cleanup = (killChild: boolean): void => {
      clearTimeout(timer)
      if (killChild && !child.killed) {
        try {
          child.kill()
        } catch {
          // Ignore kill failures on already-exited process
        }
      }
    }

    const finishOk = (result: unknown): void => {
      if (settled) return
      settled = true
      cleanup(true)
      try {
        resolve(parseCodexRateLimitsResult(result))
      } catch (err) {
        reject(err)
      }
    }

    const finishErr = (message: string): void => {
      if (settled) return
      settled = true
      cleanup(true)
      reject(new Error(message))
    }

    const timer = setTimeout(() => {
      finishErr('调用 codex app-server 查询额度超时（20秒），请检查网络或确认已登录 Codex CLI')
    }, CODEX_RPC_TIMEOUT_MS)

    child.on('error', (error) => {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        finishErr('未找到 codex 可执行文件，请确认已安装 Codex CLI 或在系统设置中指定正确路径')
        return
      }
      finishErr(`启动 codex app-server 失败: ${error.message}`)
    })

    child.stdin.on('error', () => {
      // Handled via close/error
    })

    child.stderr.on('data', (chunk: Buffer) => {
      stderrText += chunk.toString()
      if (stderrText.length > 4000) {
        stderrText = stderrText.slice(-4000)
      }
    })

    child.stdout.on('data', (chunk: Buffer) => {
      stdoutBuffer += chunk.toString()
      let newlineIdx: number
      while ((newlineIdx = stdoutBuffer.indexOf('\n')) !== -1) {
        const line = stdoutBuffer.slice(0, newlineIdx).trim()
        stdoutBuffer = stdoutBuffer.slice(newlineIdx + 1)
        if (!line) continue
        try {
          const msg = JSON.parse(line) as JsonRpcResponse
          if (msg.id === 1) {
            if (msg.error) {
              finishErr(`Codex RPC 初始化失败: ${msg.error.message || '未知错误'}`)
              return
            }
            child.stdin.write(
              `${JSON.stringify({ jsonrpc: '2.0', method: 'initialized', params: {} })}\n`
            )
            child.stdin.write(
              `${JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'account/rateLimits/read', params: {} })}\n`
            )
            continue
          }
          if (msg.id === 2) {
            if (msg.error) {
              const rawMsg = msg.error.message || '未知错误'
              if (/auth|login|sign.?in|unauthenticated|api.?key/i.test(rawMsg)) {
                finishErr(`Codex 未登录或当前为 API Key 模式（请先运行 codex login 登录 ChatGPT 账号）: ${rawMsg}`)
                return
              }
              finishErr(`Codex 配额读取失败: ${rawMsg}`)
              return
            }
            finishOk(msg.result)
            return
          }
        } catch {
          // Ignore non-JSON diagnostic lines on stdout
        }
      }
    })

    child.on('close', (code) => {
      if (settled) return
      const detail = stderrText.trim()
      finishErr(
        detail
          ? `codex app-server 提前退出 (code ${code ?? 'null'}): ${detail.slice(0, 180)}`
          : `codex app-server 提前退出 (code ${code ?? 'null'})，请确认已安装并登录官方 Codex CLI`
      )
    })

    try {
      child.stdin.write(
        `${JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'initialize',
          params: { clientInfo: { name: 'agy-desk', version: '0.1.0' } }
        })}\n`
      )
    } catch (error) {
      finishErr(`向 codex app-server 发送初始化消息失败: ${(error as Error).message}`)
    }
  })
}
