/** Puts APP_URL into the link preview tags: messengers need the full address of the picture. */
function renderPage(html, appUrl) {
  const base = appUrl.replace(/\/+$/, '');
  return html.replaceAll('__APP_URL__', () => base);
}

module.exports = { renderPage };
