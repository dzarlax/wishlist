<script>
  // Try-out of a reservation on the guests' home page: a tapped gift gets wrapped
  import GiftDrawing from './GiftDrawing.svelte';
  import { t } from './utils/i18n.js';

  // `box` is the size of the wrapped gift: every drawing stands on the lower edge of 100x100
  const gifts = [
    { id: 'headphones', box: [78, 68], paper: '#1F7A55', ribbon: '#F2C14E', pattern: 'dots' },
    { id: 'books', box: [84, 52], paper: '#D9573F', ribbon: '#F0D5A2', pattern: 'plain' },
    { id: 'plant', box: [56, 80], paper: '#F2C14E', ribbon: '#D9573F', pattern: 'stripes' },
    { id: 'camera', box: [84, 60], paper: '#6CA6C1', ribbon: '#F0D5A2', pattern: 'stripes' },
    { id: 'teapot', box: [76, 70], paper: '#D9573F', ribbon: '#F2C14E', pattern: 'dots' },
    { id: 'game', box: [80, 56], paper: '#1F7A55', ribbon: '#F0D5A2', pattern: 'plain' },
  ];

  let wrapped = { books: true };
  let lastId = null;

  function toggle(id) {
    wrapped = { ...wrapped, [id]: !wrapped[id] };
    lastId = id;
  }

  $: hint =
    lastId && wrapped[lastId]
      ? $t('users.privateHome.shelf.taken')
      : $t('users.privateHome.shelf.hint');
</script>

<div>
  <ul class="grid grid-cols-3 gap-y-5 sm:gap-y-8">
    {#each gifts as { id, box: [width, height], paper, ribbon, pattern } (id)}
      {@const left = 50 - width / 2}
      {@const top = 100 - height}
      <li>
        <button
          type="button"
          on:click={() => toggle(id)}
          class="group flex w-full flex-col items-center rounded-lg text-center"
        >
          <svg
            viewBox="0 0 100 100"
            class="w-[76%] max-w-36 overflow-visible transition-transform duration-200 group-hover:-translate-y-1 group-active:translate-y-0"
            aria-hidden="true"
          >
            <g class="thing" class:hidden-thing={wrapped[id]}>
              <GiftDrawing name={id} />
            </g>

            <g class="parcel" class:unwrapped={!wrapped[id]}>
              <defs>
                <clipPath id="paper-{id}">
                  <rect x={left} y={top} {width} {height} rx="3" />
                </clipPath>
              </defs>
              <rect x={left} y={top} {width} {height} rx="3" fill={paper} />
              <g clip-path="url(#paper-{id})">
                {#if pattern === 'dots'}
                  <g fill="#fff" fill-opacity="0.35">
                    {#each Array(7) as _, row (row)}
                      {#each Array(8) as _, column (column)}
                        <circle
                          cx={left + 5 + column * 13 + (row % 2) * 6.5}
                          cy={top + 6 + row * 12}
                          r="2"
                        />
                      {/each}
                    {/each}
                  </g>
                {:else if pattern === 'stripes'}
                  <g stroke="#fff" stroke-opacity="0.35" stroke-width="4">
                    {#each Array(14) as _, line (line)}
                      <path d="M{left - 70 + line * 13} 100l{height} -{height}" />
                    {/each}
                  </g>
                {/if}
                <path
                  d="M50 {top}V100M{left} {top + height * 0.55}h{width}"
                  stroke={ribbon}
                  stroke-width="8"
                />
              </g>
              <g class="bow" style="transform-origin: 50px {top}px" fill={ribbon}>
                <path d="M50 {top}c-8-18-28-20-28-9 0 9 16 11 28 9z" />
                <path d="M50 {top}c8-18 28-20 28-9 0 9-16 11-28 9z" />
                <circle cx="50" cy={top - 1} r="5.5" />
              </g>
            </g>
          </svg>
          <span class="shelf-board h-1.5 w-full bg-black/[0.12] dark:bg-white/[0.20]"></span>
          <span class="mt-2 px-1 text-sm font-medium text-graphite dark:text-dark-text">
            {$t(`users.privateHome.shelf.gifts.${id}`)}
          </span>
          <span
            class="text-sm {wrapped[id]
              ? 'text-black/60 dark:text-white/60'
              : 'text-accent-600 dark:text-accent-300'}"
          >
            {$t(wrapped[id] ? 'users.privateHome.shelf.busy' : 'users.privateHome.shelf.free')}
          </span>
        </button>
      </li>
    {/each}
  </ul>
  <p
    class="mx-auto mt-5 min-h-12 max-w-[24rem] text-balance text-center text-sm leading-relaxed text-black/65 dark:text-white/65"
    aria-live="polite"
  >
    {hint}
  </p>
</div>

<style>
  .thing,
  .parcel {
    transform-origin: 50px 100px;
    transition:
      transform 0.32s cubic-bezier(0.3, 1.3, 0.5, 1),
      opacity 0.12s;
  }

  .hidden-thing {
    transform: scale(0.8);
    opacity: 0;
  }

  .unwrapped {
    transform: scale(0.9, 0);
    opacity: 0;
  }

  .bow {
    transition: transform 0.3s cubic-bezier(0.3, 1.6, 0.5, 1) 0.16s;
  }

  .unwrapped .bow {
    transform: scale(0);
    transition-delay: 0s;
  }

  /* One board per row: the ends are round only at its edges */
  li:nth-child(3n + 1) .shelf-board {
    border-radius: 3px 0 0 3px;
  }

  li:nth-child(3n) .shelf-board {
    border-radius: 0 3px 3px 0;
  }
</style>
