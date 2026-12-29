<script>
  import { createEventDispatcher } from 'svelte';
  import { t, formatDate } from '../utils/i18n.js';
  import { createAdminInvite, revokeAdminInvite } from '../utils/api.js';
  import { copyText } from '../utils/clipboard.js';
  import { toasts } from '../stores/toasts.js';
  import { danger, field, heading, hint, label, list, primary, row } from './styles.js';

  export let invites = [];

  const dispatch = createEventDispatcher();

  let name = '';
  let email = '';
  let canUseAi = false;
  let link = '';
  let saving = false;

  async function create() {
    saving = true;
    try {
      const invite = await createAdminInvite({
        email: email.trim() || null,
        name_hint: name.trim() || null,
        can_use_ai: canUseAi,
      });
      link = invite.invite_url;
      name = email = '';
      canUseAi = false;
      toasts.success($t('admin.inviteCreated'));
      dispatch('reload');
    } catch (error) {
      toasts.error(error.message);
    } finally {
      saving = false;
    }
  }

  async function revoke(id) {
    try {
      await revokeAdminInvite(id);
      toasts.success($t('admin.inviteRevoked'));
    } catch (error) {
      toasts.error(error.message);
    }
    dispatch('reload');
  }

  async function copyLink() {
    try {
      await copyText(link);
      toasts.success($t('admin.linkCopied'));
    } catch {
      toasts.error($t('users.linkCopyFailed'));
    }
  }
</script>

<div class="space-y-8">
  {#if link}
    <div class="space-y-3">
      <label for="invite-link" class={label}>{$t('admin.inviteLink')}</label>
      <input id="invite-link" readonly value={link} class={field} />
      <button type="button" on:click={copyLink} class={primary}>{$t('actions.copyLink')}</button>
    </div>
  {/if}

  <form on:submit|preventDefault={create} class="space-y-5">
    <div>
      <label for="invite-name" class={label}
        >{$t('admin.nameHint')} {$t('modals.add.optional')}</label
      >
      <input id="invite-name" bind:value={name} maxlength="100" class={field} />
    </div>
    <div>
      <label for="invite-email" class={label}
        >{$t('settings.email')} {$t('modals.add.optional')}</label
      >
      <input id="invite-email" type="email" bind:value={email} class={field} />
    </div>
    <label class="flex min-h-11 cursor-pointer items-center gap-3">
      <input type="checkbox" bind:checked={canUseAi} class="h-5 w-5 accent-accent-600" />
      <span class="text-graphite dark:text-dark-text">{$t('admin.aiAccess')}</span>
    </label>
    <button type="submit" disabled={saving} class={primary}>{$t('admin.createInvite')}</button>
  </form>

  {#if invites.length > 0}
    <section aria-labelledby="invites-sent">
      <h3 id="invites-sent" class="mb-3 {heading}">{$t('admin.sentInvites')}</h3>
      <ul class={list}>
        {#each invites as invite (invite.id)}
          <li class={row}>
            <span class="min-w-0 flex-1">
              <span class="block break-words"
                >{invite.name_hint || invite.email || $t('admin.invite')}</span
              >
              <span class="block {hint}">
                {$t(`admin.inviteStatus.${invite.status}`, {
                  date: $formatDate(invite.expires_at),
                })}{invite.used_by_name ? `: ${invite.used_by_name}` : ''}
              </span>
              <span class="block {hint}">
                {$t('admin.invitedBy', { name: invite.created_by_name })}
              </span>
            </span>
            {#if invite.status === 'active'}
              <button type="button" on:click={() => revoke(invite.id)} class="{danger} !px-3">
                {$t('admin.revoke')}
              </button>
            {/if}
          </li>
        {/each}
      </ul>
    </section>
  {/if}
</div>
