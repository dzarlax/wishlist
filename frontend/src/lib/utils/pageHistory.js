/**
 * Keeps the home page below the other pages in the browser history, so that the back
 * gesture and the back button of the page lead to the same place.
 *
 * Every entry above the home page stores in `history.state.toHome` how many steps down
 * the home page is, or null when it is not there: the page was opened by its address.
 */
const isHome = (hash) => /^(#\/?)?$/.test(hash);

const readDistance = () =>
  isHome(window.location.hash) ? 0 : (window.history.state?.toHome ?? null);

let distance = null;

/** Call before the first `trackPage`. */
export function startTracking() {
  distance = readDistance();
}

/** Call on every `hashchange`. Returns true for a page that was not open before. */
export function trackPage() {
  // Entries that were open before have a state already.
  const isNew = !isHome(window.location.hash) && !window.history.state;
  if (isNew) {
    window.history.replaceState({ toHome: distance === null ? null : distance + 1 }, '');
  }
  distance = readDistance();
  return isNew;
}

/**
 * Put the home page below a page that was opened by its address. Call it when the page
 * has its background but no content yet: Safari shows a picture of this moment during the
 * back gesture, and after a picture of a long page it waits 3 seconds to show a short one.
 */
export function addHomeBelow() {
  if (distance !== null) return;
  const url = window.location.href;
  window.history.replaceState(null, '', window.location.pathname + window.location.search);
  window.history.pushState({ toHome: 1 }, '', url);
  distance = 1;
}

export function goHome() {
  if (distance) window.history.go(-distance);
  else window.location.hash = '';
}
