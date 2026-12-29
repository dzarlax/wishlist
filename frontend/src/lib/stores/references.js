import { derived, writable } from 'svelte/store';
import { translationsStore } from '../utils/i18n.js';

/** Categories and priorities from the API, named in the interface language. Admins edit them. */
export const references = writable({ categories: [], priorities: [] });

const nameOf = (kind) =>
  derived([references, translationsStore], ([$references, $translations]) => (code) => {
    const item = $references[kind].find((entry) => entry.code === code);
    return item?.name || $translations[kind]?.[code] || code;
  });

/** Before the lists load, and for deleted items, the built-in names are used. */
export const categoryName = nameOf('categories');
export const priorityName = nameOf('priorities');
