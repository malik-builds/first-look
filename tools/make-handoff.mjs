// Builds handoff/FIRST_LOOK_HANDOFF.md (the guide plus every code file in one page). Run: npm run handoff
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
const FILES = ['package.json', 'index.html', 'css/app.css', ...['app', 'views', 'know', 'words', 'engine', 'agent', 'store', 'car3d', 'art', 'sounds', 'sources', 'understand', 'ears', 'listen', 'records', 'share', 'device'].map(n => `js/${n}.js`), 'tests/engine.test.mjs', 'tests/agent.test.mjs', 'tests/store.test.mjs', 'tests/understand.test.mjs', 'tests/words.test.mjs']
const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')
const lang = f => ({ js: 'js', mjs: 'js', css: 'css', html: 'html', json: 'json' })[f.split('.').pop()]
const code = FILES.map(f => `### ${f}\n\n\`\`\`\`${lang(f)}\n${read(f).trimEnd()}\n\`\`\`\``).join('\n\n')
const guide = read('HANDOFF.md').trimEnd()
if (guide.includes('{{')) throw new Error('HANDOFF.md still has a blank to fill in')
mkdirSync(new URL('../handoff/', import.meta.url), { recursive: true })
writeFileSync(new URL('../handoff/FIRST_LOOK_HANDOFF.md', import.meta.url), `${guide}\n\n# All the code\n\nSave each block at the path in its heading to rebuild the project. The browser tests and screenshots are only in the zip.\n\n${code}\n`)
