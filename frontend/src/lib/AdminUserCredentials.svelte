<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  import { createPasswordResetLink, updateAdminUserEmail } from './utils/api.js';
  import { toasts } from './stores/toasts.js';
  import { t } from './utils/i18n.js';
  import { field, label, primary, secondary } from './settings/styles.js';

  export let user: { id: number; slug: string; email?: string | null };

  const dispatch = createEventDispatcher<{ updated: { id: number; email: string } }>();
  let action: 'email' | 'reset' | null = null;
  let email = '';
  let busy = false;
  let errorKey = '';
  let link = '';
  let linkInput: HTMLInputElement;

  function open(next: typeof action) {
    action = next;
    email = user.email || '';
    errorKey = '';
    link = '';
  }

  async function submit() {
    if (!action || busy || link) return;
    busy = true;
    errorKey = '';
    try {
      if (action === 'email') {
        const updated = await updateAdminUserEmail(user.id, email);
        open(null);
        dispatch('updated', updated);
      } else {
        const result = await createPasswordResetLink(user.id);
        link = result.reset_url;
      }
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code === 'EMAIL_IN_USE') errorKey = 'admin.emailInUse';
      else if (code === 'INVALID_EMAIL') errorKey = 'admin.invalidEmail';
      else errorKey = 'app.error';
    } finally {
      busy = false;
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link);
      toasts.success($t('admin.linkCopied'));
    } catch {
      linkInput?.focus();
      linkInput?.select();
    }
  }
</script>

<div class="flex w-full flex-wrap gap-2">
  <button
    type="button"
    class={secondary}
    disabled={busy}
    aria-expanded={action === 'email'}
    on:click={() => open('email')}
  >
    {$t('admin.editEmail')}
  </button>
  <button
    type="button"
    class={secondary}
    disabled={busy}
    aria-expanded={action === 'reset'}
    on:click={() => open('reset')}
  >
    {$t('admin.createResetLink')}
  </button>
</div>

{#if action}
  <form
    class="mt-6 w-full space-y-3 text-graphite dark:text-dark-text"
    on:submit|preventDefault={submit}
  >
    {#if action === 'email'}
      <label for={`admin-email-${user.id}`} class={label}>{$t('settings.email')}</label>
      <input
        id={`admin-email-${user.id}`}
        type="email"
        required
        bind:value={email}
        disabled={busy}
        class={field}
      />
    {:else if link}
      <p role="status">{$t('admin.resetLinkReady')}</p>
      <label for={`admin-reset-link-${user.id}`} class={label}>{$t('admin.resetLink')}</label>
      <input
        id={`admin-reset-link-${user.id}`}
        type="text"
        readonly
        value={link}
        autocomplete="off"
        spellcheck="false"
        bind:this={linkInput}
        class={field}
      />
    {:else}
      <p>{$t('admin.resetLinkConfirmation', { slug: user.slug })}</p>
    {/if}
    {#if errorKey}
      <p role="alert" class="text-red-700 dark:text-red-300">{$t(errorKey)}</p>
    {/if}
    <div class="flex flex-wrap items-center gap-2">
      {#if link}
        <button type="button" class={primary} on:click={copyLink}>
          {$t('admin.copyLink')}
        </button>
      {:else}
        <button type="submit" disabled={busy} class={primary}>
          {busy
            ? $t('app.loading')
            : action === 'email'
              ? $t('admin.saveEmail')
              : $t('admin.createResetLink')}
        </button>
      {/if}
      <button type="button" class={secondary} disabled={busy} on:click={() => open(null)}>
        {$t('admin.closeCredentialForm')}
      </button>
    </div>
  </form>
{/if}
