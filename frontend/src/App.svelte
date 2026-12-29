<script>
  import { onMount, onDestroy } from 'svelte';
  import { slide } from 'svelte/transition';
  import { toasts } from './lib/stores/toasts.js';
  import { theme } from './lib/stores/theme.js';
  import { locale } from './lib/stores/locale.js';
  import { auth } from './lib/stores/auth.js';
  import { addHomeBelow, goHome, startTracking, trackPage } from './lib/utils/pageHistory.js';
  import { references } from './lib/stores/references.js';
  import {
    fetchUser,
    fetchUsers,
    fetchUserGifts,
    fetchCategories,
    fetchPriorities,
    purchaseUserGift,
    reserveUserGift,
    unreserveUserGift,
    claimUserGift,
    joinUserGift,
    leaveUserGift,
    setUserGiftJoint,
    fetchReservations,
    dismissReservation,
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
  import InviteFriendModal from './lib/InviteFriendModal.svelte';
  import SettingsModal from './lib/SettingsModal.svelte';
  import WishlistCover from './lib/WishlistCover.svelte';
  import HomePage from './lib/HomePage.svelte';
  import Icon from './lib/components/Icon.svelte';
  import MembersPage from './lib/MembersPage.svelte';
  import GivingPage from './lib/GivingPage.svelte';
  import ToastContainer from './lib/components/ToastContainer.svelte';
  import { upcomingHolidays } from './lib/utils/holidays.js';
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

  $: givingPage = showGiving && isAuthenticated;

  // Check if current user is the owner (authenticated user matches current wishlist user)
  $: isOwner = isAuthenticated && currentUser && authUser && authUser.id === currentUser.id;

  // Multi-user state
  let users = [];
  let currentUser = null;
  // Gifts the logged-in member has reserved: the "I'm giving" page
  const givingHash = '#/my/giving';
  let notFoundSlug = null;
  let resolvingSlug = getSlugFromHash() !== null; // do not flash the home page meanwhile
  let inviteToken = null;
  let passwordResetToken = null;
  const resetPasswordHash = '#/reset-password/';
  let usersLoading = false;

  let gifts = [];
  let loading = true;
  let giftsOf = ''; // whose gifts are loaded
  let showAddModal = false;
  let showEditModal = false;
  let showReserveModal = false;
  let showDeleteModal = false;
  let showViewModal = false;
  let showLoginModal = false;
  let showSettingsModal = false;
  let settingsSection = '';
  let showHeaderMenu = false;
  let headerMenuEl;

  // Secret code modal state
  let showSecretCodeModal = false;
  let secretCodeAction = null; // 'purchased', 'unreserve' or 'claim'
  let secretCodeGift = null;

  let selectedGift = null;

  // Filter and search state
  let searchQuery = '';
  let selectedCategory = '';
  let selectedStatus = '';
  let selectedPriority = '';
  let sortBy = 'priority';
  let showInviteModal = false;
  let showFilters = false; // collapsed so gifts are visible at once
  let scrolledPastCover = false;
  let showPurchased = false;
  let guestReservationIds = [];

  let showGiving = window.location.hash === givingHash;
  let reservations = [];
  let reservationsLoading = false;
  let reservationsFailed = false;
  let reservationPending = false;

  // Reference data from API
  let categoriesList = [];
  let prioritiesList = [];

  async function loadReferenceData() {
    try {
      [categoriesList, prioritiesList] = await Promise.all([
        fetchCategories($locale),
        fetchPriorities($locale),
      ]);
      references.set({ categories: categoriesList, priorities: prioritiesList });
    } catch {
      // Fallback — empty lists, filters won't show
    }
  }

  $: ($locale, loadReferenceData());

  // Hash-based routing
  function getSlugFromHash() {
    const hash = window.location.hash;
    if (hash.startsWith('#/invite/') || hash === givingHash) return null;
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

  function upsertUser(user) {
    if (!user?.slug) return;
    const existingIndex = users.findIndex((item) => item.slug === user.slug);
    if (existingIndex === -1) {
      users = [...users, user];
      return;
    }

    users = users.map((item, index) => (index === existingIndex ? { ...item, ...user } : item));
  }

  // Guests have no list of members, and a member's list may be older than the account.
  async function resolveUnknownSlug(slug) {
    resolvingSlug = true;
    let user = null;
    let failed = false;
    try {
      user = await fetchUser(slug);
    } catch (error) {
      failed = error.status !== 404;
      if (failed) toasts.error(error.message);
    }
    if (getSlugFromHash() !== slug) return;
    resolvingSlug = false;
    if (user) openWishlist(user);
    else if (!failed) notFoundSlug = slug;
  }

  function openWishlist(user) {
    currentUser = user;
    loadGuestReservations(user.slug);
    loadGifts();
  }

  function handleHashChange() {
    const hash = window.location.hash;
    notFoundSlug = null;
    resolvingSlug = false;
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
    showGiving = window.location.hash === givingHash;
    inviteToken = getInviteTokenFromHash();
    if (inviteToken) {
      currentUser = null;
      gifts = [];
      return;
    }

    if (showGiving && isAuthenticated) loadReservations();
    const slug = getSlugFromHash();
    if (slug) {
      const user = [...users, currentUser].find((u) => u?.slug === slug);
      if (user) return openWishlist(user);
      resolveUnknownSlug(slug);
    } else if (isAuthenticated && users.length > 0) {
      loadUsers(); // gifts may have changed since the list was loaded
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

  function onPageChange() {
    if (trackPage()) window.scrollTo(0, 0);
  }

  // Guests come by a link from a chat: their way back is the chat, not the home page.
  function isMemberPage() {
    const isSpecial =
      passwordResetToken !== null || window.location.hash.startsWith('#/login-error');
    return auth.getToken() && !isSpecial && (getSlugFromHash() || showGiving);
  }

  onMount(async () => {
    startTracking();
    window.addEventListener('hashchange', onPageChange);
    if (window.location.hash.startsWith(resetPasswordHash)) handleHashChange();
    // The second frame comes after the first paint.
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (isMemberPage()) addHomeBelow();
      })
    );
    await auth.init();
    await loadReferenceData();
    handleHashChange();
    window.addEventListener('hashchange', handleHashChange);
  });

  onDestroy(() => {
    if (typeof window !== 'undefined') {
      window.removeEventListener('hashchange', onPageChange);
      window.removeEventListener('hashchange', handleHashChange);
    }
  });

  // The list belongs to the session: load it after login, forget it after logout.
  $: syncUsers(isAuthenticated);

  function syncUsers(loggedIn) {
    if (loggedIn) {
      loadUsers();
      loadReservations();
    } else {
      users = [];
      reservations = [];
      giftsOf = '';
    }
    loadGifts(); // whose reservations are "mine" depends on the session
  }

  async function loadReservations() {
    reservationsLoading = reservations.length === 0;
    reservationsFailed = false;
    try {
      const list = await fetchReservations();
      if (isAuthenticated) reservations = list;
    } catch (error) {
      reservationsFailed = true;
      console.error('Error loading reservations:', error);
    } finally {
      reservationsLoading = false;
    }
  }

  async function loadUsers() {
    usersLoading = users.length === 0; // a refresh keeps the shown list
    try {
      const list = await fetchUsers();
      if (isAuthenticated) users = list;
    } catch (error) {
      console.error('Error loading users:', error);
    } finally {
      usersLoading = false;
    }
  }

  async function loadGifts() {
    if (!currentUser) return;
    const { slug } = currentUser;
    // After a change the list stays on the page, and the changed gift gets wrapped in its place
    loading = giftsOf !== slug;
    try {
      const list = await fetchUserGifts(slug);
      if (currentUser?.slug !== slug) return; // another wishlist was opened meanwhile
      gifts = list;
      giftsOf = slug;
    } catch (error) {
      if (currentUser?.slug !== slug) return;
      toasts.error($t('app.error'));
      console.error('Error loading gifts:', error);
      if (giftsOf !== slug) gifts = [];
    } finally {
      if (!currentUser || currentUser.slug === slug) loading = false;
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
  $: activeFilterCount = [selectedCategory, selectedStatus, selectedPriority].filter(
    Boolean
  ).length;

  $: activeGifts = gifts.filter((gift) => gift.status !== 'gifted');
  // A few gifts are seen at a glance
  $: showTools =
    activeGifts.length > 6 || Boolean(searchQuery || activeFilterCount) || sortBy !== 'priority';
  $: freeCount = activeGifts.filter((gift) => gift.status === 'available').length;
  $: nextHoliday =
    isAuthenticated && currentUser
      ? upcomingHolidays(users.filter((user) => user.slug === currentUser.slug))[0]
      : null;
  $: coverUser = notFoundSlug || resolvingSlug || givingPage ? null : currentUser;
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
    return !isOwner && (gift.reserved_by_me || guestReservationIds.includes(String(gift.id)));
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
      showFilters = false;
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
    // Members need no secret code: the reservation belongs to their account.
    if (isAuthenticated) return runReservationAction(gift, 'reserve');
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
  const secretCodeModalKeys = {
    purchased: 'markPurchased',
    unreserve: 'unreserve',
    claim: 'claim',
  };

  function requestSecretCode(gift, action) {
    if (gift.reserved_by_me) return runReservationAction(gift, action);
    secretCodeGift = gift;
    secretCodeAction = action;
    showSecretCodeModal = true;
  }

  async function handleSecretCodeSubmit(event) {
    const { secretCode } = event.detail;
    showSecretCodeModal = false;

    if (!secretCodeGift || !secretCodeAction) return;

    const [gift, action] = [secretCodeGift, secretCodeAction];
    secretCodeGift = null;
    secretCodeAction = null;
    await runReservationAction(gift, action, { secret_code: secretCode });
  }

  const reservationActions = {
    reserve: { request: reserveUserGift, message: 'toasts.reservedByMember' },
    purchased: { request: purchaseUserGift, message: 'toasts.markedPurchased' },
    unreserve: { request: unreserveUserGift, message: 'toasts.unreserved' },
    claim: { request: claimUserGift, message: 'toasts.claimed' },
    reserveJoint: {
      request: (slug, id) => reserveUserGift(slug, id, { joint: true }),
      message: 'joint.opened',
    },
    join: { request: joinUserGift, message: 'joint.joinedToast' },
    leave: { request: leaveUserGift, message: 'joint.leftToast' },
    openJoint: {
      request: (slug, id) => setUserGiftJoint(slug, id, true),
      message: 'joint.opened',
    },
    closeJoint: {
      request: (slug, id) => setUserGiftJoint(slug, id, false),
      message: 'joint.stopped',
    },
  };

  async function runReservationAction(gift, action, data = {}) {
    if (reservationPending) return;
    reservationPending = true;
    const { request, message } = reservationActions[action];
    try {
      await request(gift.owner?.slug || currentUser.slug, gift.id, data);
      if (action === 'unreserve') forgetGuestReservation(gift.id);
      const handedOver = action === 'unreserve' && gift.joint?.count > 1;
      toasts.success($t(handedOver ? 'joint.handedOver' : message));
    } catch (error) {
      toasts.error(error.message || $t('toasts.error'));
    } finally {
      reservationPending = false;
      loadGifts();
      if (isAuthenticated) loadReservations();
    }
  }

  function runFromDialog(action) {
    showViewModal = false;
    runReservationAction(selectedGift, action);
  }

  async function handleDismissDeleted(gift) {
    try {
      await dismissReservation(gift.id);
    } catch (error) {
      toasts.error(error.message || $t('toasts.error'));
    }
    loadReservations();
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

  function onInviteRegistered(event) {
    navigateToUser(event.detail);
  }
</script>

<svelte:window
  on:scroll={() => (scrolledPastCover = window.scrollY > 90)}
  on:click={handleHeaderMenuClickOutside}
  on:keydown={handleHeaderMenuKeydown}
/>

<div
  class="min-h-screen bg-ivory dark:bg-dark-bg transition-colors duration-300 {coverUser
    ? `cover-${coverUser.id % 4}`
    : ''}"
>
  <ToastContainer />

  <!-- Header: a navigation bar that stays on top on phones -->
  <header
    class="sticky top-0 z-30 flex min-h-14 items-center justify-between gap-2 px-2 pt-[env(safe-area-inset-top)] sm:relative sm:px-7 {coverUser
      ? `on-cover sm:pt-3 ${scrolledPastCover ? 'scrolled' : ''}`
      : 'bg-ivory dark:bg-dark-bg sm:pt-7'}"
  >
    <div class="flex min-w-0 items-center gap-1 sm:gap-3">
      {#if currentUser || notFoundSlug || givingPage}
        <button
          on:click={goHome}
          class="flex h-11 min-w-11 shrink-0 items-center justify-center gap-1 rounded-full text-sm font-medium text-accent-600 transition-colors hover:bg-black/[0.05] active:bg-black/[0.08] dark:text-accent-300 dark:hover:bg-white/[0.08] sm:-ml-2 sm:pl-2 sm:pr-4"
        >
          <Icon name="back" size={24} />
          <span class="sr-only sm:not-sr-only"
            >{$t(isAuthenticated ? 'users.backToUsers' : 'users.backToHome')}</span
          >
        </button>
      {/if}
      {#if coverUser}
        {#if scrolledPastCover}
          <span class="truncate text-lg font-semibold text-white sm:hidden" aria-hidden="true"
            >{coverUser.name}</span
          >
        {/if}
      {:else}
        <h1
          class="line-clamp-2 min-w-0 break-words text-lg font-semibold leading-tight text-graphite dark:text-dark-text sm:text-3xl {currentUser ||
          notFoundSlug ||
          givingPage
            ? ''
            : 'pl-2 sm:pl-0'}"
        >
          {#if currentUser}
            {currentUser.avatar_emoji || ''} {currentUser.name}
          {:else if givingPage}
            {$t('giving.title')}
          {:else}
            Wishlist
          {/if}
        </h1>
      {/if}
    </div>

    <div class="flex shrink-0 items-center gap-1 sm:gap-2">
      {#if isOwner}
        <button
          on:click={copyWishlistLink}
          class="hidden h-11 items-center gap-2 rounded-full px-4 text-sm font-medium text-graphite transition-colors hover:bg-black/[0.05] dark:text-dark-text dark:hover:bg-white/[0.10] xl:flex"
        >
          <Icon name="link" size={18} />
          {$t('users.copyWishlistLink')}
        </button>
        <button
          on:click={openAddModal}
          class="cover-main flex h-11 w-11 items-center justify-center gap-2 rounded-full text-sm font-semibold text-accent-600 transition-colors active:bg-black/[0.08] dark:text-accent-300 sm:w-auto sm:bg-accent-600 sm:pl-3 sm:pr-5 sm:text-white sm:hover:bg-accent-500 dark:sm:bg-accent-500 dark:sm:text-white dark:sm:hover:bg-accent-400"
        >
          <Icon name="plus" size={24} />
          <span class="sr-only sm:not-sr-only">{$t('app.addButton')}</span>
        </button>
      {:else if !authLoading && !isAuthenticated && currentUser}
        <button
          on:click={handleLogin}
          class="cover-main h-11 rounded-full px-3 font-medium text-accent-600 sm:px-5 transition-colors hover:bg-black/[0.05] active:bg-black/[0.08] dark:text-accent-300 dark:hover:bg-white/[0.08]"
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
          class="flex h-11 w-11 items-center justify-center rounded-full text-graphite transition-colors hover:bg-black/[0.05] active:bg-black/[0.08] dark:text-dark-text dark:hover:bg-white/[0.10]"
          title={$t('filters.more')}
          aria-expanded={showHeaderMenu}
          aria-label={$t('filters.more')}
        >
          <Icon name="more" size={24} />
        </button>

        {#if showHeaderMenu}
          <button
            type="button"
            class="fixed inset-0 z-40 bg-black/40 sm:hidden"
            aria-label={$t('actions.close')}
            tabindex="-1"
            on:click={closeHeaderMenu}
          ></button>
          <div
            class="bottom-sheet bg-white shadow-raised dark:bg-sheet-dark sm:absolute sm:right-0 sm:top-12 sm:z-40 sm:w-64 sm:rounded-xl sm:py-1 dark:sm:bg-[#2c2c2e]"
            role="menu"
          >
            {#if currentUser}
              <button
                on:click={copyWishlistLinkFromMenu}
                class="flex min-h-12 w-full items-center gap-3 px-4 text-left text-graphite transition-colors hover:bg-black/[0.04] active:bg-black/[0.08] dark:text-dark-text dark:hover:bg-white/[0.06] sm:min-h-11 sm:text-sm"
                role="menuitem"
              >
                <Icon name="link" />
                {$t('users.copyWishlistLink')}
              </button>
            {/if}

            {#if isAuthenticated}
              <a
                href={givingHash}
                on:click={closeHeaderMenu}
                class="flex min-h-12 w-full items-center gap-3 px-4 text-left text-graphite transition-colors hover:bg-black/[0.04] active:bg-black/[0.08] dark:text-dark-text dark:hover:bg-white/[0.06] sm:min-h-11 sm:text-sm"
                role="menuitem"
              >
                <Icon name="gift" />
                {$t('giving.title')}
              </a>
              <button
                on:click={() => {
                  closeHeaderMenu();
                  showInviteModal = true;
                }}
                class="flex min-h-12 w-full items-center gap-3 px-4 text-left text-graphite transition-colors hover:bg-black/[0.04] active:bg-black/[0.08] dark:text-dark-text dark:hover:bg-white/[0.06] sm:min-h-11 sm:text-sm"
                role="menuitem"
              >
                <Icon name="people" />
                {$t('inviteFriend.title')}
              </button>
              <button
                on:click={() => {
                  closeHeaderMenu();
                  showSettingsModal = true;
                }}
                class="flex min-h-12 w-full items-center gap-3 px-4 text-left text-graphite transition-colors hover:bg-black/[0.04] active:bg-black/[0.08] dark:text-dark-text dark:hover:bg-white/[0.06] sm:min-h-11 sm:text-sm"
                role="menuitem"
              >
                <Icon name="settings" />
                {$t('settings.title')}
              </button>
            {/if}
            <button
              on:click={() => {
                theme.set(currentTheme === 'dark' ? 'light' : 'dark');
                closeHeaderMenu();
              }}
              class="flex min-h-12 w-full items-center gap-3 px-4 text-left text-graphite transition-colors hover:bg-black/[0.04] active:bg-black/[0.08] dark:text-dark-text dark:hover:bg-white/[0.06] sm:min-h-11 sm:text-sm"
              role="menuitem"
            >
              <Icon name={currentTheme === 'dark' ? 'sun' : 'moon'} />
              {$t(`theme.${currentTheme === 'dark' ? 'light' : 'dark'}Theme`)}
            </button>
            {#if isAuthenticated}
              <button
                on:click={() => {
                  closeHeaderMenu();
                  handleLogout();
                }}
                class="flex min-h-12 w-full items-center gap-3 px-4 text-left text-graphite transition-colors hover:bg-black/[0.04] active:bg-black/[0.08] dark:text-dark-text dark:hover:bg-white/[0.06] sm:min-h-11 sm:text-sm"
                role="menuitem"
              >
                <Icon name="logout" />
                <span class="shrink-0">{$t('auth.logout')}</span>
                <span class="min-w-0 truncate text-black/60 dark:text-white/60"
                  >{authUser?.name || ''}</span
                >
              </button>
            {/if}

            <div
              class="mx-4 my-2 flex rounded-lg bg-black/[0.06] p-0.5 dark:bg-white/[0.10]"
              role="group"
              aria-label={$t('language.switch')}
            >
              {#each [['ru', 'Русский'], ['en', 'English'], ['sr', 'Srpski']] as [code, name] (code)}
                <button
                  on:click={() => locale.set(code)}
                  aria-pressed={code === $locale}
                  class="h-10 flex-1 rounded-md text-sm transition-colors sm:h-8 sm:text-xs {code ===
                  $locale
                    ? 'bg-white font-medium text-graphite shadow-sm dark:bg-white/[0.20] dark:text-white'
                    : 'text-black/65 dark:text-white/65'}"
                  type="button"
                >
                  {name}
                </button>
              {/each}
            </div>
          </div>
        {/if}
      </div>
    </div>
  </header>

  {#if coverUser}
    {#key coverUser.id}
      <WishlistCover user={coverUser} holiday={nextHoliday} />
    {/key}
  {/if}

  <main class="px-4 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] pt-2 sm:px-7 sm:pt-6">
    {#if passwordResetToken !== null}
      {#key passwordResetToken}
        <PasswordReset token={passwordResetToken} on:close={closePasswordReset} />
      {/key}
    {:else if inviteToken}
      <InviteRegistration token={inviteToken} on:registered={onInviteRegistered} />
    {:else if notFoundSlug}
      <div class="py-14 text-center">
        <h2 class="text-xl font-medium text-graphite dark:text-dark-text">
          {$t('users.notFound')}
        </h2>
        <p class="mt-2 text-sm text-black/60 dark:text-white/60">
          {$t('users.notFoundDescription')}
        </p>
        <button
          on:click={goHome}
          class="mt-5 h-10 rounded-full bg-black/5 px-4 text-sm font-medium text-graphite transition-all hover:bg-black/10 dark:bg-white/5 dark:text-dark-text dark:hover:bg-white/10"
        >
          {$t(isAuthenticated ? 'users.backToUsers' : 'users.backToHome')}
        </button>
      </div>
    {:else if resolvingSlug}
      <p class="py-14 text-center text-sm text-black/60 dark:text-white/60">{$t('app.loading')}</p>
    {:else if givingPage}
      <GivingPage
        {reservations}
        loading={reservationsLoading}
        failed={reservationsFailed}
        on:view={(event) => openViewModal(event.detail)}
        on:purchased={(event) => runReservationAction(event.detail, 'purchased')}
        on:dismiss={(event) => handleDismissDeleted(event.detail)}
      />
    {:else if !currentUser && isAuthenticated}
      <MembersPage
        {users}
        {reservations}
        currentUserId={authUser?.id}
        loading={usersLoading}
        givingHref={givingHash}
        on:addOwn={() => {
          settingsSection = 'holidays';
          showSettingsModal = true;
        }}
      />
    {:else if !currentUser && authLoading && auth.getToken()}
      <!-- Restoring the session: do not flash the guest page -->
      <p class="py-14 text-center text-sm text-black/60 dark:text-white/60">{$t('app.loading')}</p>
    {:else if !currentUser}
      <HomePage on:login={handleLogin} />
    {:else}
      {#if !loading && activeGifts.length > 0}
        <div
          class="mb-2 mt-2 flex min-h-11 items-center justify-between gap-4 pl-4 sm:mb-4 sm:mt-0 sm:pl-0"
        >
          <p class="text-black/65 dark:text-white/65">
            {freeCount > 0
              ? $t('app.freeGifts', { count: freeCount, total: activeGifts.length })
              : $t('app.allTaken')}
          </p>
          {#if showTools}
            <button
              type="button"
              on:click={() => (showFilters = !showFilters)}
              aria-expanded={showFilters}
              aria-controls="gift-filters"
              class="h-11 shrink-0 rounded-full px-4 font-medium text-accent-600 transition-colors hover:bg-black/[0.05] active:bg-black/[0.08] dark:text-accent-300 dark:hover:bg-white/[0.08]"
            >
              {$t('filters.find')}{activeFilterCount ? ` (${activeFilterCount})` : ''}
            </button>
          {/if}
        </div>
      {/if}

      {#if showTools}
        <!-- Search and filters. On phones they open as a sheet. -->
        <div class={showFilters ? 'sm:mb-6' : ''}>
          {#if showFilters}
            <button
              type="button"
              class="fixed inset-0 z-40 bg-black/40 sm:hidden"
              aria-label={$t('actions.close')}
              tabindex="-1"
              on:click={() => (showFilters = false)}
            ></button>
          {/if}
          <div
            id="gift-filters"
            class="{showFilters
              ? 'bottom-sheet block'
              : 'hidden'} bg-ivory dark:bg-sheet-dark sm:bg-transparent dark:sm:bg-transparent"
          >
            <div
              class="flex flex-col gap-4 p-4 sm:flex-row sm:flex-wrap sm:items-center sm:gap-2 sm:p-0"
            >
              <input
                type="search"
                bind:value={searchQuery}
                placeholder={$t('app.filterPlaceholder')}
                aria-label={$t('app.filterPlaceholder')}
                class="h-11 w-full min-w-0 rounded-lg bg-black/[0.06] px-4 text-sm text-graphite placeholder-black/60 dark:bg-white/[0.10] dark:text-dark-text dark:placeholder-white/60 sm:h-10 sm:w-72"
              />
              <label class="flex flex-col gap-1.5 text-sm text-black/60 dark:text-white/60">
                <span class="sm:sr-only">{$t('modals.add.category')}</span>
                <select
                  bind:value={selectedCategory}
                  class="h-11 w-full min-w-0 cursor-pointer rounded-lg bg-white px-3 text-sm text-graphite dark:bg-white/[0.08] dark:text-dark-text sm:h-10 sm:w-auto"
                >
                  <option value="">{$t('filters.allCategories')}</option>
                  {#each categoriesList as cat (cat.code)}
                    <option value={cat.code}>{cat.name}</option>
                  {/each}
                </select>
              </label>
              <label class="flex flex-col gap-1.5 text-sm text-black/60 dark:text-white/60">
                <span class="sm:sr-only">{$t('filters.status')}</span>
                <select
                  bind:value={selectedStatus}
                  class="h-11 w-full min-w-0 cursor-pointer rounded-lg bg-white px-3 text-sm text-graphite dark:bg-white/[0.08] dark:text-dark-text sm:h-10 sm:w-auto"
                >
                  <option value="">{$t('filters.allStatuses')}</option>
                  <option value="available">{$t('status.available')}</option>
                  <option value="reserved">{$t('status.reserved')}</option>
                  <option value="purchased">{$t('status.purchased')}</option>
                </select>
              </label>
              <label class="flex flex-col gap-1.5 text-sm text-black/60 dark:text-white/60">
                <span class="sm:sr-only">{$t('modals.add.priority')}</span>
                <select
                  bind:value={selectedPriority}
                  class="h-11 w-full min-w-0 cursor-pointer rounded-lg bg-white px-3 text-sm text-graphite dark:bg-white/[0.08] dark:text-dark-text sm:h-10 sm:w-auto"
                >
                  <option value="">{$t('filters.allPriorities')}</option>
                  {#each prioritiesList as prio (prio.code)}
                    <option value={prio.code}>{prio.name}</option>
                  {/each}
                </select>
              </label>
              <label class="flex flex-col gap-1.5 text-sm text-black/60 dark:text-white/60">
                <span class="sm:sr-only">{$t('filters.sortBy')}</span>
                <select
                  bind:value={sortBy}
                  class="h-11 w-full min-w-0 cursor-pointer rounded-lg bg-white px-3 text-sm text-graphite dark:bg-white/[0.08] dark:text-dark-text sm:h-10 sm:w-auto"
                >
                  <option value="priority">{$t('filters.sortByPriority')}</option>
                  <option value="name">{$t('filters.sortByName')}</option>
                  <option value="price">{$t('filters.sortByPrice')}</option>
                  <option value="created_at">{$t('filters.sortByDate')}</option>
                </select>
              </label>
              {#if searchQuery || selectedCategory || selectedStatus || selectedPriority || sortBy !== 'priority'}
                <button
                  on:click={clearFilters}
                  class="h-11 rounded-lg px-3 font-medium text-accent-600 hover:bg-black/[0.05] dark:text-accent-300 dark:hover:bg-white/[0.08] sm:h-10 sm:text-sm"
                >
                  {$t('filters.reset')}
                </button>
              {/if}
              <button
                type="button"
                on:click={() => (showFilters = false)}
                class="h-12 rounded-full bg-accent-600 font-semibold text-white dark:bg-accent-500 sm:hidden"
              >
                {$t('actions.done')}
              </button>
            </div>
          </div>
        </div>
      {/if}

      {#if filteredGifts.length !== activeGifts.length}
        <p class="mb-3 px-4 text-sm text-black/60 dark:text-white/60 sm:px-0">
          {$t('filters.resultsCount', { count: sortedGifts.length, total: activeGifts.length })}
        </p>
      {/if}

      <!-- Loading State -->
      {#if loading}
        <p class="py-14 text-center text-black/60 dark:text-white/60">{$t('app.loading')}</p>
      {:else if gifts.length === 0}
        <div class="flex items-center justify-center py-14">
          <div class="text-center">
            <h3 class="mb-2 text-xl font-semibold text-graphite dark:text-dark-text">
              {$t('app.noGifts')}
            </h3>
            <p class="text-black/60 dark:text-white/60 text-sm">
              {$t(isOwner ? 'app.noGiftsDescription' : 'app.noGiftsGuest')}
            </p>
          </div>
        </div>
      {:else if sortedGifts.length === 0}
        <div class="flex items-center justify-center py-14">
          <div class="text-center">
            <h3 class="mb-2 text-xl font-semibold text-graphite dark:text-dark-text">
              {$t('filters.nothingFound')}
            </h3>
            <button
              on:click={clearFilters}
              class="mt-2 h-10 rounded-full bg-black/5 px-4 text-sm font-medium text-graphite transition-all hover:bg-black/10 dark:bg-white/5 dark:text-dark-text dark:hover:bg-white/10"
            >
              {$t('filters.reset')}
            </button>
          </div>
        </div>
      {:else}
        <div
          class="gift-list grid grid-flow-row-dense grid-cols-1 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3 lg:gap-5 xl:grid-cols-4 2xl:grid-cols-5"
        >
          {#each sortedGifts as gift (gift.id)}
            {@const cardSpan = getCardSpan(gift)}
            <div class={cardSpan.colSpan}>
              <GiftCard
                {gift}
                isLarge={cardSpan.isLarge}
                {isOwner}
                isGuestReservationOwner={isGuestReservationOwner(gift)}
                canClaim={isAuthenticated && !gift.reserved_by_me}
                on:view={() => openViewModal(gift)}
                on:edit={() => openEditModal(gift)}
                on:reserve={() => openReserveModal(gift)}
                on:delete={() => openDeleteModal(gift)}
                on:purchased={() => requestSecretCode(gift, 'purchased')}
                on:unreserve={() => requestSecretCode(gift, 'unreserve')}
                on:claim={() => requestSecretCode(gift, 'claim')}
                on:join={() => runReservationAction(gift, 'join')}
                on:leave={() => runReservationAction(gift, 'leave')}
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
            aria-expanded={showPurchased}
            class="mb-2 flex h-11 items-center gap-2 px-4 font-medium text-graphite dark:text-dark-text sm:px-0"
          >
            <span>{$t('filters.giftedSection')}</span>
            <span class="text-black/60 dark:text-white/60">{sortedGiftedGifts.length}</span>
            <Icon name={showPurchased ? 'up' : 'down'} size={18} />
          </button>

          {#if showPurchased}
            <div transition:slide={{ duration: 300 }}>
              <div
                class="gift-list grid grid-cols-1 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3 lg:gap-5 xl:grid-cols-4 2xl:grid-cols-5"
              >
                {#each sortedGiftedGifts as gift (gift.id)}
                  <div>
                    <GiftCard
                      {gift}
                      isLarge={false}
                      {isOwner}
                      isGuestReservationOwner={isGuestReservationOwner(gift)}
                      canClaim={isAuthenticated && !gift.reserved_by_me}
                      on:view={() => openViewModal(gift)}
                      on:edit={() => openEditModal(gift)}
                      on:reserve={() => openReserveModal(gift)}
                      on:delete={() => openDeleteModal(gift)}
                      on:unreserve={() => requestSecretCode(gift, 'unreserve')}
                      on:claim={() => requestSecretCode(gift, 'claim')}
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
  </main>
</div>

<!-- Modals -->
{#if showSettingsModal && isAuthenticated}
  <SettingsModal
    initialSection={settingsSection}
    on:close={() => {
      showSettingsModal = false;
      settingsSection = '';
    }}
    on:updated={() => {
      loadGifts();
      loadUsers(); // it has the holidays and the name of this member
      loadReferenceData();
      if (isOwner)
        currentUser = { ...currentUser, name: authUser.name, avatar_emoji: authUser.avatar_emoji };
    }}
  />
{/if}

{#if showInviteModal && isAuthenticated}
  <InviteFriendModal on:close={() => (showInviteModal = false)} />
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

{#if showViewModal && selectedGift && (currentUser || selectedGift.owner)}
  <ViewGiftModal
    gift={selectedGift}
    {isOwner}
    isGuestReservationOwner={isGuestReservationOwner(selectedGift)}
    canClaim={isAuthenticated && !selectedGift.reserved_by_me}
    on:close={() => (showViewModal = false)}
    on:edit={() => {
      showViewModal = false;
      openEditModal(selectedGift);
    }}
    on:gifted={() => {
      showViewModal = false;
      handleMarkGifted(selectedGift);
    }}
    on:delete={() => {
      showViewModal = false;
      openDeleteModal(selectedGift);
    }}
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
    on:claim={() => {
      showViewModal = false;
      requestSecretCode(selectedGift, 'claim');
    }}
    on:reserve-joint={() => runFromDialog('reserveJoint')}
    on:join={() => runFromDialog('join')}
    on:leave={() => runFromDialog('leave')}
    on:open-joint={() => runFromDialog('openJoint')}
    on:close-joint={() => runFromDialog('closeJoint')}
    on:dismiss={() => {
      showViewModal = false;
      handleDismissDeleted(selectedGift);
    }}
  />
{/if}

{#if showSecretCodeModal && secretCodeAction}
  <SecretCodeModal
    title={$t(`modals.${secretCodeModalKeys[secretCodeAction]}.title`)}
    description={$t(`modals.${secretCodeModalKeys[secretCodeAction]}.prompt`)}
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
