// Every browser test, on its own copy of the site, a few at a time. npm run test:browser
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { startSite } from '../../server/dev.mjs'

const AT_ONCE = +process.env.AT_ONCE || 4, LIMIT_MS = 170000, here = new URL('./', import.meta.url), only = process.argv.slice(2)
const JOBS = [
  ['shop.cjs', 'loop'], ['careful.cjs'], ['lost.cjs'], ['shop.cjs', 'demo'], ['shop.cjs', 'hear'], ['shop.cjs', 'list'], ['shop.cjs', 'top'], ['slow.cjs'], ['shop.cjs', 'static'], ['shop.cjs', 'signal'], ['shop.cjs', 'keys'], ['shop.cjs', 'typing'], ['shop.cjs', 'sizes', '320,768'], ['shop.cjs', 'sizes', '390,1440'], ['shop.cjs', 'sizes', '1024'],
  ['powers.cjs', 'safety'], ['powers.cjs', 'records'], ['powers.cjs', 'live'], ['powers.cjs', 'listen'], ['powers.cjs', 'offline'], ['powers.cjs', 'axe'], ['regress.cjs', 'chromium', '390', '844'], ['regress.cjs', 'webkit', '1280', '800'],
  ['e2e.cjs', 'chromium', '390', '844'], ['e2e.cjs', 'chromium', '1440', '900'], ['e2e.cjs', 'webkit', '390', '844', { NOCAR: '1' }], ['e2e.cjs', 'chromium', '320', '640', { NOCAR: '1' }]
].filter(job => !only.length || only.some(w => job.includes(w) || job[0].startsWith(w)))

const site = await startSite({ root: fileURLToPath(new URL('../../', import.meta.url)), port: 8760, tries: 40 }), PORT = String(site.address().port)
const run = job => new Promise(done => {
  const env = typeof job.at(-1) === 'object' ? job.at(-1) : {}, args = job.filter(x => typeof x === 'string'), t = Date.now(); let out = ''
  const child = spawn(process.execPath, [fileURLToPath(new URL(args[0], here)), ...args.slice(1)], { env: { ...process.env, ...env, PORT } }), late = setTimeout(() => { out += 'took too long\n'; child.kill('SIGKILL') }, LIMIT_MS)
  child.stdout.on('data', x => { out += x }); child.stderr.on('data', x => { out += x })
  child.on('close', code => { clearTimeout(late); const bad = code !== 0 || /FAIL|CRASH|problems/.test(out), skipped = out.match(/^.*\bSKIP\b.*$/m)?.[0]; process.stdout.write(`${bad ? 'FAIL' : 'ok  '} ${args.join(' ')} ${Math.round((Date.now() - t) / 1000)}s\n${bad ? out.trim().slice(0, 1500) + '\n' : skipped ? `     ${skipped}\n` : ''}`); done(bad) })
})
const results = [], work = async (jobs, atOnce) => { const line = [...jobs]; await Promise.all(Array.from({ length: atOnce }, async () => { while (line.length) results.push(await run(line.shift())) })) }
const TIMED = ['careful.cjs', 'slow.cjs'], timed = job => TIMED.includes(job[0]) // these measure time, so nothing else runs beside them
await work(JOBS.filter(job => !timed(job)), AT_ONCE); await work(JOBS.filter(timed), 1)
site.close(); const failed = results.filter(Boolean).length; process.stdout.write(failed ? `${failed} of ${results.length} failed\n` : `All ${results.length} browser tests pass\n`); process.exit(failed ? 1 : 0)
