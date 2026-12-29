<script>
  import { createEventDispatcher } from 'svelte';
  import { toasts } from './stores/toasts.js';
  import { t, formatPrice } from './utils/i18n.js';
  import { copyText } from './utils/clipboard.js';
  import { categoryName, priorityName } from './stores/references.js';
  import Icon from './components/Icon.svelte';
  import GiftDrawing, { drawingFor } from './GiftDrawing.svelte';
  import GiftWrap from './GiftWrap.svelte';

  export let gift;
  export let isLarge = false;
  export let isOwner = false;
  export let isGuestReservationOwner = false;
  /** A member who may link this reservation to their account by its secret code. */
  export let canClaim = false;

  const dispatch = createEventDispatcher();

  const secondaryButton =
    'h-10 whitespace-nowrap rounded-full bg-black/[0.05] px-4 text-sm font-medium text-graphite transition-colors hover:bg-black/[0.09] dark:bg-white/[0.10] dark:text-dark-text dark:hover:bg-white/[0.15]';
  const menuItem =
    'flex w-full items-center gap-3 px-4 py-2.5 text-left text-graphite transition-colors hover:bg-black/[0.04] dark:text-dark-text dark:hover:bg-white/[0.06]';

  let brokenImage = '';

  $: priority = gift.priority_code || 'medium';
  $: price = $formatPrice(gift);
  // The app's own copy; the shop's address until there is one.
  $: image = gift.image_copy_url || gift.image_url;
  $: hasImage = Boolean(image && image !== brokenImage);
  $: isAvailable = gift.status === 'available';
  // A joint gift is still open to other members.
  $: canJoin = Boolean(gift.joint?.open && !gift.joint.joined);
  $: isParticipant = Boolean(gift.joint?.joined && !gift.reserved_by_me);
  $: isActive = isAvailable || canJoin;
  $: isWrapped = !isActive && gift.status !== 'gifted';
  // Reserved and purchased look the same to others; the gift dialog tells them apart.
  $: statusText = isAvailable
    ? ''
    : gift.status === 'gifted'
      ? $t('status.gifted')
      : $t(
          canJoin
            ? 'joint.collecting'
            : isParticipant
              ? 'joint.youJoined'
              : gift.status === 'reserved' && isGuestReservationOwner
                ? 'status.reservedByYou'
                : gift.status === 'purchased' && gift.reserved_by_me
                  ? 'status.purchased'
                  : 'status.taken'
        );

  async function copyGiftLink() {
    try {
      await copyText(gift.link);
      toasts.success($t('toasts.copySuccess'));
    } catch {
      toasts.error($t('users.linkCopyFailed'));
    }
  }
</script>

<!-- A list row on phones (actions are in the sheet that opens on tap), a card from sm up. -->
<article
  class="relative flex h-full flex-col bg-white dark:bg-sheet-dark sm:rounded-2xl {isActive
    ? ''
    : 'text-black/60 dark:text-white/60'}"
>
  <button
    type="button"
    on:click={() => dispatch('view')}
    aria-label={$t('giftCard.viewDetails', { name: gift.name })}
    class="flex min-h-[76px] flex-1 items-center gap-3 px-4 py-3 text-left transition-colors active:bg-black/[0.05] dark:active:bg-white/[0.06] sm:flex-col sm:items-stretch sm:gap-0 sm:rounded-2xl sm:p-0 sm:active:bg-transparent"
  >
    <span
      class="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg sm:w-full sm:rounded-b-none sm:rounded-t-2xl {isLarge
        ? 'sm:h-56'
        : 'sm:h-40'} {hasImage
        ? 'gift-picture'
        : 'flex items-end justify-center bg-black/[0.04] dark:bg-white/[0.06]'}"
    >
      {#if hasImage}
        <img
          src={image}
          alt=""
          loading="lazy"
          on:error={() => (brokenImage = image)}
          class="h-full w-full object-cover sm:object-contain"
        />
      {:else}
        <svg viewBox="0 0 100 100" class="mb-[12%] h-[70%] sm:mb-5" aria-hidden="true">
          <GiftDrawing name={drawingFor(gift.category_code)} />
        </svg>
      {/if}
      <GiftWrap id={gift.id} wrapped={isWrapped} />
    </span>

    <span class="flex min-w-0 flex-1 flex-col sm:p-5">
      <span
        class="line-clamp-2 break-words leading-snug sm:line-clamp-none sm:font-semibold {isLarge
          ? 'sm:text-xl'
          : ''} {isActive ? 'text-graphite dark:text-dark-text' : ''}">{gift.name}</span
      >
      <span class="mt-0.5 text-sm text-black/60 dark:text-white/60 sm:mt-1">
        {#if statusText}
          <span
            class="my-0.5 inline-flex items-center gap-1 rounded-full bg-graphite py-0.5 pl-1.5 pr-2.5 text-[13px] font-medium text-white dark:bg-white/[0.85] dark:text-graphite"
          >
            <Icon name={gift.joint ? 'people' : 'check'} size={14} />{statusText}
          </span>
        {:else}
          <span class={priority === 'hot' ? 'font-medium text-accent-600 dark:text-accent-300' : ''}
            >{$priorityName(priority)}</span
          >
        {/if}
        {#if gift.category_code}
          <span class="hidden sm:block">{$categoryName(gift.category_code)}</span>
        {/if}
      </span>
      {#if gift.description}
        <span
          class="mt-3 hidden text-sm leading-relaxed text-black/60 dark:text-white/60 sm:line-clamp-2"
          >{gift.description}</span
        >
      {/if}
      {#if price}
        <span
          class="mt-0.5 text-sm tabular-nums sm:hidden {isActive
            ? 'text-graphite dark:text-dark-text'
            : ''}">{price}</span
        >
      {/if}
    </span>

    <span class="text-black/30 dark:text-white/30 sm:hidden"><Icon name="forward" size={18} /></span
    >
  </button>

  <div class="hidden px-5 pb-5 sm:block">
    {#if price || isOwner || gift.link}
      <div class="flex min-h-10 items-center justify-between gap-3">
        <span
          class="text-lg font-semibold tabular-nums {isActive
            ? 'text-graphite dark:text-dark-text'
            : ''}">{price}</span
        >

        {#if isOwner}
          <details class="owner-card-menu relative shrink-0">
            <summary
              class="flex h-10 w-10 cursor-pointer list-none items-center justify-center rounded-full text-graphite transition-colors hover:bg-black/[0.05] dark:text-dark-text dark:hover:bg-white/[0.10]"
              title={$t('filters.more')}
              aria-label={$t('filters.more')}
            >
              <Icon name="more" />
            </summary>
            <div
              class="absolute bottom-11 right-0 z-20 w-56 overflow-hidden rounded-xl bg-white py-1 text-sm shadow-raised dark:bg-[#2c2c2e]"
            >
              {#if gift.link}
                <a href={gift.link} target="_blank" rel="noopener noreferrer" class={menuItem}>
                  <Icon name="open" size={18} />{$t('actions.openLink')}
                </a>
                <button on:click={copyGiftLink} class={menuItem}>
                  <Icon name="link" size={18} />{$t('actions.copyLink')}
                </button>
              {/if}
              <button on:click={() => dispatch('edit')} class={menuItem}>
                <Icon name="edit" size={18} />{$t('actions.edit')}
              </button>
              {#if gift.status !== 'gifted'}
                <button on:click={() => dispatch('gifted')} class={menuItem}>
                  <Icon name="check" size={18} />{$t('actions.markGifted')}
                </button>
              {/if}
              <button
                on:click={() => dispatch('delete')}
                class="flex w-full items-center gap-3 px-4 py-2.5 text-left text-red-700 transition-colors hover:bg-red-500/10 dark:text-red-300"
              >
                <Icon name="trash" size={18} />{$t('actions.delete')}
              </button>
            </div>
          </details>
        {:else if gift.link}
          <a
            href={gift.link}
            target="_blank"
            rel="noopener noreferrer"
            class="inline-flex h-10 shrink-0 items-center gap-1.5 text-sm font-medium text-accent-600 hover:underline dark:text-accent-300"
          >
            {$t('actions.openLink')}<Icon name="open" size={16} />
          </a>
        {/if}
      </div>
    {/if}

    {#if !isOwner && gift.status !== 'gifted'}
      <div class="mt-3 flex flex-wrap gap-2 [&>button]:flex-1">
        {#if isAvailable}
          <button
            on:click={() => dispatch('reserve')}
            class="h-10 rounded-full bg-accent-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-accent-500 dark:bg-accent-500 dark:hover:bg-accent-400"
          >
            {$t('actions.reserve')}
          </button>
        {:else if canJoin}
          <button
            on:click={() => dispatch('join')}
            class="h-10 rounded-full bg-accent-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-accent-500 dark:bg-accent-500 dark:hover:bg-accent-400"
          >
            {$t('joint.join')}
          </button>
        {:else if isParticipant}
          <button on:click={() => dispatch('leave')} class={secondaryButton}>
            {$t('joint.leave')}
          </button>
        {:else if canClaim}
          <button on:click={() => dispatch('claim')} class={secondaryButton}>
            {$t('actions.claim')}
          </button>
        {:else}
          {#if gift.status === 'reserved'}
            <button on:click={() => dispatch('purchased')} class={secondaryButton}>
              {$t('actions.markPurchased')}
            </button>
          {/if}
          <button on:click={() => dispatch('unreserve')} class={secondaryButton}>
            {$t('actions.unreserve')}
          </button>
        {/if}
      </div>
    {/if}
  </div>
</article>

<style>
  .owner-card-menu summary::-webkit-details-marker {
    display: none;
  }
</style>
