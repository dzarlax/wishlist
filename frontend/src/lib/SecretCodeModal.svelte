<script>
  import { createEventDispatcher, onMount } from 'svelte';
  import { fade } from 'svelte/transition';
  import { t } from './utils/i18n.js';
  import { designSystem } from './utils/design-system.js';
  import { isBackdropActivation, isInputEnter, dialogFocus, sheet } from './utils/modal.js';

  export let title = '';
  export let description = '';

  const dispatch = createEventDispatcher();

  let secretCode = '';
  let secretCodeInput;
  let submitted = false;

  onMount(() => {
    secretCodeInput?.focus();
  });

  function handleSubmit() {
    if (submitted || !secretCode.trim()) return;
    submitted = true;
    dispatch('submit', { secretCode: secretCode.trim() });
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
    if (isInputEnter(event)) handleSubmit();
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
    aria-labelledby="secret-code-modal-title"
    tabindex="-1"
  >
    <div
      class="relative px-5 py-4 sm:px-7 border-b {designSystem.color.neutral.border
        .DEFAULT} dark:border-white/[0.08]"
    >
      <h2
        id="secret-code-modal-title"
        class="text-xl font-semibold text-graphite dark:text-dark-text"
      >
        {title}
      </h2>
    </div>

    <div class="p-5 sm:px-7 space-y-4">
      {#if description}
        <p class="{designSystem.text.sm} text-black/70 dark:text-white/70">{description}</p>
      {/if}
      <input
        type="text"
        bind:this={secretCodeInput}
        bind:value={secretCode}
        placeholder={$t('modals.secretCode.placeholder')}
        class="w-full {designSystem.text.spacing
          .input} bg-white dark:bg-white/[0.08] border {designSystem.color.neutral.border
          .DEFAULT} dark:border-white/[0.08] rounded-lg text-graphite dark:text-dark-text placeholder-black/40 dark:placeholder-white/40 focus:outline-none focus:ring-2 focus:ring-black/10 focus:border-black/10 transition-all"
      />
    </div>

    <div
      class="px-5 py-4 sm:px-7 border-t {designSystem.color.neutral.border
        .DEFAULT} dark:border-white/[0.08] flex gap-3 justify-end max-sm:[&>button]:h-12 max-sm:[&>button]:flex-1"
    >
      <button
        on:click={() => dispatch('close')}
        class="px-4 py-2 rounded-lg {designSystem.text.weight
          .semibold} text-graphite dark:text-dark-text {designSystem.color.neutral.background
          .surface} {designSystem.color.neutral.background
          .surfaceDark} hover:bg-[#d8d6d3] dark:hover:bg-[#25292d] transition-all duration-300"
      >
        {$t('actions.cancel')}
      </button>
      <button
        on:click={handleSubmit}
        disabled={!secretCode.trim()}
        class="px-4 py-2 rounded-lg {designSystem.text.weight
          .semibold} text-white bg-graphite dark:bg-black hover:bg-black dark:hover:bg-black transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {$t('actions.confirm')}
      </button>
    </div>
  </div>
</div>
