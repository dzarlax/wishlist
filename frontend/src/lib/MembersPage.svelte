<script>
  import { t } from './utils/i18n.js';
  import Icon from './components/Icon.svelte';
  import HolidayList from './HolidayList.svelte';

  export let users = [];
  export let currentUserId;
  export let loading = false;
  export let reservations = [];
  export let givingHref;

  let brokenImages = {};

  // Somebody else buys this gift.
  const isJoined = (gift) => Boolean(gift.joint?.joined && !gift.reserved_by_me);

  $: active = reservations.filter((gift) => gift.status !== 'gifted');
  $: givingCounts = [
    ['giving.countDeleted', active.filter((gift) => gift.deleted).length],
    [
      'giving.countToBuy',
      active.filter((gift) => !gift.deleted && gift.status === 'reserved' && !isJoined(gift))
        .length,
    ],
    [
      'giving.countJoined',
      active.filter((gift) => !gift.deleted && gift.status === 'reserved' && isJoined(gift)).length,
    ],
    [
      'giving.countToGive',
      active.filter((gift) => !gift.deleted && gift.status === 'purchased').length,
    ],
  ];
  $: givingSummary = summarize(givingCounts, $t);

  // The most urgent thing only: the row has room for one line.
  function summarize(counts, translate) {
    const [key, count] = counts.find(([, value]) => value > 0) || ['giving.none', 0];
    return translate(key, { count });
  }

  $: me = users.find((user) => user.id === currentUserId);
  $: others = users
    .filter((user) => user.id !== currentUserId)
    .sort((a, b) => a.name.localeCompare(b.name));
  $: members = me ? [me, ...others] : others;
</script>

<!-- Rows of one list on phones, tiles with gift pictures from sm up. -->
<a
  href={givingHref}
  class="mb-6 flex min-h-16 items-center gap-4 rounded-xl bg-white px-4 py-2.5 text-graphite transition-colors hover:bg-black/[0.03] active:bg-black/[0.06] dark:bg-sheet-dark dark:text-dark-text dark:hover:bg-[#242426] sm:mb-5 sm:rounded-2xl sm:px-5 sm:py-4 sm:hover:bg-white"
>
  <span
    class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent-600 text-white dark:bg-accent-500 sm:h-12 sm:w-12"
  >
    <Icon name="gift" size={22} />
  </span>
  <span class="min-w-0 flex-1">
    <span class="block sm:text-lg sm:font-semibold">{$t('giving.title')}</span>
    <span class="block text-sm text-black/60 dark:text-white/60">{givingSummary}</span>
  </span>
  <span class="text-black/30 dark:text-white/30"><Icon name="forward" size={18} /></span>
</a>

{#if !loading}
  <HolidayList {users} {currentUserId} {reservations} on:addOwn />
{/if}

<section class="pb-10" aria-labelledby="members-title">
  <h2
    id="members-title"
    class="px-4 text-xl font-semibold text-graphite dark:text-dark-text sm:sr-only"
  >
    {$t('users.title')}
  </h2>

  {#if loading}
    <p class="mt-3 px-4 text-sm text-black/60 dark:text-white/60 sm:px-0">{$t('app.loading')}</p>
  {:else}
    <ul
      class="mt-3 overflow-hidden rounded-xl bg-white dark:bg-sheet-dark sm:mt-0 sm:grid sm:grid-cols-2 sm:gap-5 sm:overflow-visible sm:rounded-none sm:bg-transparent dark:sm:bg-transparent 2xl:grid-cols-4"
    >
      {#each members as user (user.id)}
        {@const images = (user.preview_images || [])
          .filter((url) => !brokenImages[url])
          .slice(0, 3)}
        <li
          class="ml-[4.5rem] border-b border-black/[0.08] last:border-b-0 dark:border-white/[0.10] sm:ml-0 sm:border-b-0"
        >
          <a
            href={`#/${user.slug}`}
            class="-ml-[4.5rem] flex min-h-16 items-center gap-4 px-4 py-2.5 text-graphite transition-colors hover:bg-black/[0.03] active:bg-black/[0.06] dark:text-dark-text dark:hover:bg-white/[0.04] dark:active:bg-white/[0.08] sm:ml-0 sm:h-full sm:flex-wrap sm:gap-y-0 sm:overflow-hidden sm:rounded-2xl sm:bg-white sm:p-0 sm:hover:bg-white dark:sm:bg-sheet-dark dark:sm:hover:bg-[#242426]"
          >
            <span
              class="hidden h-44 w-full gap-px bg-black/[0.06] dark:bg-white/[0.10] sm:flex lg:h-56"
              aria-hidden="true"
            >
              {#each images as url (url)}
                <span class="gift-picture min-w-0 flex-1 p-3">
                  <img
                    src={url}
                    alt=""
                    loading="lazy"
                    on:error={() => (brokenImages = { ...brokenImages, [url]: true })}
                    class="h-full w-full object-contain"
                  />
                </span>
              {:else}
                <span
                  class="flex flex-1 items-center justify-center text-black/30 dark:text-white/40"
                >
                  <Icon name="gift" size={40} />
                </span>
              {/each}
            </span>
            <span
              class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-black/[0.05] text-xl dark:bg-white/[0.10] sm:my-5 sm:ml-5 sm:h-12 sm:w-12 sm:text-2xl"
              aria-hidden="true">{user.avatar_emoji || '🎁'}</span
            >
            <span class="min-w-0 flex-1 sm:py-5">
              <span class="block break-words sm:text-lg sm:font-semibold">{user.name}</span>
              <span class="block text-sm text-black/60 dark:text-white/60">
                {#if user.id === currentUserId}
                  {$t('users.myWishlist')}
                {:else if user.available_count > 0}
                  {$t('users.availableGifts', { count: user.available_count })}
                {:else}
                  {$t('users.noAvailableGifts')}
                {/if}
              </span>
            </span>
            <span class="text-black/30 dark:text-white/30 sm:mr-5"
              ><Icon name="forward" size={18} /></span
            >
          </a>
        </li>
      {/each}
    </ul>
    {#if others.length === 0}
      <p class="mt-3 px-4 text-sm text-black/60 dark:text-white/60 sm:px-0">
        {$t('users.onlyYou')}
      </p>
    {/if}
  {/if}
</section>
