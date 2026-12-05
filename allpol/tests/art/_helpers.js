// Shared checks for the art tests (ARCH §13.3). No dependencies: a small tag-balance parser stands in for an
// XML parser (SVG must close every element; HTML may use the void elements).
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);

/** Returns null when the markup is balanced, else a message. svg=true: strict XML (no void elements). */
export function balance(markup, { svg = false } = {}) {
  const s = String(markup).replace(/<!--[\s\S]*?-->/g, '').replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, '');
  const stack = [];
  const re = /<(\/?)([a-zA-Z][\w:-]*)((?:\s+[^\s=/>]+(?:\s*=\s*(?:"[^"]*"|'[^']*'))?)*)\s*(\/?)>/g;
  let m, last = 0;
  while ((m = re.exec(s))) {
    const between = s.slice(last, m.index);
    if (/<[a-zA-Z/]/.test(between)) return `unparsable tag near: ${between.slice(between.search(/<[a-zA-Z/]/), 80)}`;
    last = re.lastIndex;
    const [, close, rawName, , selfClose] = m;
    const name = svg ? rawName : rawName.toLowerCase();
    // a stray < inside text is fine only when escaped
    if (close) {
      const top = stack.pop();
      if (top !== name) return `</${name}> closes <${top || 'nothing'}>`;
    } else if (selfClose) {
      if (!svg && !VOID.has(name) && !inSvg(stack)) return `<${name}/> self-closed in HTML`;
    } else if (!svg && VOID.has(name) && !inSvg(stack)) {
      // void element: nothing to push
    } else stack.push(name);
  }
  if (/<[a-zA-Z/]/.test(s.slice(last))) return 'unparsable tag at the end';
  return stack.length ? `unclosed: <${stack.join('> <')}>` : null;
}
const inSvg = (stack) => stack.includes('svg');

/** External references: any http(s) URL outside xmlns declarations, and any url( that is not an in-document #id. */
export function externalRefs(markup) {
  const s = String(markup).replace(/\sxmlns(?::\w+)?="[^"]*"/g, '');
  const bad = [];
  for (const m of s.matchAll(/https?:\/\/[^\s"'<)]+/g)) bad.push(m[0]);
  for (const m of s.matchAll(/url\(\s*(['"]?)([^)'"]*)\1\s*\)/g)) if (!m[2].startsWith('#')) bad.push(`url(${m[2]})`);
  return bad;
}

export const EVIL = '<script>alert(1)</script>';
/** True when the evil string appears only escaped. */
export const escaped = (out) => !/<script/i.test(String(out)) && /&lt;script&gt;/i.test(String(out));
