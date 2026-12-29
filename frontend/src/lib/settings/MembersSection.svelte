<script>
  import { createEventDispatcher } from 'svelte';
  import { t } from '../utils/i18n.js';
  import { updateAdminUserAccess } from '../utils/api.js';
  import { auth } from '../stores/auth.js';
  import { toasts } from '../stores/toasts.js';
  import Icon from '../components/Icon.svelte';
  import AdminUserCredentials from '../AdminUserCredentials.svelte';
  import { list, row, rowButton } from './styles.js';

  export let user;
  export let members = [];
  /** The open member; the dialog shows its title and the way back. */
  export let detail = null;

  const dispatch = createEventDispatcher();

  $: member = detail && members.find(({ id }) => id === detail.id);

  function replace(updated) {
    members = members.map((item) => (item.id === updated.id ? updated : item));
    if (user.id === updated.id) auth.refresh().catch(() => {});
  }

  async function updateAccess(field, value) {
    try {
      replace(await updateAdminUserAccess(member.id, { [field]: value }));
      toasts.success($t('admin.accessUpdated'));
    } catch (error) {
      toasts.error(error.message);
      dispatch('reload');
    }
  }
</script>

{#if member}
  {#key member}
    <div class="space-y-6">
      <p class="break-words text-black/60 dark:text-white/60">
        /{member.slug}{#if member.email}<br />{member.email}{/if}
      </p>
      <div class={list}>
        {#each [['can_use_ai', 'admin.aiAccess'], ['is_admin', 'admin.adminRights']] as [key, text] (key)}
          <label class="{row} cursor-pointer">
            <span class="flex-1">{$t(text)}</span>
            <input
              type="checkbox"
              checked={member[key]}
              on:change={(event) => updateAccess(key, event.currentTarget.checked)}
              class="h-5 w-5 accent-accent-600"
            />
          </label>
        {/each}
      </div>
      <AdminUserCredentials
        user={member}
        on:updated={(event) => {
          replace(event.detail);
          toasts.success($t('admin.emailUpdated'));
        }}
      />
    </div>
  {/key}
{:else}
  <ul class={list}>
    {#each members as item (item.id)}
      <li>
        <button
          type="button"
          on:click={() => (detail = { id: item.id, title: item.name })}
          class={rowButton}
        >
          <span class="text-xl" aria-hidden="true">{item.avatar_emoji || '🎁'}</span>
          <span class="min-w-0 flex-1 break-words">{item.name}</span>
          {#if item.is_admin}
            <span class="text-black/60 dark:text-white/60">{$t('admin.adminAccess')}</span>
          {/if}
          <span class="text-black/30 dark:text-white/30"><Icon name="forward" size={18} /></span>
        </button>
      </li>
    {/each}
  </ul>
{/if}
