<script>
  // Wrapping paper over the picture of a taken gift. The parent has to be `relative`.
  export let id = 0;
  export let wrapped = false;
</script>

<span class="wrap paper-{id % 4}" class:open={!wrapped} aria-hidden="true">
  <span class="sheet">
    <svg width="100%" height="100%">
      <defs>
        <pattern
          id="pattern-{id}"
          width="16"
          height="16"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          {#if id % 2}
            <rect width="6" height="16" fill="var(--print)" />
          {:else}
            <circle cx="8" cy="8" r="2" fill="var(--print)" />
          {/if}
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#pattern-{id})" />
    </svg>
  </span>
  <span class="ribbon across"></span>
  <span class="ribbon down"></span>
  <svg class="bow" viewBox="0 0 64 40" fill="var(--ribbon)">
    <path d="M29 20L15 40l10-3 6 3 3-18zM35 20l14 20-10-3-6 3-3-18z" fill="var(--shade)" />
    <path d="M32 19C22-3 0-3 0 9s20 18 32 10z" />
    <path d="M32 19C42-3 64-3 64 9s-20 18-32 10z" />
    <path
      d="M30 17C22 5 9 4 8 9s12 9 22 8zM34 17c8-12 21-13 22-8s-12 9-22 8z"
      fill="var(--shade)"
    />
    <rect x="26" y="12" width="12" height="13" rx="4" />
  </svg>
</span>

<style>
  .wrap {
    position: absolute;
    inset: 0;
    overflow: hidden;
    pointer-events: none;
  }

  .paper-0 {
    --paper: #cfe3d7;
    --print: #b3d2c0;
    --ribbon: #d9573f;
    --shade: #b23f2a;
  }

  .paper-1 {
    --paper: #f5e3b8;
    --print: #ecd498;
    --ribbon: #1f7a55;
    --shade: #145a3d;
  }

  .paper-2 {
    --paper: #f2d3c9;
    --print: #e6bbae;
    --ribbon: #1f7a55;
    --shade: #145a3d;
  }

  .paper-3 {
    --paper: #cfe0e8;
    --print: #b7d0dc;
    --ribbon: #d9573f;
    --shade: #b23f2a;
  }

  :global(.dark) .paper-0 {
    --paper: #24453a;
    --print: #2f5748;
  }

  :global(.dark) .paper-1 {
    --paper: #544623;
    --print: #66562d;
    --ribbon: #3c9a70;
    --shade: #26714f;
  }

  :global(.dark) .paper-2 {
    --paper: #5a352c;
    --print: #6d4338;
    --ribbon: #3c9a70;
    --shade: #26714f;
  }

  :global(.dark) .paper-3 {
    --paper: #2d4552;
    --print: #3a5665;
  }

  .sheet,
  .ribbon,
  .bow {
    position: absolute;
    transition: transform 0.35s cubic-bezier(0.32, 0.72, 0, 1);
  }

  .sheet {
    inset: 0;
    background: var(--paper);
    transform-origin: top;
  }

  .ribbon {
    background: var(--ribbon);
    transition-delay: 0.25s;
  }

  .across {
    inset: calc(50% - var(--ribbon-half, 7px)) 0;
    transform-origin: left;
  }

  .down {
    inset: 0 calc(50% - var(--ribbon-half, 7px));
    transform-origin: top;
  }

  .bow {
    top: 50%;
    left: 50%;
    width: var(--bow, 96px);
    translate: -50% -48%;
    transition: transform 0.35s cubic-bezier(0.3, 1.6, 0.5, 1) 0.5s;
  }

  .open .sheet,
  .open .down {
    transform: scaleY(0);
  }

  .open .across {
    transform: scaleX(0);
  }

  .open .bow {
    transform: scale(0);
  }

  .open .ribbon,
  .open .bow {
    transition-delay: 0s;
  }

  /* A row of the list on phones: the picture is 56px */
  @media (width < 40rem) {
    .wrap {
      --ribbon-half: 3px;
      --bow: 38px;
    }
  }
</style>
