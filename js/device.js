// The browser's own talking, listening and saving, in the same shape the app uses on claude.ai.
// This is what makes a normal public link work with no server and no keys.
const speechIn = () => {
  const R = self.SpeechRecognition || self.webkitSpeechRecognition; if (!R) return null
  let partial = () => {}, final = () => {}, state = () => {}, rec = null
  return {
    onPartial: f => { partial = f }, onFinal: f => { final = f }, onState: f => { state = f },
    start: () => new Promise((ok, no) => {
      rec = new R(); rec.lang = 'en-US'; rec.interimResults = true; rec.continuous = false
      let done = ''
      rec.onstart = () => { state({ state: 'listening' }); ok() }
      rec.onresult = e => { const text = [...e.results].map(r => r[0].transcript).join(' ').trim(); done = text; e.results[e.results.length - 1].isFinal ? final({ text }) : partial({ text }) }
      rec.onerror = e => { state({ state: 'idle' }); no({ code: e.error === 'not-allowed' ? 'not_granted' : e.error }) }
      rec.onend = () => state({ state: 'idle', done })
      try { rec.start() } catch (e) { no(e) }
    }),
    stop: () => rec?.stop()
  }
}
const speechOut = () => {
  const s = self.speechSynthesis; if (!s) return null
  const voice = () => { const v = s.getVoices().filter(x => /^en[-_]US/i.test(x.lang)); return v.find(x => /Samantha|Google US|Ava|Aria|Jenny/i.test(x.name)) || v[0] || null }
  return {
    speak: parts => new Promise(ok => {
      s.cancel(); if (!parts.length) return ok()
      parts.forEach(({ text }, i) => { const u = new SpeechSynthesisUtterance(text); u.lang = 'en-US'; u.voice = voice(); u.rate = 0.98; if (i === parts.length - 1) u.onend = u.onerror = ok; s.speak(u) })
    }),
    stop: () => s.cancel()
  }
}
const saver = () => ({ save: async ({ filename, data, type = 'text/plain' }) => { const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([data], { type })), download: filename }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000) } })
const MAKE = { dictation: speechIn, tts: speechOut, downloads: saver }
export const use = name => self.claude?.use ? self.claude.use(name).catch(() => null) : Promise.resolve(MAKE[name]?.() ?? null)
