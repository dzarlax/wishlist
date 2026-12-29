<script>
  import { t } from '../utils/i18n.js';
  import { updateProfile } from '../utils/api.js';
  import { auth } from '../stores/auth.js';
  import { toasts } from '../stores/toasts.js';
  import { aiLanguages } from './languages.js';
  import { hint, list, rowButton } from './styles.js';

  export let user;

  let saving = false;
  $: current = user.ai_language || '';

  async function choose(event, value) {
    saving = true;
    try {
      await updateProfile({ ai_language: value || null });
      await auth.refresh();
      toasts.success($t('settings.profileUpdated'));
    } catch (error) {
      toasts.error(error.message);
      const saved = event.target.form.elements['ai-language'];
      saved.value = current;
    } finally {
      saving = false;
    }
  }
</script>

<form class="space-y-3" on:submit|preventDefault>
  <fieldset class={list} disabled={saving}>
    <legend class="sr-only">{$t('settings.aiLanguage')}</legend>
    {#each [['', $t('settings.aiLanguageAuto')], ...Object.entries(aiLanguages)] as [value, name] (value)}
      <label class="{rowButton} cursor-pointer">
        <span class="flex-1" lang={value || undefined}>{name}</span>
        <input
          type="radio"
          name="ai-language"
          {value}
          checked={current === value}
          on:change={(event) => choose(event, value)}
          class="h-5 w-5 accent-accent-600"
        />
      </label>
    {/each}
  </fieldset>
  <p class={hint}>{$t('settings.aiLanguageHint')}</p>
</form>
