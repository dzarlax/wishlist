import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

// The components use Svelte 4 syntax, which Svelte 5 supports but reports on every line.
// Only these codes are silenced: accessibility and other compiler warnings stay visible.
const LEGACY_SYNTAX_WARNINGS = [
  'legacy_mode_deprecated',
  'event_directive_deprecated',
  'class_directive_deprecated',
];

/** @type {import("@sveltejs/vite-plugin-svelte").SvelteConfig} */
export default {
  // Consult https://svelte.dev/docs#compile-time-svelte-preprocess
  // for more information about preprocessors
  preprocess: vitePreprocess(),
  onwarn(warning, defaultHandler) {
    if (!LEGACY_SYNTAX_WARNINGS.includes(warning.code)) defaultHandler(warning);
  },
};
