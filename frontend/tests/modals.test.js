import { beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render, waitFor } from '@testing-library/svelte';
import ViewGiftModal from '../src/lib/ViewGiftModal.svelte';
import AddGiftModal from '../src/lib/AddGiftModal.svelte';
import EditGiftModal from '../src/lib/EditGiftModal.svelte';
import LoginModal from '../src/lib/LoginModal.svelte';
import SecretCodeModal from '../src/lib/SecretCodeModal.svelte';
import SettingsModal from '../src/lib/SettingsModal.svelte';
import { auth } from '../src/lib/stores/auth.js';
import { locale } from '../src/lib/stores/locale.js';

const category = { code: 'home', emoji: '🏠', name: 'Home', name_ru: 'Дом', sort_order: 1 };
let requests;
let respond;

beforeEach(() => {
  localStorage.clear();
  locale.set('en');
  requests = [];
  respond = () => null;
  global.fetch = vi.fn(async (url, options = {}) => {
    const path = String(url);
    const body = options.body && JSON.parse(options.body);
    requests.push({ method: options.method || 'GET', path, body });
    const custom = await respond(path, body);
    const [status, data] = custom || [200, path.includes('categories') ? [category] : []];
    return { ok: status < 400, status, json: async () => data };
  });
});

const sent = (method) => requests.filter((request) => request.method === method);
const user = (is_admin) => ({ id: 1, slug: 'a', name: 'A', email: 'a@example.test', is_admin });

it('submits the login once when Enter is pressed in the password field', async () => {
  let finish;
  respond = () => new Promise((resolve) => (finish = resolve));
  const { container } = render(LoginModal, { props: { userSlug: 'a' } });
  const password = container.querySelector('#auth-password');
  await fireEvent.input(password, { target: { value: 'secret' } });
  await fireEvent.keyDown(password, { key: 'Enter' });
  await fireEvent.keyDown(password, { key: 'Enter' }); // still waiting for the server
  finish([200, { token: 't', user: user(false) }]);
  await waitFor(() => expect(auth.getToken()).toBe('t'));
  expect(sent('POST')).toHaveLength(1);
});

it('submits the secret code once, and not from the Cancel button', async () => {
  const onSubmit = vi.fn();
  const { container, getByRole } = render(SecretCodeModal, { events: { submit: onSubmit } });
  const input = container.querySelector('input');
  await fireEvent.input(input, { target: { value: 'code' } });
  await fireEvent.keyDown(getByRole('button', { name: 'Cancel' }), { key: 'Enter' });
  expect(onSubmit).not.toHaveBeenCalled();
  await fireEvent.keyDown(input, { key: 'Enter' });
  expect(onSubmit).toHaveBeenCalledTimes(1);
});

it('keeps the form open when Enter is pressed on a button inside it', async () => {
  const onClose = vi.fn();
  const { container } = render(AddGiftModal, {
    props: { userSlug: 'a' },
    events: { close: onClose },
  });
  const submit = [...container.querySelectorAll('[role=dialog] button')].at(-1);
  await fireEvent.keyDown(submit, { key: 'Enter' });
  expect(onClose).not.toHaveBeenCalled();
  await fireEvent.keyDown(container.querySelector('.modal-backdrop'), { key: 'Enter' });
  expect(onClose).toHaveBeenCalledTimes(1);
});

it('closes a dialog by a long swipe down on phones only', async () => {
  const onClose = vi.fn();
  const gift = { id: 1, name: 'Lamp', status: 'available' };
  const { getByRole } = render(ViewGiftModal, { props: { gift }, events: { close: onClose } });
  const dialog = getByRole('dialog');
  const swipe = async (distance) => {
    await fireEvent.touchStart(dialog, { touches: [{ clientY: 100 }] });
    await fireEvent.touchMove(dialog, { touches: [{ clientY: 100 + distance }] });
    await fireEvent.touchEnd(dialog, { touches: [] });
  };
  await swipe(200);
  expect(onClose).not.toHaveBeenCalled();
  const { matchMedia } = window;
  window.matchMedia = () => ({ matches: true });
  await swipe(50);
  expect(onClose).not.toHaveBeenCalled();
  await swipe(200);
  expect(onClose).toHaveBeenCalledTimes(1);
  window.matchMedia = matchMedia;
});

it('offers gift management in the gift dialog to the owner only', () => {
  const gift = { id: 1, name: 'Lamp', status: 'available' };
  const guest = render(ViewGiftModal, { props: { gift } });
  expect(guest.queryByText('Edit')).toBeNull();
  expect(guest.queryByText('Delete')).toBeNull();
  guest.unmount();
  const owner = render(ViewGiftModal, { props: { gift, isOwner: true } });
  expect(owner.getByText('Edit')).toBeTruthy();
  expect(owner.getByText('Delete')).toBeTruthy();
});

it('moves focus into a dialog, keeps Tab inside and gives focus back', async () => {
  const opener = document.body.appendChild(document.createElement('button'));
  opener.focus();
  const { container, unmount } = render(AddGiftModal, { props: { userSlug: 'a' } });
  const dialog = container.querySelector('[role=dialog]');
  expect(dialog.contains(document.activeElement)).toBe(true);
  const buttons = [...dialog.querySelectorAll('button')];
  buttons.at(-1).focus();
  await fireEvent.keyDown(buttons.at(-1), { key: 'Tab' });
  expect(document.activeElement).toBe(buttons[0]);
  await fireEvent.keyDown(buttons[0], { key: 'Tab', shiftKey: true });
  expect(document.activeElement).toBe(buttons.at(-1));
  unmount();
  expect(document.activeElement).toBe(opener);
  opener.remove();
});

it('Escape leaves category editing first and closes settings second', async () => {
  auth.setSession('t', user(true));
  const onClose = vi.fn();
  const { container, findByText } = render(SettingsModal, { events: { close: onClose } });
  await fireEvent.click(await findByText('Categories'));
  await fireEvent.click(await findByText('Home'));
  const input = container.querySelector('[role=dialog] input');
  await fireEvent.keyDown(input, { key: 'Escape' });
  expect(onClose).not.toHaveBeenCalled();
  await fireEvent.keyDown(window, { key: 'Escape' });
  expect(onClose).toHaveBeenCalledTimes(1);
});

it('offers shared categories and priorities to admins only', async () => {
  auth.setSession('t', user(false));
  const { container } = render(SettingsModal);
  await waitFor(() => expect(container.textContent).toContain('Name and emoji'));
  expect(container.textContent).not.toContain('Categories');
  expect(container.textContent).not.toContain('Priorities');
});

it('saves the AI language without touching the interface language', async () => {
  let saved = null;
  const me = () => ({ ...user(false), can_use_ai: true, ai_language: saved });
  auth.setSession('t', me());
  respond = (path, body) => {
    if (path.includes('/auth/profile')) saved = body.ai_language;
    return path.includes('/auth/') ? [200, me()] : null;
  };
  const { container, findByText } = render(SettingsModal);
  await fireEvent.click(await findByText('AI autofill language'));
  const chosen = () => container.querySelector('input[name=ai-language]:checked');
  expect(chosen().value).toBe('');
  await fireEvent.click(container.querySelector('input[value=sr]'));
  await waitFor(() => expect(container.querySelector('fieldset').disabled).toBe(false));
  expect(sent('PUT')[0].body).toEqual({ ai_language: 'sr' });
  expect(chosen().value).toBe('sr');
  expect(localStorage.getItem('locale')).toBe('en');
});

it('changes the name and emoji in the profile', async () => {
  let me = user(false);
  auth.setSession('t', me);
  respond = (path, body) => {
    if (path.includes('/auth/profile')) me = { ...me, ...body };
    return path.includes('/auth/') ? [200, me] : null;
  };
  const onUpdated = vi.fn();
  const { container, getByLabelText, getByText } = render(SettingsModal, {
    events: { updated: onUpdated },
  });
  await fireEvent.click(getByText('Name and emoji', { selector: 'nav span' }));
  await fireEvent.input(container.querySelector('#profile-name'), { target: { value: ' B ' } });
  await fireEvent.click(getByLabelText('Choose 🐱'));
  await fireEvent.click(getByText('Save'));
  await waitFor(() => expect(onUpdated).toHaveBeenCalled());
  expect(sent('PUT')[0].body).toEqual({ name: 'B', avatar_emoji: '🐱' });
});

it('deletes a category only after a confirmation', async () => {
  auth.setSession('t', user(true));
  const { findByText, getByText } = render(SettingsModal);
  await fireEvent.click(await findByText('Categories'));
  await fireEvent.click(await findByText('Home'));
  await fireEvent.click(getByText('Delete'));
  expect(sent('DELETE')).toHaveLength(0);
  await fireEvent.click(getByText('Cancel'));
  await fireEvent.click(getByText('Delete'));
  await fireEvent.click(getByText('Delete'));
  await waitFor(() => expect(sent('DELETE')[0]?.path).toBe('/api/categories/home'));
});

it('moves a category even when the neighbours have the same number', async () => {
  auth.setSession('t', user(true));
  const items = ['a', 'b', 'c'].map((code) => ({ code, name: code, name_ru: code, sort_order: 0 }));
  respond = (path) => (path.includes('/api/categories?') ? [200, items] : null);
  const { findByText, findByLabelText } = render(SettingsModal);
  await fireEvent.click(await findByText('Categories'));
  await fireEvent.click(await findByLabelText('Move up: c'));
  await waitFor(() => expect(sent('PUT')).toHaveLength(3));
  expect(sent('PUT').map(({ path, body }) => [path.at(-1), body.sort_order])).toEqual([
    ['a', 1],
    ['c', 2],
    ['b', 3],
  ]);
});

it('switches to the new token after a password change', async () => {
  auth.setSession('old', user(false));
  respond = (path) => (path.includes('change-password') ? [200, { token: 'new' }] : null);
  const { changePassword } = await import('../src/lib/utils/api.js');
  await changePassword('old-password', 'new-password');
  expect(auth.getToken()).toBe('new');
  expect(localStorage.getItem('auth_token')).toBe('new');
});

async function saveEdit(gift, change = async () => {}) {
  const { container, getByRole } = render(EditGiftModal, {
    props: { userSlug: 'a', gift: { id: 5, name: 'Lamp', category_code: 'home', ...gift } },
  });
  await waitFor(() => expect(container.querySelector('input').value).toBe('Lamp'));
  await change(container);
  await fireEvent.click(getByRole('button', { name: /save/i }));
  await waitFor(() => expect(sent('PUT')).toHaveLength(1));
  return sent('PUT')[0].body;
}

it('editing keeps a text-only price', async () => {
  const body = await saveEdit({ price: '5000 ₽ + доставка', price_amount: null });
  expect('price' in body).toBe(false);
  expect('price_amount' in body).toBe(false);
  expect(body.link).toBeNull();
});

it('editing can clear a numeric price', async () => {
  const body = await saveEdit({ price: '20 €', price_amount: 20 }, (container) =>
    fireEvent.input(container.querySelector('input[type=number]'), { target: { value: '' } })
  );
  expect(body.price_amount).toBeNull();
  expect(body.price).toBeNull();
});

it('localizes server errors by code', async () => {
  respond = () => [429, { error: 'Too many attempts.', code: 'RATE_LIMITED' }];
  const { reserveUserGift } = await import('../src/lib/utils/api.js');
  locale.set('sr');
  await expect(reserveUserGift('a', 1, {})).rejects.toThrow('Previše pokušaja');
  locale.set('ru');
  await expect(reserveUserGift('a', 1, {})).rejects.toThrow('Слишком много попыток');
});
