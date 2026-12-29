<script>
  import { createEventDispatcher } from 'svelte';
  import { t } from '../utils/i18n.js';
  import { translateText } from '../utils/api.js';
  import { toasts } from '../stores/toasts.js';
  import Icon from '../components/Icon.svelte';
  import {
    danger,
    field,
    heading,
    hint,
    label,
    list,
    primary,
    rowButton,
    secondary,
  } from './styles.js';

  /** Categories or priorities: they have the same fields and belong to all wishlists. */
  export let items = [];
  /** { create, update, remove } */
  export let api;
  export let defaultEmoji;
  export let canTranslate = false;
  /** The open item; the dialog shows its title and the way back. */
  export let detail = null;

  const dispatch = createEventDispatcher();
  const languages = [
    ['name_ru', 'ru', 'Русский'],
    ['name_en', 'en', 'English'],
    ['name_sr', 'sr', 'Srpski'],
  ];

  let form = {};
  let busy = false;
  let confirming = false;

  function open(item) {
    confirming = false;
    form = {
      code: item?.code || '',
      emoji: item?.emoji || defaultEmoji,
      sort_order: item?.sort_order ?? Math.max(0, ...items.map((i) => i.sort_order || 0)) + 1,
      name_ru: item?.name_ru || '',
      name_en: item?.name_en || '',
      name_sr: item?.name_sr || '',
    };
    detail = { code: item?.code || null, title: item?.name || $t('settings.newItem') };
  }

  async function run(request, close = true) {
    if (busy) return;
    busy = true;
    try {
      await request();
      if (close) detail = null;
    } catch (error) {
      toasts.error(error.message);
    } finally {
      busy = false;
      dispatch('changed');
    }
  }

  const save = () => run(() => (detail.code ? api.update(detail.code, form) : api.create(form)));

  // Numbers the whole list: neighbours may have the same number.
  function move(index, step) {
    const order = [...items];
    order.splice(index + step, 0, ...order.splice(index, 1));
    return run(async () => {
      for (const [i, item] of order.entries()) {
        if (item.sort_order !== i + 1) await api.update(item.code, { ...item, sort_order: i + 1 });
      }
    }, false);
  }

  async function translate() {
    const source = languages.find(([key]) => form[key].trim());
    if (!source) return toasts.error($t('settings.nameToTranslateRequired'));
    busy = true;
    try {
      const targets = languages.map(([, code]) => code).filter((code) => code !== source[1]);
      const result = await translateText(form[source[0]], source[1], targets);
      for (const [code, text] of Object.entries(result)) form[`name_${code}`] ||= text;
      form = form;
      toasts.success($t('settings.translationsFilled'));
    } catch (error) {
      toasts.error(error.message);
    } finally {
      busy = false;
    }
  }
</script>

{#if detail}
  <form on:submit|preventDefault={save} class="space-y-5">
    <div class="flex gap-3">
      <div class="w-24">
        <label for="item-emoji" class={label}>{$t('settings.emoji')}</label>
        <input
          id="item-emoji"
          bind:value={form.emoji}
          maxlength="20"
          class="{field} text-center text-xl"
        />
      </div>
      {#if !detail.code}
        <div class="min-w-0 flex-1">
          <label for="item-code" class={label}>{$t('settings.code')}</label>
          <input
            id="item-code"
            bind:value={form.code}
            required
            pattern="[A-Za-z0-9][A-Za-z0-9_\-]*"
            maxlength="50"
            placeholder="electronics"
            aria-describedby="item-code-hint"
            class={field}
          />
        </div>
      {/if}
    </div>
    {#if !detail.code}
      <p id="item-code-hint" class={hint}>{$t('settings.codeHint')}</p>
    {/if}

    <h3 class={heading}>{$t('settings.itemName')}</h3>
    {#each languages as [key, code, name] (key)}
      <div>
        <label for={`item-${key}`} class={label} lang={code}>{name}</label>
        <input
          id={`item-${key}`}
          bind:value={form[key]}
          required={key === 'name_ru'}
          maxlength="100"
          class={field}
        />
      </div>
    {/each}

    <div class="flex flex-wrap gap-2">
      <button
        type="submit"
        disabled={busy || !form.code.trim() || !form.name_ru.trim()}
        class={primary}>{$t('actions.save')}</button
      >
      {#if canTranslate}
        <button type="button" on:click={translate} disabled={busy} class={secondary}>
          {$t('settings.fillTranslations')}
        </button>
      {/if}
    </div>

    {#if detail.code}
      <div class="border-t border-black/[0.08] pt-5 dark:border-white/[0.10]">
        {#if confirming}
          <p class="mb-3 text-graphite dark:text-dark-text">
            {$t('settings.deleteConfirm', { name: detail.title })}
          </p>
          <div class="flex flex-wrap gap-2">
            <button
              type="button"
              on:click={() => run(() => api.remove(detail.code))}
              disabled={busy}
              class="{danger} bg-red-500/10">{$t('actions.delete')}</button
            >
            <button type="button" on:click={() => (confirming = false)} class={secondary}>
              {$t('actions.cancel')}
            </button>
          </div>
        {:else}
          <button type="button" on:click={() => (confirming = true)} class="{danger} -ml-5">
            {$t('actions.delete')}
          </button>
        {/if}
      </div>
    {/if}
  </form>
{:else}
  <div class="space-y-5">
    <ul class={list}>
      {#each items as item, index (item.code)}
        <li class="flex items-center">
          <button type="button" on:click={() => open(item)} class="{rowButton} min-w-0 flex-1">
            <span class="text-xl" aria-hidden="true">{item.emoji}</span>
            <span class="min-w-0 flex-1 break-words">{item.name}</span>
          </button>
          {#each [['up', -1, 'settings.moveUp', index === 0], ['down', 1, 'settings.moveDown', index === items.length - 1]] as [icon, step, text, disabled] (icon)}
            <button
              type="button"
              on:click={() => move(index, step)}
              disabled={disabled || busy}
              aria-label={$t(text, { name: item.name })}
              class="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-black/60 transition-colors hover:bg-black/[0.05] disabled:opacity-20 dark:text-white/60 dark:hover:bg-white/[0.10]"
            >
              <Icon name={icon} size={18} />
            </button>
          {/each}
        </li>
      {/each}
    </ul>
    <button type="button" on:click={() => open(null)} class={secondary}>{$t('settings.add')}</button
    >
  </div>
{/if}
