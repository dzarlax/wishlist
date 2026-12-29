<script>
  import { toasts } from '../stores/toasts.js';
  import Toast from './Toast.svelte';

  function removeToast(id) {
    toasts.remove(id);
  }
</script>

{#if $toasts.length > 0}
  <div
    class="fixed top-[calc(env(safe-area-inset-top)+1rem)] inset-x-0 z-[100] flex flex-col items-center gap-2 pointer-events-none"
  >
    {#each $toasts as toast (toast.id)}
      <div
        class="pointer-events-auto w-[90vw] max-w-[24rem]"
        on:remove={() => removeToast(toast.id)}
      >
        <Toast {toast} on:remove={() => removeToast(toast.id)} />
      </div>
    {/each}
  </div>
{/if}
