// Runs First Look on Deno Deploy: the same site and mailbox as on a laptop, with mail kept in Deno's own store.
import { fileURLToPath } from 'node:url'
import { createMailbox } from './mailbox.mjs'
import { kvStore } from './kv.mjs'
import { createSite } from './site.mjs'

const site = createSite({ root: fileURLToPath(new URL('../', import.meta.url)), mailbox: createMailbox({ store: kvStore(await Deno.openKv()) }) })
Deno.serve((req, info) => site(req, info.remoteAddr.hostname))
