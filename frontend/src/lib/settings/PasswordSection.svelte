<script>
  import { t } from '../utils/i18n.js';
  import { changePassword } from '../utils/api.js';
  import { toasts } from '../stores/toasts.js';
  import { field, label, primary } from './styles.js';

  let current = '';
  let next = '';
  let repeated = '';
  let saving = false;

  async function save() {
    if (next !== repeated) return toasts.error($t('settings.passwordMismatch'));
    if ([...next].length < 8 || new TextEncoder().encode(next).length > 72) {
      return toasts.error($t('passwordReset.passwordLength'));
    }
    saving = true;
    try {
      await changePassword(current, next);
      toasts.success($t('settings.passwordChanged'));
      current = next = repeated = '';
    } catch (error) {
      toasts.error(error.message);
    } finally {
      saving = false;
    }
  }
</script>

<form on:submit|preventDefault={save} class="space-y-5">
  <div>
    <label for="current-password" class={label}>{$t('settings.currentPassword')}</label>
    <input
      id="current-password"
      type="password"
      autocomplete="current-password"
      bind:value={current}
      class={field}
    />
  </div>
  <div>
    <label for="new-password" class={label}>{$t('settings.newPassword')}</label>
    <input
      id="new-password"
      type="password"
      autocomplete="new-password"
      bind:value={next}
      class={field}
    />
  </div>
  <div>
    <label for="confirm-password" class={label}>{$t('settings.confirmPassword')}</label>
    <input
      id="confirm-password"
      type="password"
      autocomplete="new-password"
      bind:value={repeated}
      class={field}
    />
  </div>
  <button type="submit" disabled={saving || !current || !next || !repeated} class={primary}>
    {$t('settings.changePassword')}
  </button>
</form>
