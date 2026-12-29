<script>
  import { createEventDispatcher } from 'svelte';
  import { t, formatPrice } from './utils/i18n.js';
  import Icon from './components/Icon.svelte';

  export let reservations = [];
  export let loading = false;
  export let failed = false;

  const dispatch = createEventDispatcher();

  let brokenImages = {};

  // Shown in the row from sm up; on phones the dialog of the gift has them.
  const rowActions = {
    deleted: ['dismiss', 'giving.dismiss'],
    toBuy: ['purchased', 'actions.markPurchased'],
  };

  // A gift the owner already has is history, even if they have deleted it since.
  function groupOf({ status, deleted, joint, reserved_by_me }) {
    if (status === 'gifted') return 'given';
    if (deleted) return 'deleted';
    if (status === 'purchased') return 'toGive';
    return joint?.joined && !reserved_by_me ? 'joined' : 'toBuy';
  }

  $: groups = ['deleted', 'toBuy', 'joined', 'toGive', 'given']
    .map((key) => ({ key, gifts: reservations.filter((gift) => groupOf(gift) === key) }))
    .filter((group) => group.gifts.length > 0);
</script>

<!-- Gifts the member has reserved in other wishlists. Only they can see this page. -->
<div class="max-w-3xl space-y-7 pb-10">
  {#if loading}
    <p class="px-4 text-sm text-black/60 dark:text-white/60 sm:px-0">{$t('app.loading')}</p>
  {:else if failed && reservations.length === 0}
    <p class="px-4 text-black/60 dark:text-white/60 sm:px-0">{$t('app.error')}</p>
  {:else if groups.length === 0}
    <div class="px-4 sm:px-0">
      <h2 class="text-xl font-semibold text-graphite dark:text-dark-text">
        {$t('giving.empty')}
      </h2>
      <p class="mt-2 max-w-prose leading-relaxed text-black/60 dark:text-white/60">
        {$t('giving.emptyHint')}
      </p>
    </div>
  {:else}
    {#each groups as group (group.key)}
      <section aria-labelledby={`giving-${group.key}`}>
        <h2
          id={`giving-${group.key}`}
          class="px-4 text-xl font-semibold text-graphite dark:text-dark-text sm:px-0"
        >
          {$t(`giving.${group.key}`)}
        </h2>
        {#if group.key === 'deleted'}
          <p class="mt-1 px-4 text-sm text-black/60 dark:text-white/60 sm:px-0">
            {$t('giving.deletedHint')}
          </p>
        {/if}
        <ul class="mt-3 overflow-hidden rounded-xl bg-white dark:bg-sheet-dark sm:rounded-2xl">
          {#each group.gifts as gift (gift.id)}
            {@const price = $formatPrice(gift)}
            {@const image = gift.image_copy_url || gift.image_url}
            <li
              class="flex items-center border-b border-black/[0.08] last:border-b-0 dark:border-white/[0.10]"
            >
              <button
                type="button"
                on:click={() => dispatch('view', gift)}
                aria-label={$t('giftCard.viewDetails', { name: gift.name })}
                class="flex min-h-[76px] min-w-0 flex-1 items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-black/[0.03] active:bg-black/[0.06] dark:hover:bg-white/[0.04] dark:active:bg-white/[0.08] sm:gap-4"
              >
                {#if image && !brokenImages[gift.id]}
                  <span
                    class="gift-picture h-14 w-14 shrink-0 overflow-hidden rounded-lg sm:h-16 sm:w-16"
                  >
                    <img
                      src={image}
                      alt=""
                      loading="lazy"
                      on:error={() => (brokenImages = { ...brokenImages, [gift.id]: true })}
                      class="h-full w-full object-cover sm:object-contain"
                    />
                  </span>
                {:else}
                  <span
                    class="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-black/[0.04] text-black/40 dark:bg-white/[0.08] dark:text-white/50 sm:h-16 sm:w-16"
                  >
                    <Icon name="gift" size={24} />
                  </span>
                {/if}
                <span class="min-w-0 flex-1">
                  <span
                    class="line-clamp-2 break-words leading-snug text-graphite dark:text-dark-text sm:font-medium"
                    >{gift.name}</span
                  >
                  <span class="mt-0.5 block text-sm text-black/60 dark:text-white/60"
                    >{$t('giving.for', { name: gift.owner.name })}</span
                  >
                  {#if price}
                    <span
                      class="mt-0.5 block text-sm tabular-nums text-graphite dark:text-dark-text"
                      >{price}</span
                    >
                  {/if}
                  {#if gift.joint}
                    <span class="mt-0.5 block text-sm text-black/60 dark:text-white/60"
                      >{$t('joint.count', { count: gift.joint.count })}</span
                    >
                  {/if}
                </span>
                <span
                  class="text-black/30 dark:text-white/30 {rowActions[group.key]
                    ? 'sm:hidden'
                    : ''}"><Icon name="forward" size={18} /></span
                >
              </button>
              {#if rowActions[group.key]}
                {@const [event, label] = rowActions[group.key]}
                <button
                  type="button"
                  on:click={() => dispatch(event, gift)}
                  class="mr-4 hidden h-10 shrink-0 whitespace-nowrap rounded-full bg-black/[0.05] px-4 text-sm font-medium text-graphite transition-colors hover:bg-black/[0.09] dark:bg-white/[0.10] dark:text-dark-text dark:hover:bg-white/[0.15] sm:block"
                >
                  {$t(label)}
                </button>
              {/if}
            </li>
          {/each}
        </ul>
      </section>
    {/each}
    <p class="px-4 text-sm text-black/60 dark:text-white/60 sm:px-0">{$t('giving.private')}</p>
  {/if}
</div>
