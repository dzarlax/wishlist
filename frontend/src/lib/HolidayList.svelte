<script>
  import { createEventDispatcher } from 'svelte';
  import { t, formatDayMonth, formatDaysLeft } from './utils/i18n.js';
  import { upcomingHolidays, calendarFile } from './utils/holidays.js';
  import Icon from './components/Icon.svelte';

  export let users = [];
  export let currentUserId;
  export let reservations = [];

  const dispatch = createEventDispatcher();
  const SOON_DAYS = 60;

  $: me = users.find((user) => user.id === currentUserId);
  $: holidays = upcomingHolidays(users.filter((user) => user.id !== currentUserId));
  // The nearest one is always here, so the calendar button is too.
  $: shown = holidays.filter((holiday, i) => i === 0 || holiday.days <= SOON_DAYS).slice(0, 5);
  $: needsOwn = Boolean(me && !me.holidays?.length);
  $: chosenFor = new Set(
    reservations
      .filter((gift) => gift.status !== 'gifted' && !gift.deleted)
      .map((gift) => gift.owner?.slug)
  );

  const nameOf = (holiday, translate) => holiday.title || translate('holidays.birthday');

  function addToCalendar() {
    const page = `${window.location.origin}${window.location.pathname}`;
    const text = calendarFile(
      holidays.map((holiday) => ({
        ...holiday,
        summary: `${holiday.user.name}: ${nameOf(holiday, $t)}`,
        url: `${page}#/${holiday.user.slug}`,
      }))
    );
    const url = URL.createObjectURL(new Blob([text], { type: 'text/calendar;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'wishlist-holidays.ics';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  const action =
    'flex min-h-12 w-full items-center gap-3 px-4 text-left text-accent-600 transition-colors hover:bg-black/[0.03] active:bg-black/[0.06] dark:text-accent-300 dark:hover:bg-white/[0.04] sm:px-5';
</script>

{#if shown.length > 0 || needsOwn}
  <section class="mb-6 sm:mb-5" aria-labelledby="holidays-title">
    <h2
      id="holidays-title"
      class="mb-3 px-4 text-xl font-semibold text-graphite dark:text-dark-text sm:px-0"
    >
      {$t('holidays.title')}
    </h2>
    <ul
      class="divide-y divide-black/[0.08] overflow-hidden rounded-xl bg-white dark:divide-white/[0.10] dark:bg-sheet-dark sm:rounded-2xl"
    >
      {#each shown as holiday (holiday.id)}
        <li>
          <a
            href={`#/${holiday.user.slug}`}
            class="flex min-h-16 items-center gap-4 px-4 py-2.5 text-graphite transition-colors hover:bg-black/[0.03] active:bg-black/[0.06] dark:text-dark-text dark:hover:bg-white/[0.04] sm:px-5"
          >
            <span class="min-w-0 flex-1">
              <span class="block break-words">{holiday.user.name}</span>
              <span class="block break-words text-sm text-black/60 dark:text-white/60"
                >{nameOf(holiday, $t)}, {$formatDayMonth(holiday.date)}</span
              >
            </span>
            <span class="shrink-0 text-right text-sm">
              <span class="block">{$formatDaysLeft(holiday.days)}</span>
              <span class="block text-black/60 dark:text-white/60"
                >{$t(
                  chosenFor.has(holiday.user.slug) ? 'holidays.giftChosen' : 'holidays.noGift'
                )}</span
              >
            </span>
          </a>
        </li>
      {/each}
      {#if shown.length > 0}
        <li>
          <button type="button" on:click={addToCalendar} class={action}>
            <Icon name="calendar" />{$t('holidays.addToCalendar')}
          </button>
        </li>
      {/if}
      {#if needsOwn}
        <li>
          <button type="button" on:click={() => dispatch('addOwn')} class={action}>
            <Icon name="plus" />{$t('holidays.addOwn')}
          </button>
        </li>
      {/if}
    </ul>
  </section>
{/if}
