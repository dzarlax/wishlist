<script>
  import { createEventDispatcher } from 'svelte';
  import { t } from '../utils/i18n.js';
  import { updateProfile } from '../utils/api.js';
  import { auth } from '../stores/auth.js';
  import { toasts } from '../stores/toasts.js';
  import { field, label, primary } from './styles.js';

  export let user;

  const dispatch = createEventDispatcher();
  const suggestions = ['🎁', '🌸', '🎮', '💅', '🐱', '🐶', '🦊', '🚀', '⚽', '🎸', '📚', '🍀'];

  let name = user.name;
  let emoji = user.avatar_emoji || '🎁';
  let saving = false;

  async function save() {
    saving = true;
    try {
      await updateProfile({ name: name.trim(), avatar_emoji: emoji.trim() });
      await auth.refresh();
      toasts.success($t('settings.profileUpdated'));
      dispatch('updated');
    } catch (error) {
      toasts.error(error.message);
    } finally {
      saving = false;
    }
  }
</script>

<form on:submit|preventDefault={save} class="space-y-5">
  <div>
    <label for="profile-name" class={label}>{$t('settings.name')}</label>
    <input id="profile-name" bind:value={name} required maxlength="100" class={field} />
  </div>
  <div>
    <label for="profile-emoji" class={label}>{$t('settings.emoji')}</label>
    <input
      id="profile-emoji"
      bind:value={emoji}
      required
      maxlength="20"
      class="{field} max-w-24 text-center text-2xl"
    />
    <div class="mt-3 flex flex-wrap gap-1">
      {#each suggestions as suggestion (suggestion)}
        <button
          type="button"
          on:click={() => (emoji = suggestion)}
          aria-pressed={emoji === suggestion}
          aria-label={$t('settings.chooseEmoji', { emoji: suggestion })}
          class="flex h-11 w-11 items-center justify-center rounded-full text-2xl transition-colors {emoji ===
          suggestion
            ? 'bg-black/[0.10] dark:bg-white/[0.18]'
            : 'hover:bg-black/[0.05] dark:hover:bg-white/[0.08]'}">{suggestion}</button
        >
      {/each}
    </div>
  </div>
  <button type="submit" disabled={saving || !name.trim() || !emoji.trim()} class={primary}>
    {$t('actions.save')}
  </button>
</form>
