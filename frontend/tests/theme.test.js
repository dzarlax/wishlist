import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';

const { matchMedia } = window;
const isDark = () => document.documentElement.classList.contains('dark');
const load = async (systemDark) => {
  window.matchMedia = (query) => ({ matches: systemDark && query.includes('dark') });
  vi.resetModules();
  return (await import('../src/lib/stores/theme.js')).theme;
};

beforeEach(() => localStorage.removeItem('theme'));
afterEach(() => {
  window.matchMedia = matchMedia;
  localStorage.removeItem('theme');
  document.documentElement.classList.remove('dark');
});

it('follows the system until a theme is chosen', async () => {
  expect(get(await load(true))).toBe('dark');
  expect(isDark()).toBe(true);
  expect(get(await load(false))).toBe('light');
  expect(isDark()).toBe(false);
});

it.each([
  ['light', true],
  ['dark', false],
])('keeps the chosen %s theme against the system after a reload', async (chosen, systemDark) => {
  (await load(systemDark)).set(chosen);
  expect(isDark()).toBe(chosen === 'dark');
  expect(get(await load(systemDark))).toBe(chosen);
  expect(isDark()).toBe(chosen === 'dark');
});
