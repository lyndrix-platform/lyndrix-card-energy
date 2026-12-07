// The card's stylesheet. A card bundle has no stylesheet of its own in the host (the host concatenates only its own
// files), so the bundle puts one <style> element into the page, once. Colours come from the shell's --lx-* tokens;
// the second argument of var() is only the fallback for a page that does not define the token.

export const STYLE_ID = 'lyndrix-card-energy-style'

export const CSS = `
.lxce-root { position: relative; width: 100%; height: 100%; min-height: 0; display: flex; align-items: center; justify-content: center; }
.lxce-svg { display: block; width: 100%; height: 100%; font-family: inherit; }
.lxce-tone--grid { --c: var(--lx-accent, #00d4ff); }
.lxce-tone--solar { --c: var(--lx-warning, #fbbf24); }
.lxce-tone--battery { --c: var(--lx-state-success, #10b981); }
.lxce-tone--home { --c: var(--lx-accent-3, #8b5cf6); }
.lxce-node { outline: none; }
.lxce-node--tap { cursor: pointer; }
.lxce-box { fill: color-mix(in srgb, var(--c) 12%, transparent); stroke: color-mix(in srgb, var(--c) 50%, transparent); stroke-width: 1; }
.lxce-node--gap .lxce-box { stroke: var(--lx-border-soft, rgba(255, 255, 255, 0.12)); stroke-dasharray: 3 3; fill: none; }
.lxce-node--tap:hover .lxce-box { fill: color-mix(in srgb, var(--c) 16%, transparent); }
.lxce-node:focus-visible .lxce-box { stroke: var(--lx-focus-ring, var(--lx-accent, #00d4ff)); stroke-width: 2; }
.lxce-label { fill: var(--lx-text-muted, #94a3b8); font-size: 10px; letter-spacing: 0.04em; text-transform: uppercase; }
.lxce-value { fill: var(--lx-text, #f0f6ff); font-size: 18px; font-weight: 600; font-variant-numeric: tabular-nums; }
.lxce-unit { fill: var(--lx-text-muted, #94a3b8); font-size: 11px; font-weight: 500; }
.lxce-node--gap .lxce-value { fill: var(--lx-text-muted, #94a3b8); }
.lxce-caption { fill: var(--c); font-size: 10px; }
.lxce-node--gap .lxce-caption { fill: var(--lx-text-muted, #94a3b8); }
.lxce-hub { fill: var(--lx-text-muted, #94a3b8); opacity: 0.6; }
.lxce-line { fill: none; stroke: var(--c); stroke-linecap: round; }
.lxce-line--base { opacity: 0.22; }
.lxce-line--idle { opacity: 0.12; }
.lxce-line--flow { stroke-dasharray: 0.1 10; }
.lxce-stale { position: absolute; top: 0; right: 0; display: inline-flex; align-items: center; gap: 4px; font-size: 11px; color: var(--lx-text-muted, #94a3b8); }
@keyframes lxce-flow { to { stroke-dashoffset: -10.1; } }
@media (prefers-reduced-motion: no-preference) {
  .lxce-line--anim { animation: lxce-flow 1.1s linear infinite; }
  .lxce-line--anim.lxce-line--rev { animation-direction: reverse; }
}
`

/** Put the stylesheet into the page once. Safe to call on every render; does nothing without a document. */
export function ensureStyle(): void {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return
  const element = document.createElement('style')
  element.id = STYLE_ID
  element.textContent = CSS
  document.head.appendChild(element)
}
