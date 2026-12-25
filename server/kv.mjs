// Keeps mail in Deno's key-value store, for a site that runs on a host. Same two jobs as memoryStore in mailbox.mjs.
// Each message is its own entry that deletes itself after a week. One more entry a day counts how much came in.
import { PER_DAY, WEEK, dayOf, isFull } from './mailbox.mjs'

const TRIES = 20
export const kvStore = (kv, { keep = WEEK, perDay = PER_DAY, now = Date.now } = {}) => {
  const list = async (id, after = 0) => { const out = []; for await (const { key, value } of kv.list({ prefix: ['box', id], start: ['box', id, after + 1] })) out.push({ n: key[2], ...value }); return out }
  const live = mail => mail.filter(m => m.until > now()) // the store may take a while to clear out old mail
  return {
    read: async (id, after) => live(await list(id, after)).map(m => [m.n, m.text]),
    async add(id, text, { mayOpen = () => true } = {}) {
      const today = ['used', dayOf(now())]
      for (let i = 0; i < TRIES; i++) { // two people can write at once: whoever loses the number takes the next one
        const [all, used] = await Promise.all([list(id), kv.get(today)]), mail = live(all), key = ['box', id, (all.at(-1)?.n || 0) + 1]
        if (!i && !mail.length && !mayOpen()) return 'slow'
        if (isFull(mail, text)) return 'full'
        if (Number(used.value?.value ?? 0) + text.length > perDay) return 'later'
        const r = await kv.atomic().check({ key, versionstamp: null }).set(key, { text, until: now() + keep }, { expireIn: keep }).sum(today, BigInt(text.length)).commit()
        if (r.ok) return key[2]
      }
      throw new Error('That box is too busy.')
    }
  }
}
