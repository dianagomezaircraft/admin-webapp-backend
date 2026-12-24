const QUOTE_MARKERS = [
  /^On .+ wrote:/im,
  /^El .+ escribió:/im,
  /^-----Original Message-----/im,
  /^From:\s.+$/im,
  /^_{10,}\s*$/m,
];

export function limpiar(text: string): string {
  const original = text.replace(/\r\n/g, '\n');
  let cutAt = original.length;

  for (const marker of QUOTE_MARKERS) {
    const match = original.match(marker);
    if (match?.index !== undefined && match.index < cutAt) {
      cutAt = match.index;
    }
  }

  const lines = original.split('\n');
  let quotedFrom = lines.length;
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const line = lines[i];
    if (line.trim() === '' && quotedFrom === i + 1) {
      quotedFrom = i;
      continue;
    }
    if (line.startsWith('>')) {
      quotedFrom = i;
      continue;
    }
    break;
  }
  if (quotedFrom < lines.length) {
    const quotedIndex = lines.slice(0, quotedFrom).join('\n').length;
    if (quotedIndex < cutAt) cutAt = quotedIndex;
  }

  const cleaned = original.slice(0, cutAt).trim();
  return cleaned || original.trim();
}

export const stripQuotedReply = limpiar;

export function htmlToText(html: string) {
  return html
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<\/div>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
