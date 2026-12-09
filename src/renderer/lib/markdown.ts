// Sehr kleiner, sicherer Markdown-Renderer: zuerst wird ALLES HTML maskiert,
// erst danach werden wenige Formatierungen erlaubt. So kann eine KI-Antwort keinen Code einschleusen.

export function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

export function renderMarkdown(src: string): string {
  const blocks: string[] = [];
  let s = escapeHtml(src).replace(/```(\w*)\n?([\s\S]*?)```/g, (_m, _lang, code) => {
    blocks.push(`<pre><code>${code.replace(/\n$/, '')}</code></pre>`);
    return `\u0000${blocks.length - 1}\u0000`;
  });
  s = s
    .replace(/`([^`\n]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>')
    .replace(/\[([^\]\n]+)\]\((https:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noreferrer">$1</a>')
    .replace(/^#{1,6}\s+(.+)$/gm, '<strong class="h">$1</strong>');

  const lines = s.split('\n');
  const out: string[] = [];
  let list: 'ul' | 'ol' | null = null;
  for (const line of lines) {
    const ul = line.match(/^\s*[-*+]\s+(.*)$/);
    const ol = line.match(/^\s*(\d+)[.)]\s+(.*)$/);
    const kind = ul ? 'ul' : ol ? 'ol' : null;
    if (kind !== list) {
      if (list) out.push(`</${list}>`);
      // 0.74: Nummerierung wie im Text (z. B. Gliederung ab 2, weil 1 das Deckblatt ist)
      const start = ol ? Math.min(Number(ol[1]), 9999) : 1;
      if (kind) out.push(kind === 'ol' && start !== 1 ? `<ol start="${start}">` : `<${kind}>`);
      list = kind;
    }
    if (kind) out.push(`<li>${ul ? ul[1] : ol![2]}</li>`);
    else out.push(line + '<br>');
  }
  if (list) out.push(`</${list}>`);
  return out
    .join('')
    .replace(/(<br>)+$/, '')
    .replace(/\u0000(\d+)\u0000(<br>)?/g, (_m, i) => blocks[Number(i)]);
}
