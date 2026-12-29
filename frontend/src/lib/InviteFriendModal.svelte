<script>
  // Any member can invite friends. The server keeps only a hash of the link, so it is shown once.
  import { createEventDispatcher, onMount } from 'svelte';
  import { fade } from 'svelte/transition';
  import Icon from './components/Icon.svelte';
  import {
    danger,
    field,
    heading,
    hint,
    label,
    list,
    primary,
    row,
    secondary,
  } from './settings/styles.js';
  import { toasts } from './stores/toasts.js';
  import { createMyInvite, fetchMyInvites, revokeMyInvite } from './utils/api.js';
  import { copyText } from './utils/clipboard.js';
  import { t, formatDate } from './utils/i18n.js';
  import { dialogFocus, isBackdropActivation, sheet } from './utils/modal.js';

  const dispatch = createEventDispatcher();
  const canShare = typeof navigator.share === 'function';

  let invites = [];
  let maxActive = Infinity;
  let name = '';
  let link = '';
  let linkId = null;
  let busy = false;

  $: activeCount = invites.filter((invite) => invite.status === 'active').length;
  // Old expired and revoked invites tell nothing
  $: shown = invites.filter((invite) => ['active', 'used'].includes(invite.status));

  onMount(load);

  async function load() {
    try {
      const data = await fetchMyInvites();
      invites = data.invites;
      maxActive = data.max_active;
    } catch (error) {
      toasts.error(error.message);
    }
  }

  async function create() {
    if (busy) return;
    busy = true;
    try {
      const invite = await createMyInvite({ name_hint: name.trim() || null });
      link = invite.invite_url;
      linkId = invite.id;
      name = '';
    } catch (error) {
      toasts.error(error.message);
    }
    await load();
    busy = false;
  }

  async function revoke(id) {
    busy = true;
    try {
      await revokeMyInvite(id);
      // The link of another invite stays: it cannot be shown again
      if (id === linkId) link = '';
      toasts.success($t('admin.inviteRevoked'));
    } catch (error) {
      toasts.error(error.message);
    }
    await load();
    busy = false;
  }

  async function share() {
    try {
      await navigator.share({ text: $t('inviteFriend.shareText'), url: link });
    } catch (error) {
      if (error.name !== 'AbortError') await copy();
    }
  }

  async function copy() {
    try {
      await copyText(link);
      toasts.success($t('admin.linkCopied'));
    } catch {
      toasts.error($t('users.linkCopyFailed'));
    }
  }
</script>

<svelte:window on:keydown={(event) => event.key === 'Escape' && dispatch('close')} />

<div
  class="modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
  transition:fade={{ duration: 200 }}
  on:click={(event) => event.target === event.currentTarget && dispatch('close')}
  on:keydown={(event) => {
    if (!isBackdropActivation(event)) return;
    event.preventDefault();
    dispatch('close');
  }}
  role="button"
  tabindex="-1"
  aria-label={$t('actions.close')}
>
  <div
    class="max-h-[calc(100dvh-2rem)] w-full max-w-[var(--width-modal)] overflow-y-auto rounded-modal bg-ivory shadow-raised dark:bg-sheet-dark"
    transition:sheet
    {@attach dialogFocus}
    role="dialog"
    aria-modal="true"
    aria-labelledby="invite-friend-title"
    tabindex="-1"
  >
    <div class="flex items-start justify-between gap-3 px-5 pb-3 pt-4 sm:px-7 sm:pt-6">
      <h2
        id="invite-friend-title"
        class="pt-1.5 text-xl font-semibold text-graphite dark:text-dark-text sm:pt-0 sm:text-2xl"
      >
        {$t('inviteFriend.title')}
      </h2>
      <button
        type="button"
        on:click={() => dispatch('close')}
        class="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-black/[0.06] text-graphite dark:bg-white/[0.10] dark:text-dark-text sm:h-9 sm:w-9"
        aria-label={$t('actions.close')}><Icon name="close" size={18} /></button
      >
    </div>

    <div class="space-y-6 px-5 pb-6 sm:px-7 sm:pb-7">
      {#if link}
        <div class="space-y-3">
          <label for="friend-link" class="block leading-relaxed text-graphite dark:text-dark-text"
            >{$t('inviteFriend.ready')}</label
          >
          <input id="friend-link" readonly value={link} class={field} />
          <div class="flex flex-wrap gap-2">
            {#if canShare}
              <button type="button" on:click={share} class={primary}
                >{$t('inviteFriend.share')}</button
              >
            {/if}
            <button type="button" on:click={copy} class={canShare ? secondary : primary}
              >{$t('actions.copyLink')}</button
            >
          </div>
          {#if activeCount < maxActive}
            <button
              type="button"
              on:click={() => (link = '')}
              class="min-h-11 font-medium text-accent-600 dark:text-accent-300"
              >{$t('inviteFriend.another')}</button
            >
          {/if}
        </div>
      {:else if activeCount >= maxActive}
        <p class="leading-relaxed text-graphite dark:text-dark-text">
          {$t('inviteFriend.full', { count: maxActive })}
        </p>
      {:else}
        <form on:submit|preventDefault={create} class="space-y-5">
          <p class="leading-relaxed text-black/65 dark:text-white/65">{$t('inviteFriend.body')}</p>
          <div>
            <label for="friend-name" class={label}
              >{$t('inviteFriend.name')} {$t('modals.add.optional')}</label
            >
            <input
              id="friend-name"
              bind:value={name}
              maxlength="100"
              autocomplete="off"
              class={field}
            />
          </div>
          <button type="submit" disabled={busy} class="{primary} max-sm:w-full"
            >{$t('inviteFriend.create')}</button
          >
        </form>
      {/if}

      {#if shown.length > 0}
        <section aria-labelledby="my-invites">
          <h3 id="my-invites" class="mb-3 {heading}">{$t('inviteFriend.mine')}</h3>
          <ul class={list}>
            {#each shown as invite (invite.id)}
              <li class={row}>
                <span class="min-w-0 flex-1">
                  <span class="block break-words"
                    >{invite.used_by_name || invite.name_hint || $t('admin.invite')}</span
                  >
                  <span class="block {hint}"
                    >{$t(`admin.inviteStatus.${invite.status}`, {
                      date: $formatDate(invite.expires_at),
                    })}</span
                  >
                </span>
                {#if invite.status === 'active'}
                  <button
                    type="button"
                    disabled={busy}
                    on:click={() => revoke(invite.id)}
                    class="{danger} !px-3">{$t('admin.revoke')}</button
                  >
                {/if}
              </li>
            {/each}
          </ul>
        </section>
      {/if}
    </div>
  </div>
</div>
