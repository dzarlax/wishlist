/**
 * Find a link in pasted text: phones share "Garden chair https://shop.example/p/1".
 * @param {string | null | undefined} text
 * @returns {string | null}
 */
export function findLink(text) {
  const value = String(text ?? '').trim();
  const candidate =
    value.match(/https?:\/\/\S+/i)?.[0] ??
    (/^[\w-]+(\.[\w-]+)*\.[a-z]{2,}(\/\S*)?$/i.test(value) ? `https://${value}` : null);
  if (!candidate) return null;
  try {
    return new URL(candidate).href;
  } catch {
    return null;
  }
}
