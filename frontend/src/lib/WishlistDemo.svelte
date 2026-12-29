<script>
  // An example of a wishlist on the guests' home page, as its owner and as friends see it
  import Icon from './components/Icon.svelte';
  import GiftDrawing from './GiftDrawing.svelte';
  import GiftWrap from './GiftWrap.svelte';
  import WishlistCover from './WishlistCover.svelte';
  import { t, formatPrice } from './utils/i18n.js';

  const SIDES = ['owner', 'friends'];
  // `friends` is what they see on a gift that the owner sees only as taken
  const gifts = [
    { id: 'camera', price: 320, friends: 'joint' },
    { id: 'headphones', price: 90, friends: 'taken' },
    { id: 'teapot', price: 35, friends: 'mine' },
    { id: 'plant', price: 20, friends: 'free' },
  ];
  const badges = { joint: 'joint.collecting', taken: 'status.taken', mine: 'status.reservedByYou' };

  const holiday = { days: 12, date: new Date(Date.now() + 12 * 24 * 60 * 60 * 1000) };

  let side = 'owner';
  $: user = { id: 2, name: $t('users.privateHome.demo.name'), avatar_emoji: '🦊' };
  $: rows = gifts.map((gift) => {
    const state = side === 'owner' && gift.friends !== 'free' ? 'taken' : gift.friends;
    return { ...gift, state, open: state === 'free' || state === 'joint' };
  });
</script>

<div class="grid items-center gap-6 lg:grid-cols-2 lg:gap-14">
  <div class="px-1">
    <h2 class="text-balance text-2xl font-bold text-graphite dark:text-dark-text sm:text-3xl">
      {$t('users.privateHome.how.title')}
    </h2>
    <p class="mt-3 leading-relaxed text-black/65 dark:text-white/65">
      {$t('users.privateHome.how.body')}
    </p>

    <div
      class="mt-5 flex rounded-full bg-black/[0.06] p-1 dark:bg-white/[0.12] sm:inline-flex"
      role="group"
      aria-label={$t('users.privateHome.how.title')}
    >
      {#each SIDES as name (name)}
        <button
          type="button"
          aria-pressed={side === name}
          on:click={() => (side = name)}
          class="h-11 flex-1 whitespace-nowrap rounded-full px-4 font-medium transition-colors sm:px-6 {side ===
          name
            ? 'bg-white text-graphite dark:bg-white/[0.22] dark:text-dark-text'
            : 'text-black/65 dark:text-white/65'}"
        >
          {$t(`users.privateHome.demo.${name}`)}
        </button>
      {/each}
    </div>
    <p
      class="mt-4 leading-relaxed text-graphite dark:text-dark-text sm:min-h-20"
      aria-live="polite"
    >
      {$t(`users.privateHome.demo.${side}Hint`)}
    </p>
  </div>

  <div class="cover-0 overflow-hidden rounded-2xl bg-white dark:bg-sheet-dark">
    <WishlistCover {user} {holiday} embedded />
    <ul class="px-4 pb-2 pt-7">
      {#each rows as gift, i (gift.id)}
        <li
          class="flex min-h-20 items-center gap-3 border-black/[0.08] py-3 dark:border-white/[0.10] {i
            ? 'border-t'
            : ''}"
        >
          <span class="picture bg-black/[0.04] dark:bg-white/[0.06]">
            <svg viewBox="-16 -16 132 132" class="h-full w-full" aria-hidden="true">
              <GiftDrawing name={gift.id} />
            </svg>
            <GiftWrap id={900 + i} wrapped={!gift.open} />
          </span>
          <span class="min-w-0 flex-1">
            <span
              class="block truncate font-medium {gift.open
                ? 'text-graphite dark:text-dark-text'
                : 'text-black/60 dark:text-white/60'}"
              >{$t(`users.privateHome.shelf.gifts.${gift.id}`)}</span
            >
            <span class="block text-sm text-black/60 dark:text-white/60"
              >{$formatPrice({ price_amount: gift.price, price_currency: 'EUR' })}</span
            >
          </span>
          {#if gift.state === 'free'}
            <span class="text-sm font-medium text-accent-600 dark:text-accent-300"
              >{$t('users.privateHome.shelf.free')}</span
            >
          {:else}
            <span
              class="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-graphite px-3 py-1 text-sm font-medium text-white dark:bg-white/[0.85] dark:text-graphite"
            >
              <span class="hidden sm:block"
                ><Icon name={gift.state === 'joint' ? 'people' : 'check'} size={14} /></span
              >{$t(badges[gift.state])}
            </span>
          {/if}
        </li>
      {/each}
    </ul>
  </div>
</div>

<style>
  .picture {
    --ribbon-half: 3px;
    --bow: 38px;
    position: relative;
    flex-shrink: 0;
    width: 56px;
    height: 56px;
    overflow: hidden;
    border-radius: 0.5rem;
  }
</style>
