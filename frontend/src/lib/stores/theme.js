import { writable } from 'svelte/store';

// The choice made here wins. Without one the page follows the system.
// index.html does the same before the first paint: keep them in step.
function getInitialTheme() {
  const stored = localStorage.getItem('theme');
  if (stored === 'dark' || stored === 'light') return stored;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

const { subscribe, set } = writable(getInitialTheme());

export const theme = {
  subscribe,
  set: (value) => {
    localStorage.setItem('theme', value);
    set(value);
  },
};

theme.subscribe((value) => {
  // The class also sets `color-scheme` (app.css), or a phone in the dark mode may darken
  // the light theme on its own.
  document.documentElement.classList.toggle('dark', value === 'dark');
  // The browser bar around the page has the page colour, as in a native app.
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', value === 'dark' ? '#000000' : '#F2F2F7');
});
