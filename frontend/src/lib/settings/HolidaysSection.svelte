<script>
  import { createEventDispatcher } from 'svelte';
  import { t, formatDayMonth, monthNames } from '../utils/i18n.js';
  import { createHoliday, deleteHoliday } from '../utils/api.js';
  import { toasts } from '../stores/toasts.js';
  import Icon from '../components/Icon.svelte';
  import { field, hint, label, list, primary, row, secondary } from './styles.js';

  export let holidays = [];
  export let loaded = false;

  const dispatch = createEventDispatcher();

  let adding = false;
  let isBirthday = true;
  let title = '';
  let month = 1;
  let day = 1;
  let saving = false;

  $: hasBirthday = holidays.some((holiday) => !holiday.title);
  $: showForm = adding || (loaded && holidays.length === 0);
  // 2024 is a leap year: 29 February may be chosen.
  $: daysInMonth = new Date(2024, month, 0).getDate();
  $: if (day > daysInMonth) day = daysInMonth;
  $: if (hasBirthday) isBirthday = false;

  async function change(request) {
    if (saving) return;
    saving = true;
    try {
      await request();
      title = '';
      adding = false;
      dispatch('changed');
    } catch (error) {
      toasts.error(error.message);
    } finally {
      saving = false;
    }
  }

  const add = () =>
    change(() => createHoliday({ title: isBirthday ? null : title.trim(), month, day }));
</script>

<div class="space-y-5">
  <p class={hint}>{$t('holidays.mineHint')}</p>

  {#if holidays.length > 0}
    <ul class={list}>
      {#each holidays as holiday (holiday.id)}
        {@const name = holiday.title || $t('holidays.birthday')}
        <li class="{row} !py-0 !pr-1">
          <span class="min-w-0 flex-1 break-words py-2">{name}</span>
          <span class="shrink-0 text-black/60 dark:text-white/60"
            >{$formatDayMonth(new Date(2024, holiday.month - 1, holiday.day))}</span
          >
          <button
            type="button"
            on:click={() => change(() => deleteHoliday(holiday.id))}
            disabled={saving}
            aria-label={$t('holidays.remove', { name })}
            class="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-black/60 hover:text-red-700 disabled:opacity-50 dark:text-white/60 dark:hover:text-red-300"
          >
            <Icon name="trash" size={18} />
          </button>
        </li>
      {/each}
    </ul>
  {/if}

  {#if showForm}
    <form on:submit|preventDefault={add} class="space-y-5">
      <div>
        <label for="holiday-kind" class={label}>{$t('holidays.kind')}</label>
        <select id="holiday-kind" bind:value={isBirthday} class={field}>
          {#if !hasBirthday}
            <option value={true}>{$t('holidays.birthday')}</option>
          {/if}
          <option value={false}>{$t('holidays.other')}</option>
        </select>
      </div>
      {#if !isBirthday}
        <div>
          <label for="holiday-title" class={label}>{$t('holidays.name')}</label>
          <input
            id="holiday-title"
            bind:value={title}
            maxlength="60"
            required
            placeholder={$t('holidays.namePlaceholder')}
            class={field}
          />
        </div>
      {/if}
      <div class="flex gap-3">
        <div class="w-24">
          <label for="holiday-day" class={label}>{$t('holidays.day')}</label>
          <select id="holiday-day" bind:value={day} class={field}>
            {#each Array.from({ length: daysInMonth }, (_, i) => i + 1) as value (value)}
              <option {value}>{value}</option>
            {/each}
          </select>
        </div>
        <div class="min-w-0 flex-1">
          <label for="holiday-month" class={label}>{$t('holidays.month')}</label>
          <select id="holiday-month" bind:value={month} class={field}>
            {#each $monthNames as name, i (i)}
              <option value={i + 1}>{name}</option>
            {/each}
          </select>
        </div>
      </div>
      <button type="submit" disabled={saving || (!isBirthday && !title.trim())} class={primary}>
        {$t('holidays.add')}
      </button>
    </form>
  {:else if loaded}
    <button type="button" on:click={() => (adding = true)} class={secondary}>
      {$t('holidays.addAnother')}
    </button>
  {/if}
</div>
