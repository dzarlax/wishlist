<script>
  import { t } from './utils/i18n.js';
  import Icon from './components/Icon.svelte';

  export let users = [];
  export let currentUserId;
  export let loading = false;

  $: me = users.find((user) => user.id === currentUserId);
  $: others = users
    .filter((user) => user.id !== currentUserId)
    .sort((a, b) => a.name.localeCompare(b.name));
  $: members = me ? [me, ...others] : others;
</script>

<section class="w-full max-w-2xl pb-10" aria-labelledby="members-title">
  <h2
    id="members-title"
    class="px-4 text-xl font-semibold text-graphite dark:text-dark-text sm:px-0"
  >
    {$t('users.title')}
  </h2>

  {#if loading}
    <p class="mt-3 px-4 text-sm text-black/60 dark:text-white/60 sm:px-0">{$t('app.loading')}</p>
  {:else}
    <ul class="mt-3 overflow-hidden rounded-xl bg-white dark:bg-sheet-dark">
      {#each members as user (user.id)}
        <li
          class="border-b border-black/[0.08] last:border-b-0 dark:border-white/[0.10]"
          style="margin-left: 4.5rem"
        >
          <a
            href={`#/${user.slug}`}
            class="flex min-h-16 items-center gap-4 py-2.5 pl-4 pr-4 text-graphite transition-colors hover:bg-black/[0.03] active:bg-black/[0.06] dark:text-dark-text dark:hover:bg-white/[0.04] dark:active:bg-white/[0.08]"
            style="margin-left: -4.5rem"
          >
            <span
              class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-black/[0.05] text-xl dark:bg-white/[0.10]"
              aria-hidden="true">{user.avatar_emoji || '🎁'}</span
            >
            <span class="min-w-0 flex-1">
              <span class="block break-words">{user.name}</span>
              {#if user.id === currentUserId}
                <span class="block text-sm text-black/60 dark:text-white/60"
                  >{$t('users.myWishlist')}</span
                >
              {/if}
            </span>
            <span class="text-black/30 dark:text-white/30"><Icon name="forward" size={18} /></span>
          </a>
        </li>
      {/each}
    </ul>
    {#if others.length === 0}
      <p class="mt-3 px-4 text-sm text-black/60 dark:text-white/60 sm:px-0">
        {$t('users.onlyYou')}
      </p>
    {/if}
  {/if}
</section>
