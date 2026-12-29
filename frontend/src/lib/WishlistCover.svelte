<script>
  // The top of a wishlist: wrapping paper with the avatar in place of the bow's knot.
  // Dressed up for a holiday: a garland two weeks before it, confetti on the day.
  import { t, formatDayMonth, formatDaysLeft } from './utils/i18n.js';

  export let user;
  /** The nearest holiday, for members only: guests must not learn the date. */
  export let holiday = null;
  /** An example inside another page, not the top of the page itself. */
  export let embedded = false;

  const FLAGS = ['#F2C14E', '#D9573F', '#6CA6C1', '#3C9A70'];
  const flags = Array.from({ length: 8 }, (_, i) => {
    const at = (i + 0.5) / 8;
    return { x: at * 240, y: 64 * at * (1 - at), color: FLAGS[i % 4] };
  });
  const between = (min, max) => min + Math.random() * (max - min);
  const confetti = Array.from({ length: 70 }, (_, i) => ({
    left: between(0, 100),
    delay: between(0, 1.6),
    duration: between(2.6, 4.4),
    drift: between(-80, 80),
    round: i % 3 === 0,
    color: FLAGS[i % 4],
  }));

  $: isToday = holiday?.days === 0;
  $: isSoon = Boolean(holiday && holiday.days <= 14);
  $: title = holiday ? holiday.title || $t('holidays.birthday') : '';
</script>

<section
  class:embedded
  class="cover relative overflow-hidden px-4 pb-4 text-center text-white sm:pb-5"
>
  <svg class="absolute inset-0 h-full w-full" aria-hidden="true">
    <defs>
      <pattern id="cover-dots" width="28" height="28" patternUnits="userSpaceOnUse">
        <circle cx="7" cy="7" r="3" fill="#fff" />
        <circle cx="21" cy="21" r="3" fill="#fff" />
      </pattern>
      <pattern
        id="cover-stripes"
        width="26"
        height="26"
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(45)"
      >
        <rect width="11" height="26" fill="#fff" />
      </pattern>
    </defs>
    <rect
      width="100%"
      height="100%"
      fill="url(#{user.id % 2 ? 'cover-dots' : 'cover-stripes'})"
      opacity={user.id % 2 ? 0.1 : 0.07}
    />
  </svg>

  <div class="relative mx-auto h-16 w-16 sm:h-20 sm:w-20">
    <span class="ribbon" aria-hidden="true"></span>
    <svg class="bow" viewBox="0 0 220 110" aria-hidden="true">
      <path d="M110 55L70 108l24-6 14 8 8-50zM110 55l40 53-24-6-14 8-8-50z" class="shade" />
      <path d="M110 55C84-8 8-6 6 32s62 54 104 23z" />
      <path d="M110 55c26-63 102-61 104-23s-62 54-104 23z" />
      <path
        d="M100 48C78 14 34 12 34 32s34 28 66 16zM120 48c22-34 66-36 66-16s-34 28-66 16z"
        class="shade"
      />
    </svg>
    <span
      class="absolute inset-0 flex items-center justify-center rounded-full bg-white text-4xl dark:bg-[#d8d8dc] sm:text-5xl"
      aria-hidden="true">{user.avatar_emoji || '🎁'}</span
    >
  </div>

  <svelte:element
    this={embedded ? 'h3' : 'h1'}
    class="relative mx-auto mt-3 max-w-3xl break-words text-2xl font-bold leading-tight sm:text-4xl"
  >
    {user.name}
  </svelte:element>
  {#if holiday}
    <p class="relative mt-0.5 font-medium sm:mt-1 sm:text-lg">
      {#if isToday}
        {$t('holidays.today', { holiday: title })}
      {:else}
        {title}
        {$formatDaysLeft(holiday.days)},
        <span class="whitespace-nowrap">{$formatDayMonth(holiday.date)}</span>
      {/if}
    </p>
  {/if}
</section>

{#if isSoon}
  <!-- Hangs from the lower edge of the paper, mostly over the gap below it -->
  <div class="garland relative z-10 flex h-3 justify-center sm:h-4" aria-hidden="true">
    <div class="absolute flex w-screen justify-center overflow-hidden">
      {#each Array(12) as _, i (i)}
        <svg width="240" height="44" viewBox="0 0 240 44" class="shrink-0">
          {#each flags as flag (flag.x)}
            <path d="M{flag.x - 10} {flag.y}h20l-10 20z" fill={flag.color} />
          {/each}
          <path d="M0 0Q120 32 240 0" fill="none" stroke="var(--cover-ribbon)" stroke-width="2" />
        </svg>
      {/each}
    </div>
  </div>
{/if}

{#if isToday}
  <div class="confetti" aria-hidden="true">
    {#each confetti as piece, i (i)}
      <span
        class:round={piece.round}
        style="left: {piece.left}%; background: {piece.color}; --drift: {piece.drift}px; animation-delay: {piece.delay}s; animation-duration: {piece.duration}s"
      ></span>
    {/each}
  </div>
{/if}

<style>
  /* The paper starts under the header, and the bow is in the free middle of its row */
  .cover {
    margin-top: calc(-3.5rem - env(safe-area-inset-top));
    padding-top: calc(env(safe-area-inset-top) + 0.75rem);
    background: var(--cover);
  }

  .cover.embedded {
    margin-top: 0;
    padding-top: 1rem;
  }

  .ribbon {
    position: absolute;
    top: calc(50% - 6px);
    left: 50%;
    width: 100vw;
    height: 12px;
    background: var(--cover-ribbon);
    transform: translateX(-50%);
  }

  .bow {
    position: absolute;
    top: 50%;
    left: 50%;
    width: 235%;
    max-width: none;
    fill: var(--cover-ribbon);
    transform: translate(-50%, -50%);
  }

  .shade {
    fill: var(--cover-shade);
  }

  .confetti {
    position: fixed;
    inset: 0;
    z-index: 40;
    overflow: hidden;
    pointer-events: none;
  }

  .confetti span {
    position: absolute;
    top: -20px;
    width: 9px;
    height: 14px;
    border-radius: 2px;
    animation: fall linear both;
  }

  .confetti .round {
    height: 9px;
    border-radius: 50%;
  }

  @keyframes fall {
    to {
      transform: translate(var(--drift), 105vh) rotate(720deg);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .confetti {
      display: none;
    }
  }
</style>
