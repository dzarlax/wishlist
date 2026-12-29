<script>
  import Icon from './components/Icon.svelte';
  import { createEventDispatcher, onMount } from 'svelte';
  import { fade } from 'svelte/transition';
  import { t } from './utils/i18n.js';
  import { locale } from './stores/locale.js';
  import { updateUserGift, fetchCategories, fetchPriorities } from './utils/api.js';
  import { designSystem } from './utils/design-system.js';
  import { isBackdropActivation, dialogFocus, sheet } from './utils/modal.js';

  export let gift;
  export let userSlug = null;

  const dispatch = createEventDispatcher();

  let name = '';
  let description = '';
  let category = '';
  let priority = '';
  let priceAmount = '';
  let priceCurrency = 'EUR';
  let link = '';
  let imageUrl = '';
  let loading = false;
  let error = '';

  let categories = [];
  let priorities = [];

  async function loadReferenceData() {
    try {
      [categories, priorities] = await Promise.all([
        fetchCategories($locale),
        fetchPriorities($locale),
      ]);
    } catch {
      // ignore
    }
  }

  $: ($locale, loadReferenceData());

  onMount(() => {
    name = gift.name;
    description = gift.description || '';
    category = gift.category_code || 'electronics';
    priority = gift.priority_code || 'medium';
    priceAmount = gift.price_amount != null ? String(gift.price_amount) : '';
    priceCurrency = gift.price_currency || 'EUR';
    link = gift.link || '';
    imageUrl = gift.image_url || '';
  });

  async function handleSubmit() {
    error = '';

    if (!name.trim()) {
      error = $t('validation.nameRequired');
      return;
    }

    loading = true;

    try {
      const payload = {
        name: name.trim(),
        description: description.trim(),
        category_code: category,
        priority_code: priority,
      };

      // The server keeps omitted fields, so cleared ones are sent as null.
      payload.link = link.trim() || null;
      payload.image_url = imageUrl.trim() || null;

      if (priceAmount !== '' && priceAmount != null) {
        payload.price_amount = parseFloat(priceAmount);
        payload.price_currency = priceCurrency;
        payload.price = null;
      } else if (gift.price_amount != null) {
        payload.price_amount = null;
        payload.price = null;
      }
      // Otherwise leave a text-only price ("5000 ₽ + доставка") untouched: this form cannot show it.

      await updateUserGift(userSlug, gift.id, payload);

      dispatch('saved');
    } catch (e) {
      error = e.message || $t('toasts.error');
    } finally {
      loading = false;
    }
  }

  function handleClickOutside(event) {
    if (event.target.classList.contains('modal-backdrop')) {
      dispatch('close');
    }
  }

  function handleKeydown(event) {
    if (event.key === 'Escape') {
      dispatch('close');
    }
  }

  function handleBackdropKeydown(event) {
    if (!isBackdropActivation(event)) return;
    event.preventDefault();
    dispatch('close');
  }
</script>

<svelte:window on:keydown={handleKeydown} />

<div
  class="modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40"
  transition:fade={{ duration: 200 }}
  on:click={handleClickOutside}
  on:keydown={handleBackdropKeydown}
  role="button"
  tabindex="-1"
  aria-label={$t('actions.close')}
>
  <div
    class="bg-ivory dark:bg-sheet-dark rounded-modal shadow-raised w-full max-w-[var(--width-modal-lg)] max-h-[90vh] overflow-y-auto scrollbar-hide"
    transition:sheet
    {@attach dialogFocus}
    role="dialog"
    aria-modal="true"
    aria-labelledby="edit-modal-title"
    tabindex="-1"
  >
    <!-- Header -->
    <div
      class="relative sticky top-0 z-10 bg-ivory dark:bg-sheet-dark border-b {designSystem.color
        .neutral.border.DEFAULT} dark:border-white/[0.08] px-5 py-4 sm:px-7"
    >
      <div class="flex items-center justify-between">
        <h2 id="edit-modal-title" class="text-xl font-semibold text-graphite dark:text-dark-text">
          {$t('modals.edit.title')}
        </h2>
        <button
          on:click={() => dispatch('close')}
          class="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-black/[0.06] text-graphite transition-colors hover:bg-black/[0.10] dark:bg-white/[0.10] dark:text-dark-text dark:hover:bg-white/[0.15] sm:h-9 sm:w-9"
          aria-label={$t('actions.close')}
        >
          <Icon name="close" size={18} />
        </button>
      </div>
    </div>

    <!-- Body -->
    <div class="p-5 sm:px-7 space-y-5">
      <!-- Error Message -->
      {#if error}
        <div
          class="bg-red-500/10 border border-red-500/30 rounded-[4px] px-4 py-3 text-sm text-red-300"
        >
          {error}
        </div>
      {/if}

      <!-- Name -->
      <div>
        <label
          for="edit-gift-name"
          class="block {designSystem.text.combinations.label} text-black/70 dark:text-white/70 mb-2"
          >{$t('modals.add.name')} *</label
        >
        <input
          id="edit-gift-name"
          type="text"
          bind:value={name}
          class="w-full {designSystem.text.spacing
            .input} bg-white dark:bg-white/[0.08] border {designSystem.color.neutral.border
            .DEFAULT} dark:border-white/[0.08] rounded-lg text-graphite dark:text-dark-text focus:outline-none focus:ring-2 focus:ring-black/10 focus:border-black/10 transition-all"
        />
      </div>

      <!-- Category & Priority -->
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label
            for="edit-gift-category"
            class="block {designSystem.text.combinations
              .label} text-black/70 dark:text-white/70 mb-[7px]">{$t('modals.add.category')}</label
          >
          <select
            id="edit-gift-category"
            bind:value={category}
            class="w-full {designSystem.text.spacing
              .input} bg-white dark:bg-white/[0.08] border {designSystem.color.neutral.border
              .DEFAULT} dark:border-white/[0.08] rounded-lg text-graphite dark:text-dark-text focus:outline-none focus:ring-2 focus:ring-black/10 focus:border-black/10 transition-all"
          >
            <option value="">{$t('modals.add.category')}</option>
            {#each categories as cat (cat.code)}
              <option value={cat.code}>{cat.name}</option>
            {/each}
          </select>
        </div>

        <div>
          <label
            for="edit-gift-priority"
            class="block {designSystem.text.combinations
              .label} text-black/70 dark:text-white/70 mb-[7px]">{$t('modals.add.priority')}</label
          >
          <select
            id="edit-gift-priority"
            bind:value={priority}
            class="w-full {designSystem.text.spacing
              .input} bg-white dark:bg-white/[0.08] border {designSystem.color.neutral.border
              .DEFAULT} dark:border-white/[0.08] rounded-lg text-graphite dark:text-dark-text focus:outline-none focus:ring-2 focus:ring-black/10 focus:border-black/10 transition-all"
          >
            {#each priorities as prio (prio.code)}
              <option value={prio.code}>{prio.name}</option>
            {/each}
          </select>
        </div>
      </div>

      <!-- Description -->
      <div>
        <label
          for="edit-gift-description"
          class="block {designSystem.text.combinations
            .label} text-black/70 dark:text-white/70 mb-[7px]">{$t('modals.add.description')}</label
        >
        <textarea
          id="edit-gift-description"
          bind:value={description}
          rows="3"
          class="w-full {designSystem.text.spacing
            .input} bg-white dark:bg-white/[0.08] border {designSystem.color.neutral.border
            .DEFAULT} dark:border-white/[0.08] rounded-lg text-graphite dark:text-dark-text focus:outline-none focus:ring-2 focus:ring-black/10 focus:border-black/10 transition-all resize-none"
        ></textarea>
      </div>

      <!-- Price & Link -->
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label
            for="edit-gift-price"
            class="block {designSystem.text.combinations
              .label} text-black/70 dark:text-white/70 mb-[7px]">{$t('modals.add.price')}</label
          >
          <div class="flex gap-2">
            <input
              id="edit-gift-price"
              type="number"
              step="0.01"
              bind:value={priceAmount}
              placeholder="0.00"
              class="min-w-0 flex-1 {designSystem.text.spacing
                .input} bg-white dark:bg-white/[0.08] border {designSystem.color.neutral.border
                .DEFAULT} dark:border-white/[0.08] rounded-lg text-graphite dark:text-dark-text placeholder-black/40 dark:placeholder-white/40 focus:outline-none focus:ring-2 focus:ring-black/10 focus:border-black/10 transition-all"
            />
            <select
              bind:value={priceCurrency}
              aria-label={$t('modals.add.currency')}
              class="w-24 shrink-0 {designSystem.text.spacing
                .input} bg-white dark:bg-white/[0.08] border {designSystem.color.neutral.border
                .DEFAULT} dark:border-white/[0.08] rounded-lg text-graphite dark:text-dark-text focus:outline-none focus:ring-2 focus:ring-black/10 focus:border-black/10 transition-all"
            >
              <option value="EUR">€</option>
              <option value="USD">$</option>
              <option value="RSD">RSD</option>
            </select>
          </div>
        </div>

        <div>
          <label
            for="edit-gift-link"
            class="block {designSystem.text.combinations
              .label} text-black/70 dark:text-white/70 mb-[7px]">{$t('modals.add.link')}</label
          >
          <input
            id="edit-gift-link"
            type="url"
            bind:value={link}
            class="w-full {designSystem.text.spacing
              .input} bg-white dark:bg-white/[0.08] border {designSystem.color.neutral.border
              .DEFAULT} dark:border-white/[0.08] rounded-lg text-graphite dark:text-dark-text focus:outline-none focus:ring-2 focus:ring-black/10 focus:border-black/10 transition-all"
          />
        </div>
      </div>

      <!-- Image URL -->
      <div>
        <label
          for="edit-gift-image"
          class="block {designSystem.text.combinations
            .label} text-black/70 dark:text-white/70 mb-[7px]">{$t('modals.add.image')}</label
        >
        <input
          id="edit-gift-image"
          type="url"
          bind:value={imageUrl}
          class="w-full {designSystem.text.spacing
            .input} bg-white dark:bg-white/[0.08] border {designSystem.color.neutral.border
            .DEFAULT} dark:border-white/[0.08] rounded-lg text-graphite dark:text-dark-text focus:outline-none focus:ring-2 focus:ring-black/10 focus:border-black/10 transition-all"
        />
      </div>
    </div>

    <!-- Footer -->
    <div
      class="sticky bottom-0 bg-ivory dark:bg-sheet-dark px-5 py-4 sm:px-7 border-t {designSystem
        .color.neutral.border
        .DEFAULT} dark:border-white/[0.08] flex gap-3 justify-end max-sm:[&>button]:h-12 max-sm:[&>button]:flex-1"
    >
      <button
        on:click={() => dispatch('close')}
        class="h-10 px-4 rounded-full font-medium {designSystem.color.secondary.bg} {designSystem
          .color.secondary.bgDark} {designSystem.color.secondary.text} {designSystem.color.secondary
          .textDark} {designSystem.color.secondary.hover} {designSystem.color.secondary
          .hoverDark} transition-all duration-200"
      >
        {$t('actions.cancel')}
      </button>
      <button
        on:click={handleSubmit}
        disabled={loading}
        class="h-10 px-4 rounded-full font-medium {designSystem.color.primary.bg} {designSystem
          .color.primary.bgDark} {designSystem.color.primary.text} {designSystem.color.primary
          .textDark} {designSystem.color.primary.hover} {designSystem.color.primary
          .hoverDark} transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {loading ? $t('app.loading') : $t('actions.save')}
      </button>
    </div>
  </div>
</div>
