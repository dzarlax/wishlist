<script>
  // What members can do besides the list itself, each with a small working picture
  import Icon from './components/Icon.svelte';
  import GiftDrawing from './GiftDrawing.svelte';
  import { t, formatPrice, formatDaysLeft } from './utils/i18n.js';

  const PRICE = 320;
  const friends = ['🐻', '🌸', '🎧', '🚲'];
  let joined = [true, true, false, false];
  $: count = joined.filter(Boolean).length;
  $: share = $formatPrice({
    price_amount: Number((PRICE / Math.max(count, 1)).toFixed(2)),
    price_currency: 'EUR',
  });

  const dates = [
    { id: 'first', emoji: '🌸', days: 0 },
    { id: 'second', emoji: '🐻', days: 12 },
    { id: 'third', emoji: '🚲', days: 40 },
  ];

  let filled = false;

  const row = 'flex items-center gap-3 rounded-xl bg-white px-3 dark:bg-black/[0.35]';
  const strong = 'font-medium text-graphite dark:text-dark-text';
  const muted = 'text-sm text-black/65 dark:text-white/70';
</script>

{#snippet caption(id)}
  <h3 class="mt-4 px-1 text-lg font-semibold text-graphite dark:text-dark-text">
    {$t(`users.privateHome.features.${id}.title`)}
  </h3>
  <p class="mt-1 px-1 leading-relaxed text-black/65 dark:text-white/65">
    {$t(`users.privateHome.features.${id}.body`)}
  </p>
{/snippet}

<section>
  <h2 class="px-1 text-2xl font-bold text-graphite dark:text-dark-text sm:text-3xl">
    {$t('users.privateHome.features.title')}
  </h2>
  <ul class="mt-6 grid gap-10 md:grid-cols-3 md:gap-6">
    <li>
      <div class="scene joint">
        <div class="flex items-end justify-center gap-4">
          <svg viewBox="0 0 100 100" class="h-20 w-20" aria-hidden="true">
            <GiftDrawing name="camera" />
          </svg>
          <p class="pb-1" aria-live="polite">
            <span class="block text-2xl font-bold text-graphite dark:text-dark-text">{share}</span>
            <span class={muted}>{$t('users.privateHome.features.joint.each')}</span>
          </p>
        </div>
        <div class="mt-5 flex justify-center gap-2">
          {#each friends as emoji, i (emoji)}
            <button
              type="button"
              aria-pressed={joined[i]}
              aria-label={$t('users.privateHome.features.joint.friend', { number: i + 1 })}
              on:click={() => (joined[i] = !joined[i])}
              disabled={joined[i] && count === 1}
              class="flex h-12 w-12 items-center justify-center rounded-full text-2xl transition {joined[
                i
              ]
                ? 'bg-white dark:bg-[#d8d8dc]'
                : 'bg-black/[0.08] opacity-60 dark:bg-white/[0.12]'}">{emoji}</button
            >
          {/each}
        </div>
      </div>
      {@render caption('joint')}
    </li>

    <li>
      <div class="scene holidays">
        <ul class="space-y-2">
          {#each dates as person (person.id)}
            <li class="{row} h-12">
              <span class="text-xl" aria-hidden="true">{person.emoji}</span>
              <span class="min-w-0 flex-1 truncate {strong}"
                >{$t(`users.privateHome.features.holidays.names.${person.id}`)}</span
              >
              <span class="whitespace-nowrap {muted}">{$formatDaysLeft(person.days)}</span>
            </li>
          {/each}
        </ul>
      </div>
      {@render caption('holidays')}
    </li>

    <li>
      <div class="scene link">
        <div class="{row} h-12">
          <span class="text-black/55 dark:text-white/60"><Icon name="link" size={18} /></span>
          <span class="min-w-0 flex-1 truncate {strong}">shop.example/teapot</span>
        </div>
        {#if filled}
          <button
            type="button"
            on:click={() => (filled = false)}
            class="{row} filled w-full text-left"
          >
            <svg viewBox="0 0 100 100" class="h-14 w-14 shrink-0" aria-hidden="true">
              <GiftDrawing name="teapot" />
            </svg>
            <span>
              <span class="block {strong}">{$t('users.privateHome.shelf.gifts.teapot')}</span>
              <span class={muted}>{$formatPrice({ price_amount: 35, price_currency: 'EUR' })}</span>
            </span>
          </button>
        {:else}
          <button
            type="button"
            on:click={() => (filled = true)}
            class="mt-2 h-12 w-full rounded-xl bg-accent-600 font-semibold text-white transition-colors hover:bg-accent-500 dark:bg-accent-500 dark:hover:bg-accent-400"
          >
            {$t('users.privateHome.features.link.fill')}
          </button>
        {/if}
      </div>
      {@render caption('link')}
    </li>
  </ul>
</section>

<style>
  /* The papers of GiftWrap */
  .scene {
    display: flex;
    flex-direction: column;
    justify-content: center;
    height: 13rem;
    padding: 1rem;
    border-radius: 1rem;
  }

  .joint {
    background: #f5e3b8;
  }

  .holidays {
    background: #f2d3c9;
  }

  .link {
    background: #cfe0e8;
  }

  :global(.dark) .joint {
    background: #544623;
  }

  :global(.dark) .holidays {
    background: #5a352c;
  }

  :global(.dark) .link {
    background: #2d4552;
  }

  .filled {
    margin-top: 0.5rem;
    padding-block: 0.5rem;
    animation: fill 0.35s cubic-bezier(0.3, 1.3, 0.5, 1);
  }

  @keyframes fill {
    from {
      transform: scale(0.94);
      opacity: 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .filled {
      animation: none;
    }
  }
</style>
