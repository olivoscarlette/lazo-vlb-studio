/**
 * Lightweight, XSS-safe rich-text sanitizer & converter for Minutas (supports bold, italic,
 * underline, headings, and bullet/numbered lists pasted from Google Docs / Gemini Meet notes).
 */

const ALLOWED_TAGS = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'UL', 'OL', 'LI', 'P', 'BR', 'DIV', 'H3', 'H4']);

const escapeHtml = (text: string): string =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const sanitizeNode = (node: Node): string => {
  if (node.nodeType === Node.TEXT_NODE) {
    return escapeHtml(node.textContent || '');
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return '';
  }
  const el = node as HTMLElement;
  const tag = el.tagName.toUpperCase();

  // Strip dangerous / non-content containers entirely
  if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'IFRAME' || tag === 'OBJECT' || tag === 'META' || tag === 'LINK') {
    return '';
  }

  let childrenHtml = '';
  el.childNodes.forEach(child => {
    childrenHtml += sanitizeNode(child);
  });

  if (tag === 'BR') return '<br>';

  // Map h1/h2/h5/h6 from Google Docs pastes to clean h3/h4
  if (tag === 'H1' || tag === 'H2') return `<h3>${childrenHtml}</h3>`;
  if (tag === 'H5' || tag === 'H6') return `<h4>${childrenHtml}</h4>`;

  // Preserve bold/italic spans pasted from Google Docs (which often use inline font-weight/font-style)
  if (tag === 'SPAN') {
    const fw = el.style?.fontWeight || '';
    const fs = el.style?.fontStyle || '';
    const td = el.style?.textDecoration || '';
    let wrapped = childrenHtml;
    if (fw === 'bold' || Number(fw) >= 600) wrapped = `<strong>${wrapped}</strong>`;
    if (fs === 'italic') wrapped = `<em>${wrapped}</em>`;
    if (td.includes('underline')) wrapped = `<u>${wrapped}</u>`;
    return wrapped;
  }

  if (ALLOWED_TAGS.has(tag)) {
    const lower = tag.toLowerCase();
    return `<${lower}>${childrenHtml}</${lower}>`;
  }

  return childrenHtml;
};

export function sanitizeMinutaHtml(raw: string): string {
  const input = String(raw || '').trim();
  if (!input) return '';

  // If plain text (no HTML tags), convert newlines to <br> safely
  const hasHtml = /<(b|strong|i|em|u|ul|ol|li|p|br|div|h[1-6]|span)\b/i.test(input);
  if (!hasHtml) {
    return escapeHtml(input).replace(/\r?\n/g, '<br>');
  }

  if (typeof DOMParser === 'undefined') {
    return escapeHtml(input).replace(/\r?\n/g, '<br>');
  }

  const doc = new DOMParser().parseFromString(`<div>${input}</div>`, 'text/html');
  const root = doc.body.firstElementChild;
  if (!root) return '';

  let result = '';
  root.childNodes.forEach(child => {
    result += sanitizeNode(child);
  });
  return result.trim();
}

export function minutaToPlainText(raw?: string): string {
  const input = String(raw || '').trim();
  if (!input) return '';
  if (!/<[a-z][\s\S]*>/i.test(input)) return input;
  // Insert spaces around block tags so headings and paragraphs never glue together
  const spaced = input.replace(/<\/(p|div|h[1-6]|li|ul|ol)>|<br\s*\/?>/gi, ' ');
  if (typeof DOMParser === 'undefined') {
    return spaced.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }
  const doc = new DOMParser().parseFromString(`<div>${spaced}</div>`, 'text/html');
  return (doc.body.textContent || '').replace(/\s+/g, ' ').trim();
}
