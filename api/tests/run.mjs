#!/usr/bin/env node
/**
 * Integration tests for every API endpoint, against a real local Worker
 * (`wrangler dev`) with its own throwaway database. Nothing touches production.
 *
 *   node api/tests/run.mjs            (from the repo root, after `npm ci`)
 *
 * It starts a stand-in for the email provider, applies the migrations to a
 * fresh local D1, creates a super admin, runs api/tests/suite.mjs, then stops.
 */
import { spawn, execFileSync } from 'node:child_process'
import { createHmac, pbkdf2Sync, randomBytes } from 'node:crypto'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import http from 'node:http'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const API_DIR = join(dirname(fileURLToPath(import.meta.url)), '..')
const PORT = Number(process.env.TEST_PORT ?? 8790)
const MAIL_PORT = Number(process.env.TEST_MAIL_PORT ?? 9922)
const PEPPER = 'test-pepper-' + randomBytes(8).toString('hex')
const SUPER = { email: 'super@arys.test', password: 'Super-Test-Pass-1' }

const state = mkdtempSync(join(tmpdir(), 'arys-test-'))
const envFile = join(state, 'test.env')
writeFileSync(
  envFile,
  [
    `PASSWORD_PEPPER=${PEPPER}`,
    `SUPER_ADMIN_EMAILS=${SUPER.email}`,
    'IP_SALT=test-salt',
    'BREVO_API_KEY=test-key',
    'EMAIL_FROM=ARYS <arys.test@example.com>',
    `BREVO_API_URL=http://127.0.0.1:${MAIL_PORT}/`,
    'EMAIL_DAILY_CAP=60',
  ].join('\n'),
)

// stand-in for Brevo: records every email so tests can read the codes
const mails = []
const mailServer = http
  .createServer((req, res) => {
    let body = ''
    req.on('data', (c) => (body += c)).on('end', () => {
      try {
        mails.push({ key: req.headers['api-key'], body: JSON.parse(body) })
      } catch {
        /* ignore */
      }
      res.writeHead(201, { 'content-type': 'application/json' }).end('{"messageId":"test"}')
    })
  })
  .listen(MAIL_PORT, '127.0.0.1')

const env = { ...process.env, WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true', CI: '1', NO_PROXY: '127.0.0.1,localhost' }
const wrangler = (args) => execFileSync('npx', ['wrangler', ...args], { cwd: API_DIR, env, stdio: ['ignore', 'pipe', 'pipe'] }).toString()

function hashPassword(password) {
  const b64 = (b) => b.toString('base64').replace(/=+$/, '')
  const salt = randomBytes(16)
  const input = createHmac('sha256', PEPPER).update(password).digest()
  return `pbkdf2-sha256$10000$${b64(salt)}$${b64(pbkdf2Sync(input, salt, 10000, 32, 'sha256'))}`
}

let dev
async function main() {
  console.log('• migrating a fresh local database')
  wrangler(['d1', 'migrations', 'apply', 'arys-db', '--local', '--persist-to', state])
  wrangler([
    'd1', 'execute', 'arys-db', '--local', '--persist-to', state, '--command',
    `INSERT INTO users (email, name, password_hash, is_admin, can_manage_events, can_manage_tents, can_view_members, can_manage_admins, email_verified, source) VALUES ('${SUPER.email}', 'Super Test', '${hashPassword(SUPER.password)}', 1, 1, 1, 1, 1, 1, 'admin')`,
  ])

  console.log('• starting the API (wrangler dev)')
  // own process group, so stopping it also stops the Worker runtime it launches
  dev = spawn('npx', ['wrangler', 'dev', '--port', String(PORT), '--ip', '127.0.0.1', '--persist-to', state, '--env-file', envFile], { cwd: API_DIR, env, stdio: ['ignore', 'pipe', 'pipe'], detached: true })
  let log = ''
  dev.stdout.on('data', (d) => (log += d))
  dev.stderr.on('data', (d) => (log += d))
  const base = `http://127.0.0.1:${PORT}`
  for (let i = 0; ; i++) {
    try {
      if ((await fetch(`${base}/api/health`)).ok) break
    } catch {
      /* not yet */
    }
    if (i > 240 || dev.exitCode !== null) throw new Error(`API didn't start:\n${log.slice(-3000)}`)
    await new Promise((r) => setTimeout(r, 1000))
  }

  const { run } = await import('./suite.mjs')
  const failures = await run({ base, superUser: SUPER, mails })
  return failures
}

let failures = 1
try {
  failures = await main()
} catch (e) {
  console.error(e)
} finally {
  if (dev?.pid) {
    try {
      process.kill(-dev.pid, 'SIGTERM')
    } catch {
      /* already gone */
    }
  }
  mailServer.close()
  rmSync(state, { recursive: true, force: true })
}
process.exit(failures ? 1 : 0)
