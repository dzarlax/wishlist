import { cleanup, fireEvent, render, waitFor } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import InviteFriendModal from '../src/lib/InviteFriendModal.svelte';
import { locale } from '../src/lib/stores/locale.js';

const link = 'https://wishlist.example/#/invite/token';
const respond = (data, status = 200) =>
  Promise.resolve({ ok: status < 400, status, json: async () => data });

describe('inviting a friend', () => {
  let invites;
  let requests;

  beforeEach(() => {
    locale.set('en');
    invites = [];
    requests = [];
    global.fetch = vi.fn((url, { method, body } = {}) => {
      if (method !== 'POST') return respond({ invites, max_active: 2 });
      requests.push([url, JSON.parse(body)]);
      if (url.endsWith('/revoke')) {
        const id = Number(url.split('/').at(-2));
        invites = invites.map((i) => (i.id === id ? { ...i, status: 'revoked' } : i));
        return respond(invites.find((i) => i.id === id));
      }
      const invite = {
        id: invites.length + 1,
        name_hint: JSON.parse(body).name_hint,
        status: 'active',
        expires_at: '2030-01-05T00:00:00.000Z',
        used_by_name: null,
      };
      invites = [invite, ...invites];
      return respond({ ...invite, invite_url: link }, 201);
    });
  });

  afterEach(() => {
    cleanup();
    delete navigator.share;
  });

  it('creates a link, shares it and revokes it', async () => {
    navigator.share = vi.fn(async () => {});
    const { findByLabelText, findByRole, findByText, queryByText } = render(InviteFriendModal);
    await fireEvent.input(await findByLabelText(/Friend's name/), { target: { value: ' Kim ' } });
    await fireEvent.click(await findByRole('button', { name: 'Create a link' }));
    expect((await findByLabelText(/The link is ready/)).value).toBe(link);
    expect(requests).toEqual([['/api/my/invites', { name_hint: 'Kim' }]]);

    await fireEvent.click(await findByRole('button', { name: 'Share' }));
    expect(navigator.share.mock.calls[0][0].url).toBe(link);

    await findByText('Kim');
    await fireEvent.click(await findByRole('button', { name: 'Revoke' }));
    await findByRole('button', { name: 'Create a link' });
    expect(requests.at(-1)[0]).toBe('/api/my/invites/1/revoke');
    await waitFor(() => expect(queryByText('Kim')).toBeNull());
  });

  it('keeps the new link when another invite is revoked', async () => {
    invites = [
      { id: 1, name_hint: 'Old', status: 'active', expires_at: '2030-01-05', used_by_name: null },
    ];
    const { findByLabelText, findByRole, findByText, queryByText } = render(InviteFriendModal);
    await findByText('Old');
    await fireEvent.click(await findByRole('button', { name: 'Create a link' }));
    await findByLabelText(/The link is ready/);
    const row = (await findByText('Old')).closest('li');
    await waitFor(() => expect(row.querySelector('button').disabled).toBe(false));
    await fireEvent.click(row.querySelector('button'));
    await waitFor(() => expect(queryByText('Old')).toBeNull());
    expect((await findByLabelText(/The link is ready/)).value).toBe(link);
  });

  it('offers no new link when the limit is reached', async () => {
    const active = {
      name_hint: null,
      status: 'active',
      expires_at: '2030-01-05',
      used_by_name: null,
    };
    invites = [
      { ...active, id: 1 },
      { ...active, id: 2 },
    ];
    const { findByText, queryByRole } = render(InviteFriendModal);
    await findByText(/2 of 2 are active/);
    expect(queryByRole('button', { name: 'Create a link' })).toBeNull();
  });
});
