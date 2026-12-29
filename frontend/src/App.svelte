<script>
  import { onMount, onDestroy } from 'svelte';
  import { slide } from 'svelte/transition';
  import { toasts } from './lib/stores/toasts.js';
  import { theme } from './lib/stores/theme.js';
  import { locale } from './lib/stores/locale.js';
  import { auth } from './lib/stores/auth.js';
  import {
    fetchUsers,
    fetchUserGifts,
    fetchCategories,
    fetchPriorities,
    purchaseUserGift,
    unreserveUserGift,
    giftUserGift,
  } from './lib/utils/api.js';
  import GiftCard from './lib/GiftCard.svelte';
  import AddGiftModal from './lib/AddGiftModal.svelte';
  import EditGiftModal from './lib/EditGiftModal.svelte';
  import ReserveModal from './lib/ReserveModal.svelte';
  import DeleteModal from './lib/DeleteModal.svelte';
  import ViewGiftModal from './lib/ViewGiftModal.svelte';
  import LoginModal from './lib/LoginModal.svelte';
  import InviteRegistration from './lib/InviteRegistration.svelte';
  import PasswordReset from './lib/PasswordReset.svelte';
  import SecretCodeModal from './lib/SecretCodeModal.svelte';
  import SettingsModal from './lib/SettingsModal.svelte';
  import HomePage from './lib/HomePage.svelte';
  import ToastContainer from './lib/components/ToastContainer.svelte';
  import { t } from './lib/utils/i18n.js';

  let currentTheme = 'dark';
  theme.subscribe((value) => {
    currentTheme = value;
  });

  // Auth state — subscribe to individual stores
  let isAuthenticated = false;
  let authUser = null;
  let authLoading = true;

  auth.isAuthenticated.subscribe((val) => {
    isAuthenticated = val;
  });
  auth.user.subscribe((val) => {
    authUser = val;
  });
  auth.loading.subscribe((val) => {
    authLoading = val;
  });

  // Check if current user is the owner (authenticated user matches current wishlist user)
  $: isOwner = isAuthenticated && currentUser && authUser && authUser.id === currentUser.id;

  // Multi-user state
  let users = [];
  let currentUser = null;
  let inviteToken = null;
  let passwordResetToken = null;
  const resetPasswordHash = '#/reset-password/';
  let usersLoading = true;

  let gifts = [];
  let loading = true;
  let showAddModal = false;
  let showEditModal = false;
  let showReserveModal = false;
  let showDeleteModal = false;
  let showViewModal = false;
  let showLoginModal = false;
  let showSettingsModal = false;
  let showHeaderMenu = false;
  let headerMenuEl;

  // Secret code modal state
  let showSecretCodeModal = false;
  let secretCodeAction = null; // 'purchased' or 'unreserve'
  let secretCodeGift = null;

  let selectedGift = null;

  // Filter and search state
  let searchQuery = '';
  let selectedCategory = '';
  let selectedStatus = '';
  let selectedPriority = '';
  let sortBy = 'priority';
  let showPurchased = false;
  let guestReservationIds = [];

  // Reference data from API
  let categoriesList = [];
  let prioritiesList = [];

  async function loadReferenceData() {
    try {
      [categoriesList, prioritiesList] = await Promise.all([
        fetchCategories($locale),
        fetchPriorities($locale),
      ]);
    } catch {
      // Fallback — empty lists, filters won't show
    }
  }

  $: ($locale, loadReferenceData());

  // Hash-based routing
  function getSlugFromHash() {
    const hash = window.location.hash;
    if (hash.startsWith('#/invite/')) return null;
    const match = hash.match(/^#\/(.+)$/);
    return match ? match[1] : null;
  }

  function getInviteTokenFromHash() {
    const hash = window.location.hash;
    const match = hash.match(/^#\/invite\/(.+)$/);
    return match ? decodeURIComponent(match[1]) : null;
  }

  function navigateToUser(user) {
    window.location.hash = `#/${user.slug}`;
  }

  function navigateToUserList() {
    window.location.hash = '';
  }

  function upsertUser(user) {
    if (!user?.slug) return;
    const existingIndex = users.findIndex((item) => item.slug === user.slug);
    if (existingIndex === -1) {
      users = [...users, user];
      return;
    }

    users = users.map((item, index) => (index === existingIndex ? { ...item, ...user } : item));
  }

  function handleHashChange() {
    const hash = window.location.hash;
    if (hash.startsWith(resetPasswordHash)) {
      inviteToken = null;
      showSettingsModal = false;
      showLoginModal = false;
      if (hash !== resetPasswordHash) {
        passwordResetToken = hash.slice(resetPasswordHash.length);
        window.history.replaceState(window.history.state, '', resetPasswordHash);
      } else {
        passwordResetToken ??= '';
      }
      currentUser = null;
      guestReservationIds = [];
      gifts = [];
      return;
    }

    passwordResetToken = null;
    if (hash.startsWith('#/login-error')) {
      window.history.replaceState(window.history.state, '', window.location.pathname);
      toasts.error(
        $t(hash.includes('rate_limited') ? 'serverErrors.RATE_LIMITED' : 'auth.ssoFailed')
      );
    }
    inviteToken = getInviteTokenFromHash();
    if (inviteToken) {
      currentUser = null;
      gifts = [];
      return;
    }

    const slug = getSlugFromHash();
    if (slug && users.length > 0) {
      const user = users.find((u) => u.slug === slug);
      if (user) {
        currentUser = user;
        loadGuestReservations(user.slug);
        loadGifts();
        return;
      }
    }
    currentUser = null;
    guestReservationIds = [];
    gifts = [];
  }

  function closePasswordReset() {
    window.history.replaceState(
      window.history.state,
      '',
      window.location.pathname + window.location.search
    );
    handleHashChange();
  }

  onMount(async () => {
    if (window.location.hash.startsWith(resetPasswordHash)) handleHashChange();
    await auth.init();
    await loadUsers();
    await loadReferenceData();
    handleHashChange();
    window.addEventListener('hashchange', handleHashChange);
  });

  onDestroy(() => {
    if (typeof window !== 'undefined') {
      window.removeEventListener('hashchange', handleHashChange);
    }
  });

  async function loadUsers() {
    usersLoading = true;
    try {
      users = await fetchUsers();
    } catch (error) {
      console.error('Error loading users:', error);
      users = [];
    } finally {
      usersLoading = false;
    }
  }

  async function loadGifts() {
    if (!currentUser) return;
    loading = true;
    try {
      gifts = await fetchUserGifts(currentUser.slug);
    } catch (error) {
      toasts.error($t('app.error'));
      console.error('Error loading gifts:', error);
    } finally {
      loading = false;
    }
  }

  // Helper to get priority code with fallback
  function getPriorityCode(gift) {
    return gift.priority_code || 'medium';
  }

  // Get grid span based on priority (Bento Grid logic)
  function getCardSpan(gift) {
    const priority = getPriorityCode(gift);
    const isLarge = priority === 'hot';
    return { isLarge, colSpan: isLarge ? 'lg:col-span-2' : '' };
  }

  // Priority order for sorting (from API sort_order)
  function getPriorityOrder(priorityCode) {
    const prio = prioritiesList.find((p) => p.code === priorityCode);
    return prio ? prio.sort_order : 99;
  }

  // Split gifts into active and gifted (archive)
  $: activeGifts = gifts.filter((gift) => gift.status !== 'gifted');
  $: giftedGifts = gifts.filter((gift) => gift.status === 'gifted');

  $: sortedGiftedGifts = [...giftedGifts].sort((a, b) => {
    const dateA = new Date(a.reserved_at || a.created_at).getTime();
    const dateB = new Date(b.reserved_at || b.created_at).getTime();
    return dateB - dateA;
  });

  $: filteredGifts = activeGifts.filter((gift) => {
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      const matchesName = gift.name?.toLowerCase().includes(query);
      const matchesDesc = gift.description?.toLowerCase().includes(query);
      if (!matchesName && !matchesDesc) return false;
    }
    if (selectedCategory && gift.category_code !== selectedCategory) return false;
    if (selectedStatus && gift.status !== selectedStatus) return false;
    if (selectedPriority && getPriorityCode(gift) !== selectedPriority) return false;
    return true;
  });

  $: sortedGifts = [...filteredGifts].sort((a, b) => {
    switch (sortBy) {
      case 'priority': {
        const pa = getPriorityOrder(getPriorityCode(a));
        const pb = getPriorityOrder(getPriorityCode(b));
        if (pa !== pb) return pa - pb;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      }
      case 'name':
        return a.name.localeCompare(b.name);
      case 'price': {
        const priceA = a.price_rsd ?? Infinity;
        const priceB = b.price_rsd ?? Infinity;
        return priceA - priceB;
      }
      case 'created_at':
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      default:
        return 0;
    }
  });

  function clearFilters() {
    searchQuery = '';
    selectedCategory = '';
    selectedStatus = '';
    selectedPriority = '';
    sortBy = 'priority';
  }

  function getGuestReservationsKey(slug) {
    return `wishlist_guest_reservations:${slug}`;
  }

  function loadGuestReservations(slug) {
    if (!slug) {
      guestReservationIds = [];
      return;
    }

    try {
      guestReservationIds = JSON.parse(localStorage.getItem(getGuestReservationsKey(slug)) || '[]');
    } catch {
      guestReservationIds = [];
    }
  }

  function saveGuestReservations(slug, ids) {
    guestReservationIds = [...new Set(ids.map(String))];
    if (slug) {
      localStorage.setItem(getGuestReservationsKey(slug), JSON.stringify(guestReservationIds));
    }
  }

  function rememberGuestReservation(giftId) {
    if (!currentUser) return;
    saveGuestReservations(currentUser.slug, [...guestReservationIds, String(giftId)]);
  }

  function forgetGuestReservation(giftId) {
    if (!currentUser) return;
    saveGuestReservations(
      currentUser.slug,
      guestReservationIds.filter((id) => id !== String(giftId))
    );
  }

  function isGuestReservationOwner(gift) {
    return !isOwner && guestReservationIds.includes(String(gift.id));
  }

  function closeHeaderMenu() {
    showHeaderMenu = false;
  }

  function handleHeaderMenuClickOutside(event) {
    if (headerMenuEl && !headerMenuEl.contains(event.target)) {
      closeHeaderMenu();
    }
  }

  function handleHeaderMenuKeydown(event) {
    if (event.key === 'Escape') {
      closeHeaderMenu();
    }
  }

  function openAddModal() {
    if (!currentUser || !isOwner) return;
    showAddModal = true;
  }

  function openEditModal(gift) {
    if (!isOwner) return;
    selectedGift = gift;
    showEditModal = true;
  }

  function openReserveModal(gift) {
    if (isOwner) return;
    selectedGift = gift;
    showReserveModal = true;
  }

  function openDeleteModal(gift) {
    if (!isOwner) return;
    selectedGift = gift;
    showDeleteModal = true;
  }

  function openViewModal(gift) {
    selectedGift = gift;
    showViewModal = true;
  }

  // Secret code actions (replacing browser prompt())
  function requestSecretCode(gift, action) {
    secretCodeGift = gift;
    secretCodeAction = action;
    showSecretCodeModal = true;
  }

  async function handleSecretCodeSubmit(event) {
    const { secretCode } = event.detail;
    showSecretCodeModal = false;

    if (!secretCodeGift || !secretCodeAction) return;

    try {
      const giftId = secretCodeGift.id;
      const slug = currentUser.slug;

      if (secretCodeAction === 'purchased') {
        await purchaseUserGift(slug, giftId, { secret_code: secretCode });
      } else if (secretCodeAction === 'unreserve') {
        await unreserveUserGift(slug, giftId, { secret_code: secretCode });
        forgetGuestReservation(giftId);
      }

      loadGifts();
    } catch (error) {
      toasts.error(error.message || $t('toasts.error'));
    } finally {
      secretCodeGift = null;
      secretCodeAction = null;
    }
  }

  async function handleMarkGifted(gift) {
    try {
      await giftUserGift(currentUser.slug, gift.id);
      toasts.success($t('toasts.markedGifted'));
      loadGifts();
    } catch (error) {
      toasts.error(error.message || $t('toasts.error'));
    }
  }

  function onGiftSaved() {
    showAddModal = false;
    showEditModal = false;
    showReserveModal = false;
    showDeleteModal = false;
    showViewModal = false;
    showLoginModal = false;
    selectedGift = null;
    loadGifts();
  }

  function onGiftReserved(event) {
    rememberGuestReservation(event.detail?.giftId);
    onGiftSaved();
  }

  function handleLogin() {
    showLoginModal = true;
  }

  function handleLogout() {
    auth.logout();
    toasts.success($t('auth.logoutSuccess'));
  }

  function onAuthenticated(event) {
    showLoginModal = false;
    const authenticatedUser = event.detail;
    const shouldOpenOwnWishlist = !currentUser;
    authUser = authenticatedUser;
    isAuthenticated = Boolean(authenticatedUser);
    authLoading = false;

    if (authenticatedUser?.slug) {
      upsertUser(authenticatedUser);

      if (shouldOpenOwnWishlist || currentUser?.slug === authenticatedUser.slug) {
        currentUser = authenticatedUser;
        loadGifts();
      }

      if (shouldOpenOwnWishlist) {
        navigateToUser(authenticatedUser);
      }
    }
    toasts.success($t('auth.loginSuccess'));
  }

  function getWishlistUrl(user) {
    if (typeof window === 'undefined' || !user?.slug) return '';
    return `${window.location.origin}${window.location.pathname}#/${user.slug}`;
  }

  function copyWithFallback(text) {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    const copied = document.execCommand('copy');
    document.body.removeChild(textarea);
    return copied;
  }

  async function copyWishlistLink() {
    const url = getWishlistUrl(currentUser);
    if (!url) return;

    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      } else if (!copyWithFallback(url)) {
        throw new Error('Clipboard unavailable');
      }
      toasts.success($t('users.linkCopied'));
    } catch {
      toasts.error($t('users.linkCopyFailed'));
    }
  }

  async function copyWishlistLinkFromMenu() {
    closeHeaderMenu();
    await copyWishlistLink();
  }

  async function onInviteRegistered(event) {
    await loadUsers();
    navigateToUser(event.detail);
  }
</script>

<svelte:window on:click={handleHeaderMenuClickOutside} on:keydown={handleHeaderMenuKeydown} />

<div class="min-h-screen bg-ivory dark:bg-dark-bg transition-colors duration-300">
  <ToastContainer />

  <div class="px-6 sm:px-7 py-6 sm:py-7">
    <!-- Header -->
    <header class="flex flex-col gap-4 mb-6 sm:mb-7 lg:flex-row lg:items-center lg:justify-between">
      <div class="flex min-w-0 items-center gap-3">
        {#if currentUser && users.length > 1}
          <button
            on:click={navigateToUserList}
            class="h-9 px-3 rounded-full text-xs bg-black/5 dark:bg-white/5 text-black/60 dark:text-white/60 hover:bg-black/10 dark:hover:bg-white/10 transition-all"
            title={$t('users.backToHome')}
          >
            ← {$t('users.backToHome')}
          </button>
        {/if}
        <h1
          class="text-2xl sm:text-3xl font-medium tracking-tighter text-graphite dark:text-dark-text"
          style="letter-spacing: -0.02em;"
        >
          {#if currentUser}
            {currentUser.avatar_emoji || '🎁'} {currentUser.name}
          {:else}
            🎁 Wishlist
          {/if}
        </h1>
      </div>

      <div class="flex items-center gap-2 lg:justify-end">
        {#if isOwner}
          <button
            on:click={openAddModal}
            class="h-10 flex items-center gap-2 bg-indigo-600 dark:bg-indigo-500 hover:bg-indigo-500 dark:hover:bg-indigo-400 text-white px-4 sm:px-5 rounded-full shadow-editorial transition-all duration-200 text-sm font-medium tracking-tighter hover:shadow-editorial-lg hover:-translate-y-0.5 active:translate-y-0"
          >
            <span class="text-base">+</span>
            <span>{$t('app.addButton')}</span>
          </button>
          <button
            on:click={copyWishlistLink}
            class="h-10 w-10 sm:w-auto sm:px-4 rounded-full bg-white/70 dark:bg-white/[0.06] hover:bg-white dark:hover:bg-white/[0.10] border border-black/[0.08] dark:border-white/[0.08] shadow-editorial transition-all duration-200 flex items-center justify-center gap-2 text-sm font-medium text-graphite dark:text-dark-text active:scale-95"
            title={$t('users.copyWishlistLink')}
            aria-label={$t('users.copyWishlistLink')}
          >
            <span>🔗</span>
            <span class="hidden sm:inline">{$t('users.copyWishlistLink')}</span>
          </button>
        {:else if currentUser && !authLoading && !isAuthenticated}
          <button
            on:click={handleLogin}
            class="h-10 rounded-full bg-indigo-600 px-4 text-sm font-medium tracking-tighter text-white shadow-editorial transition-all duration-200 hover:-translate-y-0.5 hover:bg-indigo-500 hover:shadow-editorial-lg active:translate-y-0 dark:bg-indigo-500 dark:hover:bg-indigo-400"
          >
            {$t('auth.login')}
          </button>
        {/if}

        <div class="relative" bind:this={headerMenuEl}>
          <button
            on:click={(event) => {
              event.stopPropagation();
              showHeaderMenu = !showHeaderMenu;
            }}
            class="h-10 w-10 rounded-full bg-white/70 dark:bg-white/[0.06] hover:bg-white dark:hover:bg-white/[0.10] border border-black/[0.08] dark:border-white/[0.08] shadow-editorial transition-all duration-200 flex items-center justify-center text-graphite dark:text-dark-text active:scale-95"
            title={$t('filters.more')}
            aria-expanded={showHeaderMenu}
            aria-label={$t('filters.more')}
          >
            ⋯
          </button>

          {#if showHeaderMenu}
            <div
              class="fixed left-6 right-6 top-24 z-40 w-auto overflow-hidden rounded-[14px] border border-black/[0.08] bg-white shadow-editorial-lg dark:border-white/[0.10] dark:bg-[#202226] sm:absolute sm:left-auto sm:right-0 sm:top-12 sm:w-64"
              role="menu"
            >
              {#if currentUser}
                <button
                  on:click={copyWishlistLinkFromMenu}
                  class="flex w-full items-center gap-3 px-4 py-3 text-left text-sm text-graphite transition-colors hover:bg-black/[0.04] dark:text-dark-text dark:hover:bg-white/[0.06]"
                  role="menuitem"
                >
                  <span>🔗</span>
                  <span>{$t('users.copyWishlistLink')}</span>
                </button>
              {/if}

              {#if isAuthenticated}
                <button
                  on:click={() => {
                    closeHeaderMenu();
                    showSettingsModal = true;
                  }}
                  class="flex w-full items-center gap-3 px-4 py-3 text-left text-sm text-graphite transition-colors hover:bg-black/[0.04] dark:text-dark-text dark:hover:bg-white/[0.06]"
                  role="menuitem"
                >
                  <span>⚙️</span>
                  <span>{$t('settings.title')}</span>
                </button>
                <button
                  on:click={() => {
                    closeHeaderMenu();
                    handleLogout();
                  }}
                  class="flex w-full items-center gap-3 px-4 py-3 text-left text-sm text-graphite transition-colors hover:bg-black/[0.04] dark:text-dark-text dark:hover:bg-white/[0.06]"
                  role="menuitem"
                >
                  <span>✕</span>
                  <span>{authUser?.name || $t('auth.logout')}</span>
                </button>
              {/if}

              <div class="border-t border-black/[0.06] px-3 py-2 dark:border-white/[0.08]">
                <div class="flex items-center justify-between gap-3">
                  <div
                    class="flex items-center gap-1 rounded-full bg-black/[0.04] p-1 dark:bg-white/[0.06]"
                    aria-label={$t('language.switch')}
                  >
                    {#each ['ru', 'en', 'sr'] as code (code)}
                      <button
                        on:click={() => locale.set(code)}
                        class="h-7 rounded-full px-2 text-xs font-medium uppercase transition-colors {code ===
                        $locale
                          ? 'bg-white text-graphite shadow-sm dark:bg-white/[0.14] dark:text-white'
                          : 'text-black/55 hover:text-black dark:text-white/55 dark:hover:text-white'}"
                        type="button"
                      >
                        {code}
                      </button>
                    {/each}
                  </div>
                  <button
                    on:click={() => {
                      theme.set(currentTheme === 'dark' ? 'light' : 'dark');
                      closeHeaderMenu();
                    }}
                    class="h-8 w-8 flex-shrink-0 rounded-full bg-black/[0.04] hover:bg-black/[0.07] text-sm text-graphite transition-all dark:bg-white/[0.06] dark:text-dark-text dark:hover:bg-white/[0.10]"
                    title={$t(`theme.${currentTheme === 'dark' ? 'light' : 'dark'}Theme`)}
                    aria-label={$t(`theme.${currentTheme === 'dark' ? 'light' : 'dark'}Theme`)}
                  >
                    {currentTheme === 'dark' ? '☀️' : '🌙'}
                  </button>
                </div>
              </div>
            </div>
          {/if}
        </div>
      </div>
    </header>

    {#if passwordResetToken !== null}
      {#key passwordResetToken}
        <PasswordReset token={passwordResetToken} on:close={closePasswordReset} />
      {/key}
    {:else if inviteToken}
      <InviteRegistration token={inviteToken} on:registered={onInviteRegistered} />
    {:else if !currentUser}
      <HomePage loading={usersLoading} on:login={handleLogin} />
    {:else}
      <!-- Search and Filters -->
      <div
        class="mb-6 sm:mb-7 rounded-[14px] border border-black/[0.06] bg-white/45 p-2.5 shadow-sm dark:border-white/[0.07] dark:bg-white/[0.03]"
      >
        <div class="flex flex-col gap-2 xl:flex-row xl:items-center">
          <div class="relative min-w-0 xl:flex-1">
            <input
              type="text"
              bind:value={searchQuery}
              placeholder={$t('app.filterPlaceholder')}
              class="h-10 w-full rounded-full border border-black/[0.08] bg-white/80 px-4 text-sm text-graphite transition-all placeholder-black/40 focus:border-indigo-500/30 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-white/[0.08] dark:bg-dark-bg/80 dark:text-dark-text dark:placeholder-white/40"
            />
          </div>

          <div class="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center xl:flex-nowrap">
            <div class="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center xl:flex-nowrap">
              <select
                bind:value={selectedCategory}
                class="h-9 min-w-0 px-3 bg-white dark:bg-dark-bg border border-black/[0.08] dark:border-white/[0.08] rounded-full text-xs text-graphite dark:text-dark-text focus:outline-none focus:ring-2 focus:ring-indigo-500/30 transition-all cursor-pointer sm:w-auto"
              >
                <option value="">{$t('filters.allCategories')}</option>
                {#each categoriesList as cat (cat.code)}
                  <option value={cat.code}>{cat.emoji} {cat.name}</option>
                {/each}
              </select>

              <select
                bind:value={selectedStatus}
                class="h-9 min-w-0 px-3 bg-white dark:bg-dark-bg border border-black/[0.08] dark:border-white/[0.08] rounded-full text-xs text-graphite dark:text-dark-text focus:outline-none focus:ring-2 focus:ring-indigo-500/30 transition-all cursor-pointer sm:w-auto"
              >
                <option value="">{$t('filters.allStatuses')}</option>
                <option value="available">✨ {$t('status.available')}</option>
                <option value="reserved">🔒 {$t('status.reserved')}</option>
                <option value="purchased">✅ {$t('status.purchased')}</option>
              </select>

              <select
                bind:value={selectedPriority}
                class="h-9 min-w-0 px-3 bg-white dark:bg-dark-bg border border-black/[0.08] dark:border-white/[0.08] rounded-full text-xs text-graphite dark:text-dark-text focus:outline-none focus:ring-2 focus:ring-indigo-500/30 transition-all cursor-pointer sm:w-auto"
              >
                <option value="">{$t('filters.allPriorities')}</option>
                {#each prioritiesList as prio (prio.code)}
                  <option value={prio.code}>{prio.emoji} {prio.name}</option>
                {/each}
              </select>
            </div>

            <div
              class="flex items-center gap-2 border-t border-black/[0.08] pt-2 dark:border-white/[0.08] sm:border-l sm:border-t-0 sm:pl-3 sm:pt-0"
            >
              <select
                bind:value={sortBy}
                class="h-9 min-w-0 px-3 bg-white dark:bg-dark-bg border border-black/[0.08] dark:border-white/[0.08] rounded-full text-xs text-graphite dark:text-dark-text focus:outline-none focus:ring-2 focus:ring-indigo-500/30 transition-all cursor-pointer sm:w-auto"
              >
                <option value="priority">🔥 {$t('filters.sortByPriority')}</option>
                <option value="name">🔤 {$t('filters.sortByName')}</option>
                <option value="price">💰 {$t('filters.sortByPrice')}</option>
                <option value="created_at">📅 {$t('filters.sortByDate')}</option>
              </select>

              {#if searchQuery || selectedCategory || selectedStatus || selectedPriority || sortBy !== 'priority'}
                <button
                  on:click={clearFilters}
                  class="h-9 px-3 rounded-full text-xs bg-black/5 dark:bg-white/5 text-black/60 dark:text-white/60 hover:bg-black/10 dark:hover:bg-white/10 transition-all"
                >
                  ✕ {$t('actions.cancel')}
                </button>
              {/if}
            </div>
          </div>
        </div>

        {#if filteredGifts.length !== activeGifts.length}
          <p class="text-xs sm:text-sm text-black/60 dark:text-white/60 flex items-center gap-2">
            <span class="inline-block w-2 h-2 rounded-full bg-indigo-500 animate-pulse"></span>
            {$t('filters.resultsCount', { count: sortedGifts.length, total: activeGifts.length })}
          </p>
        {/if}
      </div>

      <!-- Loading State -->
      {#if loading}
        <div class="flex items-center justify-center py-14">
          <div class="text-center">
            <div
              class="inline-block animate-spin rounded-full h-12 w-12 border-[3px] border-indigo-500 border-t-transparent mb-4"
            ></div>
            <p class="text-black/40 dark:text-white/40">{$t('app.loading')}</p>
          </div>
        </div>
      {:else if gifts.length === 0}
        <div class="flex items-center justify-center py-14">
          <div class="text-center">
            <div class="text-6xl mb-4 opacity-20">🎁</div>
            <h3 class="text-xl font-medium tracking-tighter text-black/30 dark:text-white/30 mb-2">
              {$t('app.noGifts')}
            </h3>
            <p class="text-black/50 dark:text-white/50 text-sm">{$t('app.noGiftsDescription')}</p>
          </div>
        </div>
      {:else if sortedGifts.length === 0}
        <div class="flex items-center justify-center py-14">
          <div class="text-center">
            <div class="text-6xl mb-4 opacity-20">🔍</div>
            <h3 class="text-xl font-medium tracking-tighter text-black/30 dark:text-white/30 mb-2">
              {$t('app.noGifts')}
            </h3>
            <p class="text-black/50 dark:text-white/50 text-sm">{$t('app.noGiftsDescription')}</p>
          </div>
        </div>
      {:else}
        <div
          class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-4 md:gap-5"
        >
          {#each sortedGifts as gift, index (gift.id + gift.status)}
            {@const cardSpan = getCardSpan(gift)}
            <div class={cardSpan.colSpan}>
              <GiftCard
                {gift}
                {index}
                isLarge={cardSpan.isLarge}
                {isOwner}
                isGuestReservationOwner={isGuestReservationOwner(gift)}
                on:view={() => openViewModal(gift)}
                on:edit={() => openEditModal(gift)}
                on:reserve={() => openReserveModal(gift)}
                on:delete={() => openDeleteModal(gift)}
                on:purchased={() => requestSecretCode(gift, 'purchased')}
                on:unreserve={() => requestSecretCode(gift, 'unreserve')}
                on:gifted={() => handleMarkGifted(gift)}
                on:refresh={loadGifts}
              />
            </div>
          {/each}
        </div>
      {/if}

      <!-- Gifted Gifts Section (Archive) -->
      {#if sortedGiftedGifts.length > 0}
        <div class="mt-8 sm:mt-10">
          <button
            on:click={() => (showPurchased = !showPurchased)}
            class="flex items-center gap-2 text-sm text-black/50 dark:text-white/50 hover:text-black/70 dark:hover:text-white/70 transition-colors duration-200 mb-4"
          >
            <span class="text-xs transition-transform duration-200" class:rotate-90={showPurchased}
              >&#9654;</span
            >
            <span>{$t('filters.giftedSection')}</span>
            <span class="px-2 py-0.5 rounded-full bg-black/5 dark:bg-white/5 text-xs"
              >{sortedGiftedGifts.length}</span
            >
          </button>

          {#if showPurchased}
            <div transition:slide={{ duration: 300 }}>
              <div
                class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-4 md:gap-5 opacity-75"
              >
                {#each sortedGiftedGifts as gift, index (gift.id)}
                  <div>
                    <GiftCard
                      {gift}
                      {index}
                      isLarge={false}
                      {isOwner}
                      isGuestReservationOwner={isGuestReservationOwner(gift)}
                      on:view={() => openViewModal(gift)}
                      on:edit={() => openEditModal(gift)}
                      on:reserve={() => openReserveModal(gift)}
                      on:delete={() => openDeleteModal(gift)}
                      on:unreserve={() => requestSecretCode(gift, 'unreserve')}
                      on:gifted={() => handleMarkGifted(gift)}
                      on:refresh={loadGifts}
                    />
                  </div>
                {/each}
              </div>
            </div>
          {/if}
        </div>
      {/if}
    {/if}
  </div>
</div>

<!-- Modals -->
{#if showSettingsModal && isAuthenticated}
  <SettingsModal on:close={() => (showSettingsModal = false)} on:updated={loadGifts} />
{/if}

{#if showLoginModal}
  <LoginModal
    userSlug={currentUser?.slug || null}
    on:close={() => (showLoginModal = false)}
    on:authenticated={onAuthenticated}
  />
{/if}

{#if showAddModal && currentUser && isOwner}
  <AddGiftModal
    userSlug={currentUser.slug}
    canUseAi={Boolean(authUser?.can_use_ai)}
    on:close={() => (showAddModal = false)}
    on:saved={onGiftSaved}
  />
{/if}

{#if showEditModal && selectedGift && currentUser && isOwner}
  <EditGiftModal
    gift={selectedGift}
    userSlug={currentUser.slug}
    on:close={() => (showEditModal = false)}
    on:saved={onGiftSaved}
  />
{/if}

{#if showReserveModal && selectedGift && currentUser}
  <ReserveModal
    gift={selectedGift}
    userSlug={currentUser.slug}
    on:close={() => (showReserveModal = false)}
    on:saved={onGiftReserved}
  />
{/if}

{#if showDeleteModal && selectedGift && currentUser && isOwner}
  <DeleteModal
    gift={selectedGift}
    userSlug={currentUser.slug}
    on:close={() => (showDeleteModal = false)}
    on:deleted={onGiftSaved}
  />
{/if}

{#if showViewModal && selectedGift && currentUser}
  <ViewGiftModal
    gift={selectedGift}
    {isOwner}
    isGuestReservationOwner={isGuestReservationOwner(selectedGift)}
    on:close={() => (showViewModal = false)}
    on:reserve={() => {
      showViewModal = false;
      openReserveModal(selectedGift);
    }}
    on:purchased={() => {
      showViewModal = false;
      requestSecretCode(selectedGift, 'purchased');
    }}
    on:unreserve={() => {
      showViewModal = false;
      requestSecretCode(selectedGift, 'unreserve');
    }}
  />
{/if}

{#if showSecretCodeModal}
  <SecretCodeModal
    title={secretCodeAction === 'purchased'
      ? $t('modals.markPurchased.title')
      : $t('modals.unreserve.title')}
    description={secretCodeAction === 'purchased'
      ? $t('modals.markPurchased.prompt')
      : $t('modals.unreserve.prompt')}
    on:close={() => (showSecretCodeModal = false)}
    on:submit={handleSecretCodeSubmit}
  />
{/if}

<style>
  .scrollbar-hide {
    -ms-overflow-style: none;
    scrollbar-width: none;
  }
  .scrollbar-hide::-webkit-scrollbar {
    display: none;
  }
</style>
