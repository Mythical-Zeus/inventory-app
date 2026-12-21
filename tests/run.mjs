#!/usr/bin/env node
/**
 * Test runner. Needs Node 22+ and Playwright with Chromium (`npm i -g playwright && npx playwright install chromium`).
 *
 *   npm test                  unit snapshots, then every browser suite (about 25 minutes)
 *   npm test -- unit          unit snapshots only (seconds)
 *   npm test -- bd bd2 sweep  just these browser suites
 *   npm test -- --long        also the random-tapping run (monkey) and the zoomed overflow sweep
 *   npm test -- --no-build    reuse the last build in dist/
 *   npm test -- unit --update accept new unit output as the expected output (read the diff first!)
 *
 * Browser suites drive the built app in Chromium (served by `vite preview` on port 4173). Each one prints what it
 * saw and ends with an `errors: [...]` line; a suite fails if any `errors:` line is not empty, it exits non-zero,
 * or it runs past 400 s. The printed lines are kept in tests/.work/logs/ for reading. Unit tests print values from
 * src/lib and are compared with the matching *.expected.txt.
 */
import { spawn, spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..')
const work = join(here, '.work')
const args = process.argv.slice(2)
const flags = new Set(args.filter((a) => a.startsWith('--')))
const names = args.filter((a) => !a.startsWith('--'))

/** In order. A few use files an earlier one saved, so name both when running them alone: bp3 and bq4 need bp; mc2 needs xl and r1. */
const E2E = ['test', 'count', 'data', 'labels', 'b1', 'b2', 'bb', 'fp', 'ed', 'ee', 'ef', 'eg', 'eh1', 'eh2', 'ei', 'ej', 'ek', 'el', 'em', 'en', 'eo', 'sweep', 'xl', 'r1', 'r2', 'hist', 'mc', 'mc2', 'vend', 'bp', 'bp2', 'bp3', 'bq', 'bq2', 'bq3', 'bq4', 'bq5', 'br', 'br2', 'bd', 'bd2', 'bd3', 'bs', 'rt-drive', 'rt-drive2', 'rt-drive3', 'rt-drive-cols', 'bt', 'bu', 'bv', 'bw', 'bx', 'by', 'bz', 'ca', 'cb', 'cc', 'cd', 'ce', 'cf']
const LONG = { monkey: ['23', '400'], sweepz: [], 'monkey-drive': ['31', '400'] }

const wantUnit = !names.length || names.includes('unit')
const wantE2e = names.filter((n) => n !== 'unit')
const e2e = names.length ? wantE2e : [...E2E, ...(flags.has('--long') ? Object.keys(LONG) : [])]
for (const n of e2e) if (!existsSync(join(here, 'e2e', n + '.cjs'))) { console.error(`No suite called "${n}".`); process.exit(2) }

const failed = []
rmSync(work, { recursive: true, force: true })
mkdirSync(join(work, 'logs'), { recursive: true })

if (wantUnit) {
  mkdirSync(join(work, 'unit'), { recursive: true })
  for (const f of readdirSync(join(here, 'unit')).filter((f) => f.endsWith('.ts')).sort()) {
    const name = f.replace(/\.ts$/, '')
    const out = join(work, 'unit', name + '.cjs')
    const b = spawnSync('npx', ['rolldown', join(here, 'unit', f), '--platform', 'node', '--format', 'cjs', '-o', out, '--log-level', 'warn'], { cwd: root, encoding: 'utf8' })
    if (b.status !== 0) { console.log(`unit ${name}: FAILED to bundle\n${b.stderr}`); failed.push('unit ' + name); continue }
    const r = spawnSync(process.execPath, [out], { encoding: 'utf8' })
    const got = r.stdout + (r.stderr ? '\n[stderr]\n' + r.stderr : '')
    const expFile = join(here, 'unit', name + '.expected.txt')
    if (flags.has('--update') || !existsSync(expFile)) { writeFileSync(expFile, got); console.log(`unit ${name}: expected output written`); continue }
    const exp = readFileSync(expFile, 'utf8')
    if (got === exp) { console.log(`unit ${name}: ok`); continue }
    const a = exp.split('\n'), g = got.split('\n')
    const i = a.findIndex((l, k) => l !== g[k])
    console.log(`unit ${name}: CHANGED at line ${i + 1}\n  expected: ${a[i]}\n  got:      ${g[i]}`)
    failed.push('unit ' + name)
  }
}

if (e2e.length) {
  cpSync(join(here, 'fixtures'), work, { recursive: true })
  if (!flags.has('--no-build')) {
    console.log('building…')
    const b = spawnSync('npm', ['run', 'build'], { cwd: root, encoding: 'utf8' })
    if (b.status !== 0) { console.log(b.stdout.slice(-3000), b.stderr.slice(-3000)); process.exit(1) }
  }
  const server = spawn('npx', ['vite', 'preview', '--port', '4173', '--strictPort'], { cwd: root, stdio: 'ignore', detached: true })
  const stop = () => { try { process.kill(-server.pid) } catch { /* already gone */ } }
  process.on('exit', stop)
  process.on('SIGINT', () => process.exit(130))
  let up = false
  for (let i = 0; i < 60 && !up; i++) {
    await new Promise((r) => setTimeout(r, 500))
    up = await fetch('http://localhost:4173/inventory-app/').then((r) => r.ok, () => false)
  }
  if (!up) { console.error('vite preview did not start on port 4173 (is something else using it?)'); process.exit(1) }

  for (const n of e2e) {
    const t0 = Date.now()
    const r = spawnSync(process.execPath, [join(here, 'e2e', n + '.cjs'), ...(LONG[n] ?? [])], { cwd: work, encoding: 'utf8', timeout: 400_000 })
    const out = (r.stdout ?? '') + (r.stderr ? '\n[stderr]\n' + r.stderr : '')
    writeFileSync(join(work, 'logs', n + '.log'), out)
    const errLines = out.split('\n').filter((l) => /errors:/.test(l))
    const bad = errLines.filter((l) => !/errors:\s*(\[\]|"\[\]")\s*$/.test(l))
    const why = r.error?.code === 'ETIMEDOUT' ? 'timed out' : r.status !== 0 ? `exited ${r.status}` : !errLines.length ? 'no errors: line' : bad.length ? bad[0].trim().slice(0, 300) : ''
    console.log(`${n}: ${why ? 'FAILED: ' + why : 'ok'} (${Math.round((Date.now() - t0) / 1000)} s)`)
    if (why) failed.push(n)
  }
  stop()
}

console.log(failed.length ? `\n${failed.length} failed: ${failed.join(', ')} (logs in tests/.work/logs/)` : '\nall passed')
process.exit(failed.length ? 1 : 0)
