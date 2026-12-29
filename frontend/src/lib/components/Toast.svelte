<script>
  import { fly } from 'svelte/transition';
  import { createEventDispatcher } from 'svelte';
  import Icon from './Icon.svelte';
  import { t } from '../utils/i18n.js';

  export let toast;

  const dispatch = createEventDispatcher();

  // Auto-dismiss timer
  let timer;

  $: if (toast.duration > 0) {
    clearTimeout(timer);
    timer = setTimeout(() => {
      dispatch('remove');
    }, toast.duration);
  }
</script>

<div
  class="flex w-full min-w-0 items-center gap-3 rounded-xl bg-[#2c2c2e] py-1 pl-4 pr-1 text-white shadow-raised dark:bg-[#3a3a3c]"
  transition:fly={{ y: -30, opacity: 0, duration: 250 }}
  role={toast.type === 'error' ? 'alert' : 'status'}
>
  {#if toast.type === 'success'}
    <span class="text-accent-300"><Icon name="check" /></span>
  {:else if toast.type === 'error'}
    <span class="h-2 w-2 shrink-0 rounded-full bg-red-400"></span>
  {/if}
  <span class="min-w-0 flex-1 break-words py-2 text-sm leading-snug">{toast.message}</span>
  <button
    on:click={() => dispatch('remove')}
    class="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white/70 hover:text-white"
    aria-label={$t('actions.close')}
  >
    <Icon name="close" size={16} />
  </button>
</div>
