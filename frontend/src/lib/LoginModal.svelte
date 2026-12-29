<script>
  import { createEventDispatcher } from 'svelte';
  import { fade } from 'svelte/transition';
  import { toasts } from './stores/toasts.js';
  import { auth } from './stores/auth.js';
  import { t } from './utils/i18n.js';
  import { designSystem } from './utils/design-system.js';
  import { isBackdropActivation, isInputEnter, dialogFocus, sheet } from './utils/modal.js';

  export let userSlug = null;

  const dispatch = createEventDispatcher();

  let password = '';
  let wishlistAddress = '';
  let loading = false;
  let ssoConfig = { sso: false };

  auth.ssoConfig.subscribe((val) => {
    ssoConfig = val || { sso: false };
  });

  function normalizeUsername(value) {
    return value.trim().replace(/^@/, '').toLowerCase();
  }

  async function handlePasswordLogin() {
    const slug = userSlug || normalizeUsername(wishlistAddress);
    if (loading || !password.trim() || !slug) return;
    loading = true;

    try {
      const user = await auth.loginWithPassword(slug, password);
      toasts.success($t('auth.loginSuccess'));
      dispatch('authenticated', user);
    } catch (error) {
      toasts.error(error.message || $t('auth.loginFailed'));
    } finally {
      loading = false;
    }
  }

  function handleSsoLogin() {
    // Direct navigation — must use assign to escape the modal/SPA
    window.location.assign('/api/auth/sso/redirect');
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
    if (isInputEnter(event)) handlePasswordLogin();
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
    class="bg-ivory dark:bg-sheet-dark rounded-modal shadow-raised w-full max-w-[var(--width-modal)] scrollbar-hide"
    transition:sheet
    {@attach dialogFocus}
    role="dialog"
    aria-modal="true"
    aria-labelledby="login-modal-title"
    tabindex="-1"
  >
    <!-- Header -->
    <div
      class="relative px-5 py-4 sm:px-7 border-b {designSystem.color.neutral.border
        .DEFAULT} dark:border-white/[0.08]"
    >
      <h2 id="login-modal-title" class="text-xl font-semibold text-graphite dark:text-dark-text">
        {$t('auth.login')}
      </h2>
    </div>

    <!-- Body -->
    <div class="p-5 sm:px-7 space-y-5">
      {#if ssoConfig.sso}
        <!-- SSO Button -->
        <button
          on:click={handleSsoLogin}
          class="w-full py-3 px-4 rounded-lg {designSystem.text.weight
            .semibold} text-white bg-accent-600 hover:bg-accent-500 transition-all duration-300"
        >
          {$t('auth.loginWithSso')}
        </button>

        <div class="flex items-center gap-3">
          <div class="flex-1 h-px bg-black/10 dark:bg-white/10"></div>
          <span class="{designSystem.text.xs} text-black/60 dark:text-white/60"
            >{$t('auth.or')}</span
          >
          <div class="flex-1 h-px bg-black/10 dark:bg-white/10"></div>
        </div>
      {/if}

      <!-- Password Input -->
      {#if !userSlug}
        <div>
          <label
            for="wishlist-address"
            class="block {designSystem.text.combinations
              .label} text-black/70 dark:text-white/70 mb-2"
          >
            {$t('auth.wishlistAddress')} *
          </label>
          <input
            id="wishlist-address"
            type="text"
            bind:value={wishlistAddress}
            placeholder={$t('auth.wishlistAddressPlaceholder')}
            disabled={loading}
            autocomplete="username"
            class="w-full {designSystem.text.spacing
              .input} bg-white dark:bg-white/[0.08] border {designSystem.color.neutral.border
              .DEFAULT} dark:border-white/[0.08] rounded-lg text-graphite dark:text-dark-text placeholder-black/40 dark:placeholder-white/40 focus:outline-none focus:ring-2 focus:ring-black/10 focus:border-black/10 transition-all disabled:opacity-50"
          />
        </div>
      {/if}

      <div>
        <label
          for="auth-password"
          class="block {designSystem.text.combinations.label} text-black/70 dark:text-white/70 mb-2"
        >
          {$t('auth.password')} *
        </label>
        <input
          id="auth-password"
          type="password"
          bind:value={password}
          placeholder="••••••••"
          disabled={loading}
          autocomplete="current-password"
          class="w-full {designSystem.text.spacing
            .input} bg-white dark:bg-white/[0.08] border {designSystem.color.neutral.border
            .DEFAULT} dark:border-white/[0.08] rounded-lg text-graphite dark:text-dark-text placeholder-black/40 dark:placeholder-white/40 focus:outline-none focus:ring-2 focus:ring-black/10 focus:border-black/10 transition-all disabled:opacity-50"
        />
      </div>
    </div>

    <!-- Footer -->
    <div
      class="px-5 py-4 sm:px-7 border-t {designSystem.color.neutral.border
        .DEFAULT} dark:border-white/[0.08] flex gap-3 justify-end max-sm:[&>button]:h-12 max-sm:[&>button]:flex-1"
    >
      <button
        on:click={() => dispatch('close')}
        disabled={loading}
        class="px-4 py-2 rounded-lg {designSystem.text.weight
          .semibold} text-graphite dark:text-dark-text hover:text-black dark:hover:text-white {designSystem
          .color.neutral.background.surface} {designSystem.color.neutral.background
          .surfaceDark} hover:bg-[#d8d6d3] dark:hover:bg-[#25292d] transition-all duration-300 disabled:opacity-50"
      >
        {$t('actions.cancel')}
      </button>
      <button
        on:click={handlePasswordLogin}
        disabled={loading || !password.trim() || (!userSlug && !wishlistAddress.trim())}
        class="px-4 py-2 rounded-lg {designSystem.text.weight
          .semibold} text-white bg-graphite dark:bg-black hover:bg-black dark:hover:bg-black transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {loading ? $t('app.loading') : $t('auth.login')}
      </button>
    </div>
  </div>
</div>
