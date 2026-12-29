<script>
  import Icon from './components/Icon.svelte';
  import { createEventDispatcher } from 'svelte';
  import { fade } from 'svelte/transition';
  import { t, formatPrice, formatDate } from './utils/i18n.js';
  import { categoryName, priorityName } from './stores/references.js';
  import { copyText } from './utils/clipboard.js';
  import { toasts } from './stores/toasts.js';
  import { isBackdropActivation, dialogFocus, sheet } from './utils/modal.js';

  export let gift;
  export let isOwner = false;
  export let isGuestReservationOwner = false;
  /** A member who may link this reservation to their account by its secret code. */
  export let canClaim = false;

  const dispatch = createEventDispatcher();

  let brokenImage = '';
  $: image = gift.image_copy_url || gift.image_url;

  $: displayPrice = $formatPrice(gift);
  $: isDeleted = gift.deleted && gift.status !== 'gifted';
  $: joint = gift.joint;
  $: canJoin = Boolean(joint?.open && !joint.joined);
  $: isParticipant = Boolean(joint?.joined && !gift.reserved_by_me);
  // What each one would pay, the viewer included.
  $: people = joint ? joint.count + (canJoin ? 1 : 0) : 0;
  $: share =
    people > 1 && gift.price_amount
      ? $formatPrice({ ...gift, price_amount: Number((gift.price_amount / people).toFixed(2)) })
      : '';
  $: buyer = joint?.participants?.find((person) => person.organizer);
  // Who buys and where the money goes, for the role of the viewer
  $: jointHint = canJoin
    ? $t('joint.hintJoin')
    : gift.reserved_by_me
      ? $t(joint?.open ? 'joint.hintBuyerOpen' : 'joint.hintBuyer')
      : isParticipant && buyer
        ? $t('joint.hintParticipant', { name: buyer.name })
        : '';
  /** The event to send after the explanation of a joint gift. */
  let jointStart = '';
  $: statusLabel = isDeleted
    ? $t('status.deleted')
    : canJoin || (isParticipant && gift.status === 'reserved')
      ? $t(canJoin ? 'joint.collecting' : 'joint.youJoined')
      : gift.status === 'reserved' && !isOwner
        ? isGuestReservationOwner
          ? $t('status.reservedByYou')
          : $t('status.reservedByOther')
        : gift.status === 'available'
          ? $t('status.available')
          : $t(`status.${gift.status}`);
  async function copyGiftLink() {
    try {
      await copyText(gift.link);
      toasts.success($t('toasts.copySuccess'));
    } catch {
      toasts.error($t('users.linkCopyFailed'));
    }
  }

  const row =
    'flex min-h-12 w-full items-center gap-3 px-4 text-left text-graphite transition-colors hover:bg-black/[0.03] active:bg-black/[0.07] dark:text-dark-text dark:hover:bg-white/[0.04]';
  const primary =
    'inline-flex h-12 flex-1 items-center justify-center rounded-full bg-accent-600 px-6 font-semibold text-white transition-colors hover:bg-accent-500 dark:bg-accent-500 dark:hover:bg-accent-400';
  const secondary =
    'inline-flex h-12 flex-1 items-center justify-center rounded-full bg-black/[0.06] px-6 font-medium text-graphite transition-colors hover:bg-black/[0.10] dark:bg-white/[0.12] dark:text-dark-text dark:hover:bg-white/[0.18]';

  function handleKeydown(e) {
    if (e.key === 'Escape') {
      dispatch('close');
    }
  }

  function handleClickOutside(e) {
    if (e.target.classList.contains('modal-backdrop')) {
      dispatch('close');
    }
  }

  function handleBackdropKeydown(event) {
    if (!isBackdropActivation(event)) return;
    event.preventDefault();
    dispatch('close');
  }
</script>

<svelte:window on:keydown={handleKeydown} />

<div
  class="modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/40"
  transition:fade={{ duration: 200 }}
  on:click={handleClickOutside}
  on:keydown={handleBackdropKeydown}
  role="button"
  tabindex="-1"
  aria-label={$t('actions.close')}
>
  <div
    class="bg-ivory dark:bg-sheet-dark rounded-modal shadow-raised w-full max-w-[var(--width-modal-lg)] max-h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-3rem)] overflow-y-auto scrollbar-hide"
    transition:sheet
    {@attach dialogFocus}
    role="dialog"
    aria-modal="true"
    aria-labelledby="gift-modal-title"
    tabindex="-1"
  >
    <div
      class="sticky top-0 z-20 flex items-start justify-between gap-3 bg-ivory px-5 pb-3 pt-4 dark:bg-sheet-dark sm:px-7 sm:pt-6"
    >
      <div class="min-w-0">
        <h2
          id="gift-modal-title"
          class="break-words text-xl font-semibold leading-snug text-graphite dark:text-dark-text sm:text-2xl"
        >
          {gift.name}
        </h2>
        <p class="mt-1 text-black/60 dark:text-white/60">
          {displayPrice || $t('giftCard.noPrice')}
        </p>
      </div>
      <button
        on:click={() => dispatch('close')}
        class="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-black/[0.06] text-graphite transition-colors hover:bg-black/[0.10] dark:bg-white/[0.10] dark:text-dark-text dark:hover:bg-white/[0.15] sm:h-9 sm:w-9"
        aria-label={$t('actions.close')}
      >
        <Icon name="close" size={18} />
      </button>
    </div>

    <div class="space-y-5 px-5 pb-5 sm:px-7 sm:pb-7">
      {#if image && image !== brokenImage}
        <div class="gift-picture overflow-hidden rounded-xl">
          <img
            src={image}
            alt={gift.name}
            on:error={() => (brokenImage = image)}
            class="max-h-72 w-full object-contain sm:max-h-80"
          />
        </div>
      {/if}

      {#if gift.description}
        <p
          class="whitespace-pre-wrap break-words leading-relaxed text-graphite dark:text-dark-text"
        >
          {gift.description}
        </p>
      {/if}

      <dl
        class="divide-y divide-black/[0.08] rounded-xl bg-white px-4 dark:divide-white/[0.10] dark:bg-white/[0.08] [&>div]:flex [&>div]:min-h-12 [&>div]:items-center [&>div]:justify-between [&>div]:gap-4 [&>div]:py-2 [&_dd]:text-right [&_dd]:text-black/60 dark:[&_dd]:text-white/60 [&_dt]:text-graphite dark:[&_dt]:text-dark-text"
      >
        <div>
          <dt>{$t('filters.status')}</dt>
          <dd>{statusLabel}</dd>
        </div>
        {#if gift.priority_code}
          <div>
            <dt>{$t('modals.add.priority')}</dt>
            <dd>{$priorityName(gift.priority_code)}</dd>
          </div>
        {/if}
        {#if gift.category_code}
          <div>
            <dt>{$t('modals.add.category')}</dt>
            <dd>{$categoryName(gift.category_code)}</dd>
          </div>
        {/if}
        {#if isOwner && gift.reserved_at}
          <div>
            <dt>{$t('modals.view.reservedAt')}</dt>
            <dd>{$formatDate(gift.reserved_at)}</dd>
          </div>
        {/if}
        {#if isOwner && gift.created_at}
          <div>
            <dt>{$t('modals.view.createdAt')}</dt>
            <dd>{$formatDate(gift.created_at)}</dd>
          </div>
        {/if}
      </dl>

      {#if joint && !isDeleted}
        <section aria-labelledby="joint-title">
          <h3 id="joint-title" class="font-semibold text-graphite dark:text-dark-text">
            {$t('joint.title')}
          </h3>
          <p class="mt-1 text-sm text-black/60 dark:text-white/60">
            {$t('joint.count', { count: joint.count })}{#if share}. {$t(
                canJoin ? 'joint.shareWithYou' : 'joint.share',
                { price: share }
              )}{/if}
          </p>
          {#if jointHint}
            <p class="mt-1 text-sm leading-relaxed text-graphite dark:text-dark-text">
              {jointHint}
            </p>
          {/if}
          {#if joint.participants}
            <ul
              class="mt-3 divide-y divide-black/[0.08] rounded-xl bg-white px-4 dark:divide-white/[0.10] dark:bg-white/[0.08]"
            >
              {#each joint.participants as person, i (i)}
                <li class="flex min-h-12 items-center gap-3 py-2 text-graphite dark:text-dark-text">
                  <span aria-hidden="true">{person.avatar_emoji || '🎁'}</span>
                  <span class="min-w-0 flex-1 break-words"
                    >{person.name}{person.me ? ` (${$t('joint.you')})` : ''}</span
                  >
                  {#if person.organizer}
                    <span class="text-black/60 dark:text-white/60">{$t('joint.buys')}</span>
                  {/if}
                </li>
              {/each}
            </ul>
          {/if}
        </section>
      {/if}

      {#if gift.link || isOwner || gift.owner || gift.reserved_by_me}
        <div
          class="divide-y divide-black/[0.08] overflow-hidden rounded-xl bg-white dark:divide-white/[0.10] dark:bg-white/[0.08]"
        >
          {#if gift.link}
            <a href={gift.link} target="_blank" rel="noopener noreferrer" class={row}>
              <Icon name="open" />{$t('modals.view.openGiftPage')}
            </a>
            <button on:click={copyGiftLink} class={row}>
              <Icon name="link" />{$t('actions.copyLink')}
            </button>
          {/if}
          {#if gift.owner}
            <a href={`#/${gift.owner.slug}`} on:click={() => dispatch('close')} class={row}>
              <Icon name="gift" />{$t('users.wishlistOf', { name: gift.owner.name })}
            </a>
          {/if}
          {#if gift.reserved_by_me && gift.status === 'reserved' && !isDeleted}
            <button
              on:click={() => (joint?.open ? dispatch('close-joint') : (jointStart = 'open-joint'))}
              class={row}
            >
              <Icon name="people" />{$t(joint?.open ? 'joint.stop' : 'joint.offer')}
            </button>
          {/if}
          {#if isOwner}
            <button on:click={() => dispatch('edit')} class={row}>
              <Icon name="edit" />{$t('actions.edit')}
            </button>
            {#if gift.status !== 'gifted'}
              <button on:click={() => dispatch('gifted')} class={row}>
                <Icon name="check" />{$t('actions.markGifted')}
              </button>
            {/if}
            <button
              on:click={() => dispatch('delete')}
              class="flex min-h-12 w-full items-center gap-3 px-4 text-left text-red-700 transition-colors hover:bg-red-500/10 dark:text-red-300"
            >
              <Icon name="trash" />{$t('actions.delete')}
            </button>
          {/if}
        </div>
      {/if}
    </div>

    {#if !isOwner && gift.status !== 'gifted'}
      <div
        class="sticky bottom-0 z-20 flex flex-wrap gap-2 bg-ivory px-5 pb-5 pt-2 dark:bg-sheet-dark sm:px-7"
      >
        {#if jointStart}
          <div class="w-full rounded-xl bg-white p-4 dark:bg-white/[0.08]" role="status">
            <h3 class="font-semibold text-graphite dark:text-dark-text">{$t('joint.howTitle')}</h3>
            <ol
              class="mt-2 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-graphite dark:text-dark-text"
            >
              {#each ['howBuy', 'howJoin', 'howMoney'] as step (step)}
                <li>{$t(`joint.${step}`)}</li>
              {/each}
            </ol>
          </div>
          <button on:click={() => dispatch(jointStart)} class="{primary} basis-full">
            {$t('joint.start')}
          </button>
          <button on:click={() => (jointStart = '')} class={secondary}>
            {$t('actions.cancel')}
          </button>
        {:else if isDeleted}
          <button on:click={() => dispatch('dismiss')} class={secondary}>
            {$t('giving.dismiss')}
          </button>
        {:else if gift.status === 'available'}
          <button on:click={() => dispatch('reserve')} class={primary}>
            {$t('actions.reserve')}
          </button>
          {#if canClaim}
            <button on:click={() => (jointStart = 'reserve-joint')} class={secondary}>
              {$t('joint.reserve')}
            </button>
          {/if}
        {:else if canJoin}
          <button on:click={() => dispatch('join')} class={primary}>
            {$t('joint.join')}
          </button>
        {:else if isParticipant}
          <button on:click={() => dispatch('leave')} class={secondary}>
            {$t('joint.leave')}
          </button>
        {:else if canClaim}
          <button on:click={() => dispatch('claim')} class={secondary}>
            {$t('actions.claim')}
          </button>
        {:else}
          {#if gift.status === 'reserved'}
            <button on:click={() => dispatch('purchased')} class={primary}>
              {$t('actions.markPurchased')}
            </button>
          {/if}
          <button on:click={() => dispatch('unreserve')} class={secondary}>
            {$t('modals.view.cancelReservation')}
          </button>
        {/if}
      </div>
    {/if}
  </div>
</div>
