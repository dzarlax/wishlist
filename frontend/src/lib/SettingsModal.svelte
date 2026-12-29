<script>
  import { createEventDispatcher, onMount, tick } from 'svelte';
  import { fade } from 'svelte/transition';
  import { locale } from './stores/locale.js';
  import { toasts } from './stores/toasts.js';
  import { auth } from './stores/auth.js';
  import { t } from './utils/i18n.js';
  import { isBackdropActivation, dialogFocus, sheet } from './utils/modal.js';
  import {
    fetchCategories,
    fetchPriorities,
    createCategory,
    updateCategory,
    deleteCategory,
    createPriority,
    updatePriority,
    deletePriority,
    fetchHolidays,
    fetchAdminInvites,
    fetchAdminUsers,
  } from './utils/api.js';
  import Icon from './components/Icon.svelte';
  import NameSection from './settings/NameSection.svelte';
  import EmailSection from './settings/EmailSection.svelte';
  import AiLanguageSection from './settings/AiLanguageSection.svelte';
  import HolidaysSection from './settings/HolidaysSection.svelte';
  import PasswordSection from './settings/PasswordSection.svelte';
  import MembersSection from './settings/MembersSection.svelte';
  import InvitesSection from './settings/InvitesSection.svelte';
  import ReferenceSection from './settings/ReferenceSection.svelte';
  import { aiLanguages } from './settings/languages.js';

  /** Section to open. Without it phones show the list of sections, wider screens the first one. */
  export let initialSection = '';

  const dispatch = createEventDispatcher();
  const user = auth.user;

  let section = initialSection;
  let detail = null; // the member, category or priority that is open inside a section
  let dialogEl;
  let titleEl;

  let holidays = [];
  let holidaysLoaded = false;
  let members = [];
  let invites = [];
  let categories = [];
  let priorities = [];

  const categoryApi = { create: createCategory, update: updateCategory, remove: deleteCategory };
  const priorityApi = { create: createPriority, update: updatePriority, remove: deletePriority };

  onMount(() => {
    loadHolidays();
    if ($user?.is_admin) {
      loadPeople();
      loadReferences();
    }
  });

  async function load(request) {
    try {
      await request();
    } catch (error) {
      toasts.error(error.message);
    }
  }

  const loadHolidays = () =>
    load(async () => {
      holidays = await fetchHolidays();
      holidaysLoaded = true;
    });
  const loadPeople = () =>
    load(async () => {
      [invites, members] = await Promise.all([fetchAdminInvites(), fetchAdminUsers()]);
    });
  const loadReferences = () =>
    load(async () => {
      [categories, priorities] = await Promise.all([
        fetchCategories($locale),
        fetchPriorities($locale),
      ]);
    });

  $: personal = [
    ['name', $t('settings.nameAndEmoji'), `${$user?.avatar_emoji || '🎁'} ${$user?.name || ''}`],
    ['email', $t('settings.email'), $user?.email || $t('settings.notSet')],
    ...($user?.can_use_ai
      ? [
          [
            'aiLanguage',
            $t('settings.aiLanguage'),
            aiLanguages[$user.ai_language] || $t('settings.aiLanguageAuto'),
          ],
        ]
      : []),
    ['holidays', $t('holidays.mine'), holidays.length || ''],
    ['password', $t('settings.password'), ''],
  ];
  // Shared by all wishlists: admins only.
  $: shared = $user?.is_admin
    ? [
        ['members', $t('admin.users'), members.length || ''],
        ['invites', $t('admin.invites'), ''],
        ['categories', $t('settings.categories'), categories.length || ''],
        ['priorities', $t('settings.priorities'), priorities.length || ''],
      ]
    : [];
  $: groups = [
    { key: 'personal', title: '', rows: personal },
    { key: 'shared', title: $t('settings.shared'), rows: shared },
  ].filter((group) => group.rows.length > 0);
  $: shown = section || 'name';
  $: sectionTitle = [...personal, ...shared].find(([key]) => key === shown)?.[1] || '';

  const isPhone = () => window.matchMedia('(width < 48rem)').matches;

  // On phones the pressed row disappears, and focus must not leave the dialog with it.
  async function open(key) {
    detail = null;
    section = key;
    await tick();
    if (isPhone()) titleEl?.focus();
  }

  async function back() {
    if (detail) {
      detail = null;
      await tick();
      titleEl?.focus();
      return;
    }
    const previous = section;
    section = '';
    await tick();
    dialogEl?.querySelector(`[data-section="${previous}"]`)?.focus();
  }

  function onReferencesChanged() {
    loadReferences();
    dispatch('updated');
  }

  function onHolidaysChanged() {
    loadHolidays();
    dispatch('updated');
  }

  function handleClickOutside(event) {
    if (event.target.classList.contains('modal-backdrop')) dispatch('close');
  }

  function handleBackdropKeydown(event) {
    if (!isBackdropActivation(event)) return;
    event.preventDefault();
    dispatch('close');
  }

  function handleKeydown(event) {
    if (event.key !== 'Escape') return;
    if (detail) back();
    else dispatch('close');
  }

  const roundButton =
    'flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-graphite transition-colors dark:text-dark-text';
</script>

<svelte:window on:keydown={handleKeydown} />

<div
  class="modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
  transition:fade={{ duration: 200 }}
  on:click={handleClickOutside}
  on:keydown={handleBackdropKeydown}
  role="button"
  tabindex="-1"
  aria-label={$t('actions.close')}
>
  <div
    bind:this={dialogEl}
    class="flex h-[88dvh] w-full max-w-4xl flex-col overflow-hidden rounded-modal bg-ivory shadow-raised dark:bg-sheet-dark md:h-[min(88dvh,44rem)]"
    transition:sheet
    {@attach dialogFocus}
    role="dialog"
    aria-modal="true"
    aria-label={$t('settings.title')}
    tabindex="-1"
  >
    <div class="flex shrink-0 items-center gap-1 px-5 pb-3 pt-4 md:px-6">
      {#if section || detail}
        <button
          type="button"
          on:click={back}
          class="{roundButton} -ml-3 hover:bg-black/[0.05] dark:hover:bg-white/[0.10] {detail
            ? ''
            : 'md:hidden'}"
          aria-label={$t('settings.back')}
        >
          <Icon name="back" />
        </button>
      {/if}
      <h2
        bind:this={titleEl}
        tabindex="-1"
        class="min-w-0 flex-1 break-words text-xl font-semibold text-graphite outline-none dark:text-dark-text"
      >
        {#if detail}
          {detail.title}
        {:else}
          <span class={section ? 'md:hidden' : 'hidden'}>{sectionTitle}</span>
          <span class={section ? 'hidden md:inline' : ''}>{$t('settings.title')}</span>
        {/if}
      </h2>
      <button
        type="button"
        on:click={() => dispatch('close')}
        class="{roundButton} bg-black/[0.06] hover:bg-black/[0.10] dark:bg-white/[0.10] dark:hover:bg-white/[0.15] md:h-9 md:w-9"
        aria-label={$t('actions.close')}
      >
        <Icon name="close" size={18} />
      </button>
    </div>

    <!-- Phones show either the list of sections or one of them, wider screens show both. -->
    <div class="flex min-h-0 flex-1">
      <nav
        class="w-full space-y-6 overflow-y-auto px-5 pb-8 md:block md:w-64 md:shrink-0 md:px-3 {section
          ? 'hidden'
          : ''}"
        aria-label={$t('settings.title')}
      >
        {#each groups as group (group.key)}
          <div>
            {#if group.title}
              <h3 class="mb-2 px-4 text-sm text-black/60 dark:text-white/60 md:px-3">
                {group.title}
              </h3>
            {/if}
            <ul
              class="divide-y divide-black/[0.08] overflow-hidden rounded-xl bg-white dark:divide-white/[0.10] dark:bg-white/[0.08] md:divide-y-0 md:rounded-none md:bg-transparent dark:md:bg-transparent"
            >
              {#each group.rows as [key, name, value] (key)}
                <li>
                  <button
                    type="button"
                    data-section={key}
                    on:click={() => open(key)}
                    aria-current={section === key ? 'true' : undefined}
                    class="flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left text-graphite transition-colors hover:bg-black/[0.03] active:bg-black/[0.07] dark:text-dark-text dark:hover:bg-white/[0.04] md:min-h-10 md:rounded-lg md:px-3 {shown ===
                    key
                      ? 'md:bg-black/[0.07] dark:md:bg-white/[0.12]'
                      : ''}"
                  >
                    <span class="shrink-0">{name}</span>
                    <span
                      class="min-w-0 flex-1 truncate text-right text-black/60 dark:text-white/60 md:hidden"
                      >{value}</span
                    >
                    <span class="text-black/30 dark:text-white/30 md:hidden"
                      ><Icon name="forward" size={18} /></span
                    >
                  </button>
                </li>
              {/each}
            </ul>
          </div>
        {/each}
      </nav>

      <div
        class="min-w-0 flex-1 overflow-y-auto px-5 pb-8 md:block md:px-8 md:pt-1 {section
          ? ''
          : 'hidden'}"
      >
        {#if !detail}
          <h3 class="mb-5 hidden text-lg font-semibold text-graphite dark:text-dark-text md:block">
            {sectionTitle}
          </h3>
        {/if}
        {#if $user}
          {#if shown === 'name'}
            <NameSection user={$user} on:updated />
          {:else if shown === 'email'}
            <EmailSection user={$user} />
          {:else if shown === 'aiLanguage'}
            <AiLanguageSection user={$user} />
          {:else if shown === 'holidays'}
            <HolidaysSection {holidays} loaded={holidaysLoaded} on:changed={onHolidaysChanged} />
          {:else if shown === 'password'}
            <PasswordSection />
          {:else if $user.is_admin && shown === 'members'}
            <MembersSection user={$user} bind:members bind:detail on:reload={loadPeople} />
          {:else if $user.is_admin && shown === 'invites'}
            <InvitesSection {invites} on:reload={loadPeople} />
          {:else if $user.is_admin && shown === 'categories'}
            <ReferenceSection
              items={categories}
              api={categoryApi}
              defaultEmoji="📦"
              canTranslate={$user.can_use_ai}
              bind:detail
              on:changed={onReferencesChanged}
            />
          {:else if $user.is_admin && shown === 'priorities'}
            <ReferenceSection
              items={priorities}
              api={priorityApi}
              defaultEmoji="⭐"
              canTranslate={$user.can_use_ai}
              bind:detail
              on:changed={onReferencesChanged}
            />
          {/if}
        {/if}
      </div>
    </div>
  </div>
</div>
