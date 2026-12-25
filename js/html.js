// Every word a person typed, a shop sent or Claude wrote goes through here before it reaches the page.
export const E = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt()};`)
export const icon = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`
