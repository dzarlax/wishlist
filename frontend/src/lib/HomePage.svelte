<script>
  import { createEventDispatcher } from 'svelte';
  import { fade } from 'svelte/transition';
  import Icon from './components/Icon.svelte';
  import { t } from './utils/i18n.js';
  import { dialogFocus, sheet } from './utils/modal.js';

  export let loading = false;

  const dispatch = createEventDispatcher();
  let showInviteInfo = false;

  const reasonCards = [
    {
      title: 'users.privateHome.reasons.noDuplicates.title',
      body: 'users.privateHome.reasons.noDuplicates.body',
    },
    {
      title: 'users.privateHome.reasons.secret.title',
      body: 'users.privateHome.reasons.secret.body',
    },
    {
      title: 'users.privateHome.reasons.simple.title',
      body: 'users.privateHome.reasons.simple.body',
    },
  ];

  const steps = [
    {
      title: 'users.privateHome.steps.open.title',
      body: 'users.privateHome.steps.open.body',
    },
    {
      title: 'users.privateHome.steps.reserve.title',
      body: 'users.privateHome.steps.reserve.body',
    },
    {
      title: 'users.privateHome.steps.celebrate.title',
      body: 'users.privateHome.steps.celebrate.body',
    },
  ];

  const previewGifts = [
    {
      title: 'users.privateHome.mockup.gift1.title',
      status: 'users.privateHome.mockup.available',
    },
    {
      title: 'users.privateHome.mockup.gift2.title',
      status: 'users.privateHome.mockup.reserved',
    },
    {
      title: 'users.privateHome.mockup.gift3.title',
      status: 'users.privateHome.mockup.purchased',
    },
  ];

  const currentYear = new Date().getFullYear();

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

<div class="mx-auto flex w-full max-w-5xl flex-col gap-12 pb-6 pt-4 sm:gap-16 sm:pt-10">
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
      <div class="mt-7 flex flex-col gap-3 sm:flex-row">
        <button
          type="button"
          on:click={openLogin}
          class="h-12 rounded-full bg-accent-600 px-6 font-semibold text-white transition-colors hover:bg-accent-500 dark:bg-accent-500 dark:hover:bg-accent-400"
        >
          {$t('users.privateHome.cta.login')}
        </button>
        <button
          type="button"
          on:click={openInviteInfo}
          class="h-12 rounded-full bg-black/[0.06] px-6 font-medium text-graphite transition-colors hover:bg-black/[0.10] dark:bg-white/[0.12] dark:text-dark-text dark:hover:bg-white/[0.18]"
        >
          {$t('users.privateHome.cta.invite')}
        </button>
      </div>
      {#if loading}
        <p class="mt-4 text-sm text-black/60 dark:text-white/60">{$t('app.loading')}</p>
      {/if}
    </div>

    <figure>
      <figcaption class="mb-2 px-4 text-sm text-black/60 dark:text-white/60">
        {$t('users.privateHome.mockup.label')}
      </figcaption>
      <ul
        class="divide-y divide-black/[0.08] rounded-xl bg-white px-4 dark:divide-white/[0.10] dark:bg-sheet-dark"
      >
        {#each previewGifts as gift (gift.title)}
          <li class="flex min-h-16 items-center justify-between gap-4 py-3">
            <span class="min-w-0 text-graphite dark:text-dark-text">{$t(gift.title)}</span>
            <span class="shrink-0 text-sm text-black/60 dark:text-white/60">{$t(gift.status)}</span>
          </li>
        {/each}
      </ul>
    </figure>
  </section>

  <section class="px-1">
    <h2 class="text-2xl font-bold text-graphite dark:text-dark-text">
      {$t('users.privateHome.how.title')}
    </h2>
    <ol class="mt-5 grid gap-6 sm:grid-cols-3 sm:gap-8">
      {#each steps as step, index (step.title)}
        <li>
          <h3 class="font-semibold text-graphite dark:text-dark-text">
            {index + 1}. {$t(step.title)}
          </h3>
          <p class="mt-1 leading-relaxed text-black/65 dark:text-white/65">{$t(step.body)}</p>
        </li>
      {/each}
    </ol>
  </section>

  <section class="px-1">
    <h2 class="text-2xl font-bold text-graphite dark:text-dark-text">
      {$t('users.privateHome.why.title')}
    </h2>
    <dl class="mt-5 grid gap-6 sm:grid-cols-3 sm:gap-8">
      {#each reasonCards as reason (reason.title)}
        <div>
          <dt class="font-semibold text-graphite dark:text-dark-text">{$t(reason.title)}</dt>
          <dd class="mt-1 leading-relaxed text-black/65 dark:text-white/65">{$t(reason.body)}</dd>
        </div>
      {/each}
    </dl>
  </section>

  <section class="px-1">
    <h2 class="text-2xl font-bold text-graphite dark:text-dark-text">
      {$t('users.privateHome.access.title')}
    </h2>
    <dl class="mt-5 grid gap-6 sm:grid-cols-2 sm:gap-8">
      {#each ['owner', 'guest'] as role (role)}
        <div>
          <dt class="font-semibold text-graphite dark:text-dark-text">
            {$t(`users.privateHome.access.${role}Title`)}
          </dt>
          <dd class="mt-1 leading-relaxed text-black/65 dark:text-white/65">
            {$t(`users.privateHome.access.${role}Body`)}
          </dd>
        </div>
      {/each}
    </dl>
  </section>

  <footer class="px-1 text-sm text-black/60 dark:text-white/60">
    {$t('users.privateHome.footer.tagline', { year: currentYear })}
  </footer>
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
      class="w-full max-w-[var(--width-modal)] rounded-modal bg-ivory shadow-raised dark:bg-sheet-dark"
      transition:sheet
      {@attach dialogFocus}
      role="dialog"
      aria-modal="true"
      aria-labelledby="invite-info-title"
      tabindex="-1"
    >
      <div class="p-5 sm:p-7">
        <div class="flex items-start justify-between gap-4">
          <div>
            <h2
              id="invite-info-title"
              class="mt-2 text-2xl font-medium leading-tight text-graphite dark:text-dark-text"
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

        <p class="mt-4 text-sm leading-relaxed text-black/64 dark:text-white/64">
          {$t('users.privateHome.inviteModal.body')}
        </p>

        <div class="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div class="rounded-[8px] bg-white p-4 dark:bg-white/[0.05]">
            <p class="text-sm font-medium text-graphite dark:text-dark-text">
              {$t('users.privateHome.inviteModal.ownerTitle')}
            </p>
            <p class="mt-2 text-sm leading-relaxed text-black/60 dark:text-white/60">
              {$t('users.privateHome.inviteModal.ownerBody')}
            </p>
          </div>
          <div class="rounded-[8px] bg-white p-4 dark:bg-white/[0.05]">
            <p class="text-sm font-medium text-graphite dark:text-dark-text">
              {$t('users.privateHome.inviteModal.guestTitle')}
            </p>
            <p class="mt-2 text-sm leading-relaxed text-black/60 dark:text-white/60">
              {$t('users.privateHome.inviteModal.guestBody')}
            </p>
          </div>
        </div>

        <div class="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-end">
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
