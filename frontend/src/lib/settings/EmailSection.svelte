<script>
  import { t } from '../utils/i18n.js';
  import { updateProfile } from '../utils/api.js';
  import { auth } from '../stores/auth.js';
  import { toasts } from '../stores/toasts.js';
  import { field, label, primary } from './styles.js';

  export let user;

  let email = user.email || '';
  let saving = false;

  async function save() {
    saving = true;
    try {
      await updateProfile({ email: email.trim() || null });
      await auth.refresh();
      toasts.success($t('settings.profileUpdated'));
    } catch (error) {
      toasts.error(error.message);
    } finally {
      saving = false;
    }
  }
</script>

<form on:submit|preventDefault={save} class="space-y-5">
  <div>
    <label for="profile-email" class={label}>{$t('settings.email')}</label>
    <input
      type="email"
      id="profile-email"
      bind:value={email}
      autocomplete="email"
      placeholder="user@example.com"
      class={field}
    />
  </div>
  <button type="submit" disabled={saving} class={primary}>{$t('actions.save')}</button>
</form>
