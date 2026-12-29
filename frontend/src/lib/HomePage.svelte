<script>
  import { createEventDispatcher } from 'svelte';
  import { fade } from 'svelte/transition';
  import GiftShelf from './GiftShelf.svelte';
  import HomeFeatures from './HomeFeatures.svelte';
  import WishlistDemo from './WishlistDemo.svelte';
  import Icon from './components/Icon.svelte';
  import { t } from './utils/i18n.js';
  import { dialogFocus, sheet } from './utils/modal.js';

  const dispatch = createEventDispatcher();
  let showInviteInfo = false;

  const joinSteps = ['ask', 'open', 'add'];
  const questions = ['account', 'secret', 'change', 'money'];

  function openLogin() {
    showInviteInfo = false;
    dispatch('login');
  }

  function openInviteInfo() {
    showInviteInfo = true;
  }

  function closeInviteInfo() {
    showInviteInfo = false;
  }

  function handleKeydown(event) {
    if (event.key === 'Escape') closeInviteInfo();
  }
</script>

<svelte:window on:keydown={handleKeydown} />

<div class="mx-auto flex w-full max-w-5xl flex-col gap-16 pb-6 pt-4 sm:gap-24 sm:pt-10">
  <section class="grid items-center gap-8 lg:grid-cols-2 lg:gap-14">
    <div class="px-1">
      <h2
        class="text-balance text-3xl font-bold leading-tight text-graphite dark:text-dark-text sm:text-5xl"
      >
        {$t('users.privateHome.title')}
      </h2>
      <p class="mt-4 leading-relaxed text-black/65 dark:text-white/65 sm:text-lg">
        {$t('users.privateHome.subtitle')}
      </p>
      <div class="mt-7 flex flex-wrap gap-2 sm:gap-3">
        <button
          type="button"
          on:click={openLogin}
          class="h-12 rounded-full bg-accent-600 px-5 sm:px-6 font-semibold text-white transition-colors hover:bg-accent-500 dark:bg-accent-500 dark:hover:bg-accent-400"
        >
          {$t('users.privateHome.cta.login')}
        </button>
        <button
          type="button"
          on:click={openInviteInfo}
          class="h-12 rounded-full bg-black/[0.06] px-5 sm:px-6 font-medium text-graphite transition-colors hover:bg-black/[0.10] dark:bg-white/[0.12] dark:text-dark-text dark:hover:bg-white/[0.18]"
        >
          {$t('users.privateHome.cta.invite')}
        </button>
      </div>
    </div>

    <GiftShelf />
  </section>

  <section>
    <WishlistDemo />
  </section>

  <HomeFeatures />

  <section class="lg:grid lg:grid-cols-[1fr_2fr] lg:gap-14">
    <h2 class="px-1 text-2xl font-bold text-graphite dark:text-dark-text sm:text-3xl">
      {$t('users.privateHome.faq.title')}
    </h2>
    <div
      class="mt-5 divide-y divide-black/[0.08] rounded-2xl bg-white px-4 dark:divide-white/[0.10] dark:bg-sheet-dark sm:px-6 lg:mt-0"
    >
      {#each questions as question (question)}
        <details class="group">
          <summary
            class="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 font-medium text-graphite dark:text-dark-text [&::-webkit-details-marker]:hidden"
          >
            {$t(`users.privateHome.faq.${question}.q`)}
            <span
              class="text-black/45 transition-transform group-open:rotate-180 dark:text-white/50"
              ><Icon name="down" /></span
            >
          </summary>
          <p class="max-w-[60ch] pb-4 leading-relaxed text-black/65 dark:text-white/65">
            {$t(`users.privateHome.faq.${question}.a`)}
          </p>
        </details>
      {/each}
    </div>
  </section>

  <section class="cover-0 finale rounded-2xl px-5 py-10 text-center text-white sm:py-14">
    <h2 class="text-balance text-2xl font-bold sm:text-4xl">
      {$t('users.privateHome.finale.title')}
    </h2>
    <p class="mx-auto mt-3 max-w-[32rem] leading-relaxed">
      {$t('users.privateHome.finale.body')}
    </p>
    <button
      type="button"
      on:click={openInviteInfo}
      class="mt-6 h-12 rounded-full bg-white px-6 font-semibold text-graphite transition-colors hover:bg-white/90"
    >
      {$t('users.privateHome.cta.invite')}
    </button>
  </section>
</div>

{#if showInviteInfo}
  <div
    class="modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
    transition:fade={{ duration: 200 }}
    role="button"
    tabindex="-1"
    aria-label={$t('users.privateHome.inviteModal.close')}
    on:click={(event) => {
      if (event.currentTarget === event.target) closeInviteInfo();
    }}
    on:keydown={handleKeydown}
  >
    <div
      class="max-h-[calc(100dvh-2rem)] w-full max-w-[var(--width-modal)] overflow-y-auto rounded-modal bg-ivory shadow-raised dark:bg-sheet-dark"
      transition:sheet
      {@attach dialogFocus}
      role="dialog"
      aria-modal="true"
      aria-labelledby="invite-info-title"
      tabindex="-1"
    >
      <div class="px-5 pb-5 pt-4 sm:p-7">
        <div class="flex items-start justify-between gap-4">
          <div>
            <h2
              id="invite-info-title"
              class="pt-2 text-xl font-semibold leading-tight text-graphite sm:text-2xl dark:text-dark-text"
            >
              {$t('users.privateHome.inviteModal.title')}
            </h2>
          </div>
          <button
            type="button"
            on:click={closeInviteInfo}
            class="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-black/[0.06] text-graphite dark:bg-white/[0.10] dark:text-dark-text sm:h-9 sm:w-9"
            aria-label={$t('users.privateHome.inviteModal.close')}
            ><Icon name="close" size={18} /></button
          >
        </div>

        <ol class="mt-4 space-y-4 sm:mt-6 sm:space-y-5">
          {#each joinSteps as step, index (step)}
            <li class="flex gap-4">
              <span
                class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent-600 font-semibold text-white dark:bg-accent-500"
                aria-hidden="true">{index + 1}</span
              >
              <div class="min-w-0 pt-0.5">
                <h3 class="font-semibold text-graphite dark:text-dark-text">
                  {$t(`users.privateHome.inviteModal.steps.${step}.title`)}
                </h3>
                <p class="mt-1 leading-relaxed text-black/65 dark:text-white/65">
                  {$t(`users.privateHome.inviteModal.steps.${step}.body`, {
                    menu: $t('inviteFriend.title'),
                  })}
                </p>
              </div>
            </li>
          {/each}
        </ol>

        <div class="mt-5 rounded-xl bg-white p-4 dark:bg-white/[0.08]">
          <h3 class="font-semibold text-graphite dark:text-dark-text">
            {$t('users.privateHome.inviteModal.guestTitle')}
          </h3>
          <p class="mt-1 leading-relaxed text-black/65 dark:text-white/65">
            {$t('users.privateHome.inviteModal.guestBody')}
          </p>
        </div>

        <div class="mt-5 flex gap-3 max-sm:[&>button]:flex-1 sm:mt-6 sm:justify-end">
          <button
            type="button"
            on:click={closeInviteInfo}
            class="inline-flex h-11 items-center justify-center rounded-full border border-black/[0.08] bg-white px-5 text-sm font-medium text-graphite transition-all hover:bg-black/[0.04] dark:border-white/[0.08] dark:bg-white/[0.05] dark:text-dark-text dark:hover:bg-white/[0.08]"
          >
            {$t('users.privateHome.inviteModal.close')}
          </button>
          <button
            type="button"
            on:click={openLogin}
            class="inline-flex h-11 items-center justify-center rounded-full bg-accent-600 px-5 text-sm font-medium text-white transition-all hover:bg-accent-500 dark:bg-accent-500 dark:hover:bg-accent-400"
          >
            {$t('users.privateHome.cta.login')}
          </button>
        </div>
      </div>
    </div>
  </div>
{/if}

<style>
  .finale {
    background: var(--cover);
  }
</style>
