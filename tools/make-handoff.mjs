// Builds handoff/FIRST_LOOK_HANDOFF.md (the guide plus every code file in one page). Run: npm run handoff
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs'
const all = (dir, end) => readdirSync(new URL(`../${dir}/`, import.meta.url)).filter(f => f.endsWith(end)).sort().map(f => `${dir}/${f}`)
const FILES = ['package.json', 'index.html', 'shop.html', ...all('css', '.css'), ...all('js', '.js'), ...all('js/shop', '.js'), ...all('server', '.mjs'), 'docs/shop-agent.md']
const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')
const lang = f => ({ js: 'js', mjs: 'js', css: 'css', html: 'html', json: 'json', md: 'md' })[f.split('.').pop()]
const code = FILES.map(f => `### ${f}\n\n\`\`\`\`${lang(f)}\n${read(f).trimEnd()}\n\`\`\`\``).join('\n\n')
const guide = read('HANDOFF.md').trimEnd()
if (guide.includes('{{')) throw new Error('HANDOFF.md still has a blank to fill in')
mkdirSync(new URL('../handoff/', import.meta.url), { recursive: true })
writeFileSync(new URL('../handoff/FIRST_LOOK_HANDOFF.md', import.meta.url), `${guide}\n\n# All the code\n\nThis page is for reading and asking questions. To run it, use the zip, which also has the tests, tools, pictures, models, shop list and offline file.\n\n${code}\n`)
