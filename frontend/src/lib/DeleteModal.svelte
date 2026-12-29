<script>
  import { createEventDispatcher } from 'svelte';
  import { fade } from 'svelte/transition';
  import { t } from './utils/i18n.js';
  import { deleteUserGift } from './utils/api.js';
  import { toasts } from './stores/toasts.js';
  import { designSystem } from './utils/design-system.js';
  import { isBackdropActivation, dialogFocus, sheet } from './utils/modal.js';

  export let gift;
  export let userSlug = null;

  const dispatch = createEventDispatcher();

  let loading = false;
  let error = '';

  async function handleDelete() {
    error = '';
    loading = true;

    try {
      await deleteUserGift(userSlug, gift.id);
      toasts.success($t('toasts.deleted'));
      dispatch('deleted');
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

  function handleBackdropKeydown(event) {
    if (!isBackdropActivation(event)) return;
    event.preventDefault();
    dispatch('close');
  }

  function handleKeydown(event) {
    if (event.key === 'Escape') dispatch('close');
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
    class="bg-ivory dark:bg-sheet-dark rounded-modal shadow-raised w-full max-w-[var(--width-modal)]"
    transition:sheet
    {@attach dialogFocus}
    role="dialog"
    aria-modal="true"
    aria-labelledby="delete-modal-title"
    tabindex="-1"
  >
    <div
      class="relative px-5 py-4 sm:px-7 border-b {designSystem.color.neutral.border
        .DEFAULT} dark:border-white/[0.08]"
    >
      <h2 id="delete-modal-title" class="text-xl font-semibold text-graphite dark:text-dark-text">
        {$t('modals.delete.title')}
      </h2>
    </div>

    <div class="p-5 sm:px-7 space-y-5">
      {#if error}
        <div
          class="bg-red-500/10 border border-red-500/30 rounded-[4px] px-4 py-3 text-sm text-red-300"
        >
          {error}
        </div>
      {/if}

      <p class="text-black/70 dark:text-white/70">
        {$t('modals.delete.confirm', { name: gift.name })}
      </p>
    </div>

    <div
      class="px-5 py-4 sm:px-7 border-t {designSystem.color.neutral.border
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
        on:click={handleDelete}
        disabled={loading}
        class="h-10 px-4 rounded-full font-medium text-white bg-red-600 dark:bg-red-500 hover:bg-red-500 dark:hover:bg-red-400 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {loading ? $t('app.loading') : $t('actions.delete')}
      </button>
    </div>
  </div>
</div>
