export function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

export function on(root: HTMLElement, selector: string, fn: (el: HTMLElement) => void): void {
  root.querySelectorAll<HTMLElement>(selector).forEach((el) => el.addEventListener('click', () => fn(el)));
}

export function cubeHtml(fill: string, inner: string, glow: string, size = 44): string {
  return `<span class="cube" style="--fill:${fill};--inner:${inner};--glow:${glow};--s:${size}px"><i></i></span>`;
}
