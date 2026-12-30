<script>
  import Icon from './components/Icon.svelte';
  import { createEventDispatcher } from 'svelte';
  import { fade } from 'svelte/transition';
  import { toasts } from './stores/toasts.js';
  import { locale } from './stores/locale.js';
  import { validators } from './utils/validation.js';
  import { t } from './utils/i18n.js';
  import {
    parseGift,
    readProductPage,
    createUserGift,
    fetchCategories,
    fetchPriorities,
  } from './utils/api.js';
  import { designSystem } from './utils/design-system.js';
  import { findLink } from './utils/link.js';
  import { parsePrice } from './utils/price.js';
  import { isBackdropActivation, dialogFocus, sheet } from './utils/modal.js';

  export let userSlug = null;
  export let canUseAi = false;

  const dispatch = createEventDispatcher();

  let name = '';
  let description = '';
  let category = 'electronics';
  let priority = 'medium';
  let priceAmount = '';
  let priceCurrency = 'EUR';
  let link = '';
  let imageUrl = '';
  let loading = false;
  let errors = {};

  // Autofill: from the page of the product, or with AI for those who have it
  let fillText = '';
  /** @type {'page' | 'ai' | null} */
  let filling = null;
  // What the last link filled in: another link may replace it, but not what the user typed.
  let filled = { name: '', description: '', priceAmount: '', imageUrl: '' };

  $: fillLink = findLink(fillText);

  // Load categories and priorities from API
  let categories = [];
  let priorities = [];

  async function loadReferenceData() {
    try {
      [categories, priorities] = await Promise.all([
        fetchCategories($locale),
        fetchPriorities($locale),
      ]);
    } catch {
      // Fallback to empty — form still works with manual codes
    }
  }

  $: ($locale, loadReferenceData());

  function validateForm() {
    errors = {};

    const nameError = validators.giftName(name);
    if (nameError) errors.name = nameError;

    const descError = validators.description(description);
    if (descError) errors.description = descError;

    if (priceAmount && !(parseFloat(priceAmount) >= 0))
      errors.price = $t('validation.invalidPrice');

    const linkError = validators.link(link);
    if (linkError) errors.link = linkError;

    const imageError = validators.imageUrl(imageUrl);
    if (imageError) errors.imageUrl = imageError;

    return Object.keys(errors).length === 0;
  }

  async function handleSubmit() {
    errors = {};

    if (!validateForm()) {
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

      if (priceAmount !== '' && priceAmount != null) {
        payload.price_amount = parseFloat(priceAmount);
        payload.price_currency = priceCurrency;
      }
      if (link.trim()) payload.link = link.trim();
      if (imageUrl.trim()) payload.image_url = imageUrl.trim();

      await createUserGift(userSlug, payload);

      name = '';
      description = '';
      category = 'electronics';
      priority = 'medium';
      priceAmount = '';
      priceCurrency = 'EUR';
      link = '';
      imageUrl = '';

      toasts.success($t('toasts.added'));
      dispatch('saved');
    } catch (e) {
      toasts.error(e.message || $t('toasts.error'));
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

  const metadataErrors = {
    METADATA_INVALID_URL: 'invalidUrl',
    METADATA_URL_BLOCKED: 'blockedUrl',
    METADATA_RATE_LIMIT: 'rateLimit',
    METADATA_TOO_LARGE: 'tooLarge',
    METADATA_TIMEOUT: 'timeout',
    METADATA_UPSTREAM_ERROR: 'upstream',
  };

  function showFillError(error, fallback) {
    const key = metadataErrors[error?.code];
    toasts.error(key ? $t(`metadataErrors.${key}`) : fallback);
  }

  function replaceable(value, previous) {
    return value == null || value === '' || String(value) === previous;
  }

  function applyFields({ priceCurrency: currency, ...fields }) {
    const next = { name: '', description: '', priceAmount: '', imageUrl: '', ...fields };
    if (replaceable(name, filled.name)) name = next.name;
    if (replaceable(description, filled.description)) description = next.description;
    if (replaceable(imageUrl, filled.imageUrl)) imageUrl = next.imageUrl;
    if (replaceable(priceAmount, filled.priceAmount)) {
      priceAmount = next.priceAmount;
      if (next.priceAmount) priceCurrency = currency;
    }
    filled = next;
  }

  function applyPage(page) {
    if (!page?.name) return applyFields({});
    applyFields({
      name: page.name,
      priceAmount: page.price_amount == null ? '' : String(page.price_amount),
      priceCurrency: page.price_currency,
      imageUrl: page.image ?? '',
    });
  }

  function applyAiChoices(result) {
    if (result.category) category = result.category;
    if (result.priority) priority = result.priority;
  }

  /** AI can tell the name from the link alone. Returns false when it could not help. */
  async function fillUnreadableWithAi(url, skipPage) {
    try {
      const result = await parseGift(url, $locale, { skipPage });
      if (!result.name) return false;
      applyFields({ name: result.name, description: result.description ?? '' });
      applyAiChoices(result);
      toasts.info($t('modals.add.filledByAi'));
      return true;
    } catch {
      return false;
    }
  }

  // The page itself failed; a blocked address or too many requests would stop AI as well.
  const PAGE_FAILURES = ['METADATA_UPSTREAM_ERROR', 'METADATA_TIMEOUT', 'METADATA_TOO_LARGE'];

  async function fillFromPage() {
    const url = findLink(fillText);
    if (!url || filling) return;

    filling = 'page';
    errors = {};
    // Many shops refuse to answer: the link is worth keeping anyway.
    link = url;
    try {
      let page = null;
      let failure = null;
      try {
        page = await readProductPage(url);
      } catch (error) {
        failure = error;
      }
      applyPage(page);
      if (page?.name) {
        toasts.success(
          $t(page.price_amount == null ? 'modals.add.filledNoPrice' : 'modals.add.filled')
        );
        return;
      }
      if (canUseAi && (!failure || PAGE_FAILURES.includes(failure.code))) {
        filling = 'ai';
        if (await fillUnreadableWithAi(url, Boolean(failure))) return;
      }
      if (failure) showFillError(failure, $t('toasts.error'));
      else toasts.info($t('modals.add.fillEmpty'));
    } finally {
      filling = null;
    }
  }

  async function fillWithAi() {
    if (!fillText.trim() || filling) return;

    filling = 'ai';
    errors = {};

    try {
      // The server reads the page only when it gets the link alone.
      const result = await parseGift(findLink(fillText) ?? fillText.trim(), $locale);

      if (result.name) name = filled.name = result.name;
      if (result.description) description = filled.description = result.description;
      applyAiChoices(result);
      const price = parsePrice(result.price);
      if (price) {
        priceAmount = filled.priceAmount = String(price.amount);
        priceCurrency = price.currency;
      }
      if (result.link) link = result.link;
      if (result.image_url) imageUrl = filled.imageUrl = result.image_url;

      fillText = '';

      toasts.success($t('modals.add.filled'));
    } catch (error) {
      showFillError(error, $t('modals.add.aiError'));
    } finally {
      filling = null;
    }
  }

  function handleFill() {
    // Not fillLink: it is not updated yet when Enter follows the last key at once.
    if (findLink(fillText)) return fillFromPage();
    if (canUseAi) return fillWithAi();
    toasts.error($t('modals.add.needLink'));
  }

  function handleFillPaste(event) {
    const url = findLink(event.clipboardData?.getData('text'));
    if (!url || fillText.trim()) return;
    event.preventDefault();
    fillText = url;
    fillFromPage();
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
    aria-labelledby="modal-title"
    tabindex="-1"
  >
    <!-- Header -->
    <div
      class="relative sticky top-0 z-10 bg-ivory dark:bg-sheet-dark border-b border-black/[0.08] dark:border-white/[0.08] px-5 py-4 sm:px-7"
    >
      <div class="flex items-center justify-between">
        <h2 id="modal-title" class="text-xl font-semibold text-graphite dark:text-dark-text">
          {$t('modals.add.title')}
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
      <!-- Autofill -->
      <div class="border-b border-black/[0.08] pb-5 dark:border-white/[0.10]">
        <label
          for="gift-fill"
          class="mb-2 block text-sm font-medium text-black/70 dark:text-white/70"
        >
          {$t('modals.add.fillSection')}
        </label>
        <div class="flex flex-col gap-2 sm:flex-row">
          <input
            id="gift-fill"
            type="text"
            inputmode={canUseAi ? 'text' : 'url'}
            autocomplete="off"
            bind:value={fillText}
            placeholder={canUseAi
              ? $t('modals.add.aiInputPlaceholder')
              : $t('modals.add.fillPlaceholder')}
            readonly={filling !== null}
            on:paste={handleFillPaste}
            on:keydown={(e) => e.key === 'Enter' && handleFill()}
            class="min-w-0 flex-1 px-4 py-2 max-sm:min-h-11 bg-white dark:bg-white/[0.08] border {designSystem
              .color.neutral.border
              .DEFAULT} dark:border-white/[0.08] rounded-lg text-graphite dark:text-dark-text placeholder-black/40 dark:placeholder-white/40 {designSystem
              .text
              .sm} focus:outline-none focus:ring-2 focus:ring-black/10 focus:border-black/10 transition-all read-only:opacity-50"
          />
          <div class="flex gap-2">
            <button
              on:click={handleFill}
              disabled={filling !== null || !fillText.trim()}
              class="h-11 flex-1 px-5 rounded-lg {designSystem.text.weight.medium} {designSystem
                .text.tracking.tighter} {designSystem.text
                .sm} bg-accent-600 hover:bg-accent-500 text-white transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
            >
              {#if filling === 'page'}
                {$t('modals.add.fillLoading')}
              {:else if filling === 'ai'}
                {$t('modals.add.aiFillButtonLoading')}
              {:else}
                {$t('modals.add.aiFillButton')}
              {/if}
            </button>
            {#if canUseAi && fillLink}
              <button
                on:click={fillWithAi}
                disabled={filling !== null}
                class="h-11 px-4 rounded-lg {designSystem.text.weight.medium} {designSystem.text
                  .sm} {designSystem.color.secondary.bg} {designSystem.color.secondary
                  .bgDark} {designSystem.color.secondary.text} {designSystem.color.secondary
                  .textDark} transition-all disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
              >
                {$t('modals.add.fillWithAi')}
              </button>
            {/if}
          </div>
        </div>
      </div>

      <!-- Name -->
      <div>
        <label
          for="gift-name"
          class="block {designSystem.text.combinations.label} text-black/70 dark:text-white/70 mb-2"
          >{$t('modals.add.name')} *</label
        >
        <input
          id="gift-name"
          type="text"
          bind:value={name}
          placeholder={$t('modals.add.namePlaceholder')}
          class="w-full {designSystem.text.spacing
            .input} bg-white dark:bg-white/[0.08] border {designSystem.color.neutral.border
            .DEFAULT} dark:border-white/[0.08] rounded-lg text-graphite dark:text-dark-text placeholder-black/40 dark:placeholder-white/40 focus:outline-none focus:ring-2 focus:ring-black/10 focus:border-black/10 transition-all"
          class:border-red-500={errors.name}
        />
        {#if errors.name}
          <p class="mt-1 text-sm text-red-400">{errors.name}</p>
        {/if}
      </div>

      <!-- Category & Priority -->
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label
            for="gift-category"
            class="block {designSystem.text.combinations
              .label} text-black/70 dark:text-white/70 mb-[7px]">{$t('modals.add.category')}</label
          >
          <select
            id="gift-category"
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
            for="gift-priority"
            class="block {designSystem.text.combinations
              .label} text-black/70 dark:text-white/70 mb-[7px]">{$t('modals.add.priority')}</label
          >
          <select
            id="gift-priority"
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
          for="gift-description"
          class="block {designSystem.text.combinations
            .label} text-black/70 dark:text-white/70 mb-[7px]">{$t('modals.add.description')}</label
        >
        <textarea
          id="gift-description"
          bind:value={description}
          rows="3"
          placeholder={$t('modals.add.descriptionPlaceholder')}
          class="w-full {designSystem.text.spacing
            .input} bg-white dark:bg-white/[0.08] border {designSystem.color.neutral.border
            .DEFAULT} dark:border-white/[0.08] rounded-lg text-graphite dark:text-dark-text placeholder-black/40 dark:placeholder-white/40 focus:outline-none focus:ring-2 focus:ring-black/10 focus:border-black/10 transition-all resize-none"
          class:border-red-500={errors.description}
        ></textarea>
        {#if errors.description}
          <p class="mt-1 text-sm text-red-400">{errors.description}</p>
        {/if}
      </div>

      <!-- Price & Link -->
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label
            for="gift-price"
            class="block {designSystem.text.combinations
              .label} text-black/70 dark:text-white/70 mb-[7px]">{$t('modals.add.price')}</label
          >
          <div class="flex gap-2">
            <input
              id="gift-price"
              type="number"
              step="0.01"
              bind:value={priceAmount}
              placeholder="0.00"
              class="min-w-0 flex-1 {designSystem.text.spacing
                .input} bg-white dark:bg-white/[0.08] border {designSystem.color.neutral.border
                .DEFAULT} dark:border-white/[0.08] rounded-lg text-graphite dark:text-dark-text placeholder-black/40 dark:placeholder-white/40 focus:outline-none focus:ring-2 focus:ring-black/10 focus:border-black/10 transition-all"
              class:border-red-500={errors.price}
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
          {#if errors.price}
            <p class="mt-1 text-sm text-red-400">{errors.price}</p>
          {/if}
        </div>

        <div>
          <label
            for="gift-link"
            class="block {designSystem.text.combinations
              .label} text-black/70 dark:text-white/70 mb-[7px]">{$t('modals.add.link')}</label
          >
          <input
            id="gift-link"
            type="url"
            bind:value={link}
            placeholder={$t('modals.add.linkPlaceholder')}
            class="w-full {designSystem.text.spacing
              .input} bg-white dark:bg-white/[0.08] border {designSystem.color.neutral.border
              .DEFAULT} dark:border-white/[0.08] rounded-lg text-graphite dark:text-dark-text placeholder-black/40 dark:placeholder-white/40 focus:outline-none focus:ring-2 focus:ring-black/10 focus:border-black/10 transition-all"
            class:border-red-500={errors.link}
          />
          {#if errors.link}
            <p class="mt-1 text-sm text-red-400">{errors.link}</p>
          {/if}
        </div>
      </div>

      <!-- Image URL -->
      <div>
        <label
          for="gift-image"
          class="block {designSystem.text.combinations
            .label} text-black/70 dark:text-white/70 mb-[7px]">{$t('modals.add.image')}</label
        >
        <input
          id="gift-image"
          type="url"
          bind:value={imageUrl}
          placeholder={$t('modals.add.imagePlaceholder')}
          class="w-full {designSystem.text.spacing
            .input} bg-white dark:bg-white/[0.08] border {designSystem.color.neutral.border
            .DEFAULT} dark:border-white/[0.08] rounded-lg text-graphite dark:text-dark-text placeholder-black/40 dark:placeholder-white/40 focus:outline-none focus:ring-2 focus:ring-black/10 focus:border-black/10 transition-all"
          class:border-red-500={errors.imageUrl}
        />
        {#if errors.imageUrl}
          <p class="mt-1 text-sm text-red-400">{errors.imageUrl}</p>
        {/if}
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
