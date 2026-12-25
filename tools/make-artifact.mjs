// Makes the copy that runs on claude.ai: node tools/make-artifact.mjs <empty folder>
// Same files, minus what claude.ai handles itself (security header, offline mode, home screen files) and the
// listening model, a file type it does not take. Listen falls back to its own measurements there.
// It holds 256 files at most, so the shop list goes in as fewer, bigger map squares.
import { cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { mergeSquares } from './squares.mjs'

const MOST_FILES = 256, SQUARE = 5
if (!process.argv[2]) throw new Error('Say which folder to put it in')
const out = resolve(process.argv[2]); process.chdir(fileURLToPath(new URL('../', import.meta.url)))
mkdirSync(out, { recursive: true }); if (readdirSync(out).length) throw new Error('That folder is not empty')
for (const d of ['css', 'js', 'assets', 'vendor']) cpSync(d, `${out}/${d}`, { recursive: true, filter: f => !/\.DS_Store|icon-(192|512)\.png|yamnet|\/ort[.-]|assets\/shops/.test(f) })
const about = 'A car trouble helper for people who know nothing about cars. Say what the car is doing, answer a few easy questions, and see whether it is OK to drive and what to look at first. A realistic 3D car at dusk flies to each part. Includes warning lights, car noises, a parts guide and emergency steps. Its agent finds repair shops nearby, writes the problem up in shop words to send ahead, and brings the answer back in plain words. Also called First Look, a car symptom checker and mechanic helper.'
const cut = [/<meta http-equiv="Content-Security-Policy"[^>]*>\n?/, /<link rel="manifest"[^>]*>/, /<link rel="apple-touch-icon"[^>]*>/, /<meta property="og:image"[^>]*>/, / Works with no signal\.(?=">)/]
let html = readFileSync('index.html', 'utf8')
for (const r of cut) { if (!r.test(html)) throw new Error(`index.html changed, could not find ${r}`); html = html.replace(r, '') }
writeFileSync(`${out}/index.html`, html.replace('</title>', `</title>\n<meta name="claude:search" content="${about}">`))

const read = id => JSON.parse(readFileSync(`assets/shops/${id}.json`, 'utf8')), { index, squares } = mergeSquares(read('index'), read, SQUARE)
mkdirSync(`${out}/assets/shops`); writeFileSync(`${out}/assets/shops/index.json`, JSON.stringify(index))
for (const [name, square] of squares) writeFileSync(`${out}/assets/shops/${name}.json`, JSON.stringify(square))
const files = readdirSync(out, { recursive: true, withFileTypes: true }).filter(f => f.isFile()).length
if (files > MOST_FILES) throw new Error(`${files} files is too many, claude.ai takes ${MOST_FILES}`)
console.log(`Ready in ${out}, ${files} files`)
