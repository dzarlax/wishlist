import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { fireEvent, render, waitFor } from '@testing-library/svelte';
import App from '../src/App.svelte';
import { auth } from '../src/lib/stores/auth.js';
import { locale } from '../src/lib/stores/locale.js';

const users = [
  { id: 1, slug: 'alexey', name: 'Alexey', avatar_emoji: '🎁', is_admin: true, can_use_ai: true },
];

const categories = [{ code: 'electronics', emoji: '🔧', name: 'Electronics', sort_order: 1 }];

const priorities = [{ code: 'medium', emoji: '⭐', name: 'Would be nice', sort_order: 2 }];

function jsonResponse(data, ok = true, status = 200) {
  return {
    ok,
    status,
    json: async () => data,
  };
}

function mockApi({ gifts = [], invite = null, loginUser = users[0], userList = users } = {}) {
  global.fetch = vi.fn(async (url, options) => {
    const path = String(url);
    if (path === '/api/auth/config') return jsonResponse({ sso: false });
    if (path === '/api/auth/login')
      return jsonResponse({
        token: 'test-token',
        user: loginUser,
      });
    if (path === '/api/users') {
      const loggedIn = options?.headers?.Authorization;
      return loggedIn ? jsonResponse(userList) : jsonResponse({ error: 'Denied' }, false, 401);
    }
    if (path === '/api/users/alexey') return jsonResponse(users[0]);
    if (path === '/api/users/alexey/gifts') return jsonResponse(gifts);
    if (path.startsWith('/api/categories')) return jsonResponse(categories);
    if (path.startsWith('/api/priorities')) return jsonResponse(priorities);
    if (path === '/api/invites/test-token')
      return jsonResponse(
        invite || {
          email: null,
          name_hint: 'Invited User',
          can_use_ai: false,
          expires_at: new Date().toISOString(),
        }
      );
    return jsonResponse({ error: 'Not found' }, false, 404);
  });
}

describe('App', () => {
  beforeEach(() => {
    localStorage.clear();
    window.location.hash = '';
    mockApi();
  });

  it('renders the header', () => {
    const { container } = render(App);
    expect(container.querySelector('h1')?.textContent).toContain('Wishlist');
  });

  it('renders the private-link homepage without the wishlist directory', async () => {
    const { container } = render(App);

    await waitFor(() => {
      expect(container.textContent).toContain('Gifts they will be happy to get');
      expect(container.textContent).toContain('Tap a gift to reserve it');
      expect(container.textContent).toContain('How it works');
      expect(container.textContent).not.toContain('Whose wishlist?');
      expect(container.textContent).not.toContain('/alexey');
    });
  });

  it('shows links to all wishlists on the homepage after login, own one first', async () => {
    const members = [
      { id: 3, slug: 'user-b', name: 'User B', avatar_emoji: '💅' },
      { id: 2, slug: 'user-a', name: 'User A', avatar_emoji: '🌸' },
      users[0],
    ];
    mockApi({ userList: members });
    const guest = render(App);
    await waitFor(() => expect(guest.container.textContent).toContain('Wishlist'));
    expect(guest.container.querySelector('a[href="#/user-b"]')).toBeNull();
    guest.unmount();

    auth.setSession('test-token', users[0]);
    const fetchApi = global.fetch;
    global.fetch = vi.fn((url, options) =>
      String(url) === '/api/auth/me' ? jsonResponse(users[0]) : fetchApi(url, options)
    );
    const { container } = render(App);
    await waitFor(() =>
      expect(container.querySelectorAll('section a[href^="#/"]')).toHaveLength(3)
    );
    expect(
      [...container.querySelectorAll('section a[href^="#/"]')].map((link) =>
        link.getAttribute('href')
      )
    ).toEqual(['#/alexey', '#/user-a', '#/user-b']);
    auth.logout();
  });

  it('opens a wishlist by link for a guest without asking for the list of members', async () => {
    window.location.hash = '#/alexey';
    mockApi({ gifts: [{ id: 1, name: 'Lamp', status: 'available', created_at: '2026-01-01' }] });
    const { findByText } = render(App);
    await findByText('Lamp');
    expect(global.fetch.mock.calls.map(([url]) => String(url))).not.toContain('/api/users');
  });

  it('shows gift pictures and the number of available gifts of other members', async () => {
    auth.setSession('test-token', users[0]);
    const picture = 'https://images.example/lamp.jpg';
    mockApi({
      userList: [
        users[0],
        {
          id: 2,
          slug: 'user-b',
          name: 'User B',
          available_count: 4,
          preview_images: [picture],
        },
      ],
    });
    const fetchApi = global.fetch;
    global.fetch = vi.fn((url, options) =>
      String(url) === '/api/auth/me' ? jsonResponse(users[0]) : fetchApi(url, options)
    );
    const { container, findByText } = render(App);
    await findByText('Available gifts: 4');
    const image = container.querySelector(`a[href="#/user-b"] img[src="${picture}"]`);
    await fireEvent.error(image);
    expect(container.querySelector('a[href="#/user-b"] img')).toBeNull();
    auth.logout();
  });

  describe('gifts reserved by a member', () => {
    const owner = { id: 2, slug: 'user-b', name: 'User B', avatar_emoji: '🎮' };
    const calls = [];
    let gift;

    beforeEach(() => {
      gift = { id: 7, name: 'Lamp', status: 'available', created_at: '2026-01-01' };
      calls.length = 0;
      auth.setSession('test-token', users[0]);
      const fetchApi = global.fetch;
      global.fetch = vi.fn(async (url, options = {}) => {
        const path = String(url);
        if (path === '/api/auth/me') return jsonResponse(users[0]);
        if (path === '/api/users') return jsonResponse([users[0], owner]);
        if (path === '/api/users/user-b') return jsonResponse(owner);
        if (path === '/api/users/user-b/gifts') return jsonResponse([gift]);
        if (path === '/api/my/reservations')
          return jsonResponse(gift.reserved_by_me ? [{ ...gift, owner }] : []);
        const action = path.match(/^\/api\/users\/user-b\/gifts\/7\/(\w+)$/)?.[1];
        if (action) {
          calls.push([action, JSON.parse(options.body)]);
          const status = { reserve: 'reserved', purchased: 'purchased', unreserve: 'available' };
          gift = {
            ...gift,
            status: status[action] || gift.status,
            reserved_by_me: action !== 'unreserve',
          };
          return jsonResponse(gift);
        }
        return fetchApi(url, options);
      });
    });

    afterEach(() => auth.logout());

    it('reserves without a secret code and lists the gift on the giving page', async () => {
      window.location.hash = '#/user-b';
      const { findByRole, findByText, container } = render(App);
      await fireEvent.click(await findByRole('button', { name: 'Reserve' }));
      await findByText('You reserved it');
      expect(calls).toEqual([['reserve', {}]]);

      window.location.hash = '#/my/giving';
      await findByText('For User B');
      expect(container.querySelector('h1').textContent).toContain("I'm giving");
      await findByText('To buy');
      await fireEvent.click(await findByRole('button', { name: 'Mark as purchased' }));
      await findByText('Bought, not given yet');

      await fireEvent.click(await findByRole('button', { name: /Lamp/ }));
      await fireEvent.click(await findByRole('button', { name: 'Cancel reservation' }));
      await findByText('You have not reserved anything yet');
      expect(calls.at(-1)).toEqual(['unreserve', {}]);
    });

    it('tells the giver that the owner deleted the gift', async () => {
      gift = { ...gift, status: 'purchased', reserved_by_me: true, deleted: true };
      const fetchApi = global.fetch;
      global.fetch = vi.fn(async (url, options = {}) => {
        if (String(url) !== '/api/my/reservations/7') return fetchApi(url, options);
        calls.push([options.method]);
        gift = { ...gift, reserved_by_me: false };
        return jsonResponse(null, true, 204);
      });
      const { findByRole, findByText, queryByText } = render(App);
      await findByText('Deleted by the owner: 1');
      window.location.hash = '#/my/giving';
      await fireEvent.click(await findByRole('button', { name: /Lamp/ }));
      expect(queryByText('Cancel reservation')).toBeNull();
      const buttons = await findByRole('dialog');
      await fireEvent.click(
        [...buttons.querySelectorAll('button')].find((b) =>
          b.textContent.includes('Remove from the list')
        )
      );
      await findByText('You have not reserved anything yet');
      expect(calls).toEqual([['DELETE']]);
    });

    it('links a reservation made with a code to the account', async () => {
      gift.status = 'reserved';
      window.location.hash = '#/user-b';
      const { findByRole, findByText, container } = render(App);
      await fireEvent.click(await findByRole('button', { name: 'This is my reservation' }));
      await findByText("Add to I'm giving");
      await fireEvent.input(container.querySelector('[role="dialog"] input'), {
        target: { value: 'code' },
      });
      await fireEvent.click(await findByRole('button', { name: 'Confirm' }));
      await findByText('You reserved it');
      expect(calls).toEqual([['claim', { secret_code: 'code' }]]);
    });
  });

  it("shows the app's copy of a gift picture and falls back to the shop's address", async () => {
    window.location.hash = '#/alexey';
    const gift = { status: 'available', created_at: '2026-01-01' };
    mockApi({
      gifts: [
        {
          ...gift,
          id: 1,
          name: 'Lamp',
          image_url: 'https://shop.example/lamp.jpg',
          image_copy_url: '/api/images/abc',
        },
        { ...gift, id: 2, name: 'Desk', image_url: 'https://shop.example/desk.jpg' },
      ],
    });
    const { container, findByText } = render(App);
    await findByText('Lamp');
    const sources = [...container.querySelectorAll('article img')].map((i) =>
      i.getAttribute('src')
    );
    expect(sources.sort()).toEqual(['/api/images/abc', 'https://shop.example/desk.jpg']);
  });

  describe('for members', () => {
    const wishlist = '/api/users/alexey/gifts';
    const member = { id: 2, slug: 'user-b', name: 'User B', avatar_emoji: '🌸' };
    let requests;

    function mockMember({ gifts = [], userList = [users[0], member] } = {}) {
      requests = [];
      auth.setSession('test-token', member);
      mockApi({ gifts, userList });
      const fetchApi = global.fetch;
      global.fetch = vi.fn((url, options) => {
        const path = String(url);
        if (options?.method && options.method !== 'GET') {
          requests.push([options.method, path, options.body && JSON.parse(options.body)]);
          return jsonResponse(gifts[0] || {});
        }
        if (path === '/api/auth/me') return jsonResponse(member);
        if (path === '/api/my/reservations' || path === '/api/my/holidays') return jsonResponse([]);
        return fetchApi(url, options);
      });
    }

    afterEach(() => auth.logout());

    const lamp = {
      id: 1,
      name: 'Lamp',
      status: 'reserved',
      created_at: '2026-01-01',
      price_amount: 90,
      price_currency: 'EUR',
    };

    it('lists the holidays of others and offers to add an own one', async () => {
      const today = new Date();
      const holiday = { id: 5, title: null, month: today.getMonth() + 1, day: today.getDate() };
      mockMember({ userList: [{ ...users[0], holidays: [holiday] }, member] });
      const { findByText, container } = render(App);
      await findByText('Upcoming holidays');
      expect(container.textContent).toContain('today');
      expect(container.textContent).toContain('No gift chosen');
      await fireEvent.click(await findByText('Add your birthday'));
      await fireEvent.click(await findByText('Add date'));
      expect(requests).toEqual([['POST', '/api/my/holidays', { title: null, month: 1, day: 1 }]]);
    });

    it('joins a gift that another member has opened', async () => {
      window.location.hash = '#/alexey';
      mockMember({ gifts: [{ ...lamp, joint: { open: true, joined: false, count: 2 } }] });
      const { findByLabelText, findByRole } = render(App);
      await fireEvent.click(await findByLabelText(/Lamp/));
      const dialog = await findByRole('dialog');
      expect(dialog.textContent).toContain('People: 2');
      expect(dialog.textContent).toContain('€30 each with you');
      expect(dialog.textContent).not.toContain('Add to');
      const join = [...dialog.querySelectorAll('button')].find((b) =>
        b.textContent.includes('Chip in')
      );
      await fireEvent.click(join);
      expect(requests).toEqual([['POST', `${wishlist}/1/join`, {}]]);
    });

    it('shows the participants, and only the organizer can stop inviting', async () => {
      window.location.hash = '#/alexey';
      const participants = [
        { name: 'User B', organizer: true, me: true },
        { name: 'User C', organizer: false, me: false },
      ];
      mockMember({
        gifts: [
          {
            ...lamp,
            reserved_by_me: true,
            joint: { open: true, joined: true, count: 2, participants },
          },
        ],
      });
      const { findByLabelText, findByRole, findByText } = render(App);
      await fireEvent.click(await findByLabelText(/Lamp/));
      const dialog = await findByRole('dialog');
      expect(dialog.textContent).toContain('User B (you)');
      expect(dialog.textContent).toContain('User C');
      expect(dialog.textContent).toContain('€45 each');
      await fireEvent.click(await findByText('Stop inviting others'));
      expect(requests).toEqual([['PUT', `${wishlist}/1/joint`, { open: false }]]);
    });

    it('reserves an available gift to give it jointly', async () => {
      window.location.hash = '#/alexey';
      mockMember({ gifts: [{ ...lamp, status: 'available' }] });
      const { findByLabelText, findByText } = render(App);
      await fireEvent.click(await findByLabelText(/Lamp/));
      await fireEvent.click(await findByText('Give together'));
      // First how it works: who buys and where the money goes
      await findByText('You buy the gift.');
      expect(requests).toEqual([]);
      await fireEvent.click(await findByText('Start a joint gift'));
      expect(requests).toEqual([['POST', `${wishlist}/1/reserve`, { joint: true }]]);
    });
  });

  it('names a category as it is called in the settings', async () => {
    window.location.hash = '#/alexey';
    mockApi({
      gifts: [
        {
          id: 1,
          name: 'Lamp',
          status: 'available',
          category_code: 'electronics',
          created_at: '2026-01-01',
        },
        {
          id: 2,
          name: 'Trip',
          status: 'available',
          category_code: 'travel',
          created_at: '2026-01-01',
        },
      ],
    });
    const fetchApi = global.fetch;
    global.fetch = vi.fn((url, options) =>
      String(url).startsWith('/api/categories')
        ? jsonResponse([
            { code: 'electronics', name: 'Renamed' },
            { code: 'travel', name: 'Travel' },
          ])
        : fetchApi(url, options)
    );
    const { container, findByText } = render(App);
    await findByText('Trip');
    const cards = [...container.querySelectorAll('article')].map((card) => card.textContent);
    expect(cards.find((text) => text.includes('Lamp'))).toContain('Renamed');
    expect(cards.find((text) => text.includes('Trip'))).toContain('Travel');
  });

  describe('way back', () => {
    beforeEach(() => window.scrollTo.mockClear());
    const go = async (action, hash) => {
      action();
      await waitFor(() => expect(window.location.hash).toBe(hash));
    };
    const start = async (hash) => {
      window.history.pushState(null, '', hash);
      auth.setSession('test-token', users[0]);
      const fetchApi = global.fetch;
      global.fetch = vi.fn((url, options) =>
        String(url) === '/api/auth/me' ? jsonResponse(users[0]) : fetchApi(url, options)
      );
      return render(App);
    };
    const back = (view) => view.findByRole('button', { name: 'All wishlists' });
    afterEach(() => auth.logout());

    it('leads members to the list from a wishlist opened by its address', async () => {
      const view = await start('/#/alexey');
      await back(view);
      await waitFor(() => expect(window.history.state).toEqual({ toHome: 1 }));
      expect(window.location.hash).toBe('#/alexey');
      await go(() => window.history.back(), '');
      await view.findByText('Whose wishlist?');
    });

    it('does not put the closed wishlist under the list', async () => {
      const view = await start('/');
      await view.findByText('Whose wishlist?');
      await go(() => (window.location.hash = '#/alexey'), '#/alexey');
      await waitFor(() => expect(window.scrollTo).toHaveBeenCalledWith(0, 0));
      const { length } = window.history;
      const button = await back(view);
      await go(() => fireEvent.click(button), '');
      // The wishlist is ahead now, not behind.
      expect(window.history.length).toBe(length);
      await go(() => window.history.forward(), '#/alexey');
    });

    it('leaves the history of guests alone', async () => {
      window.history.pushState(null, '', '/#/alexey');
      const view = render(App);
      await view.findByText(/Alexey/);
      const { length } = window.history;
      await new Promise((resolve) => setTimeout(resolve, 100)); // several frames
      expect(window.history.length).toBe(length);
      expect(window.history.state?.toHome ?? null).toBeNull();
    });
  });

  it('forgets the list of members after logout', async () => {
    auth.setSession('test-token', users[0]);
    const fetchApi = global.fetch;
    global.fetch = vi.fn((url, options) =>
      String(url) === '/api/auth/me' ? jsonResponse(users[0]) : fetchApi(url, options)
    );
    const { container } = render(App);
    await waitFor(() => expect(container.querySelector('a[href="#/alexey"]')).toBeTruthy());
    auth.logout();
    await waitFor(() => expect(container.querySelector('a[href="#/alexey"]')).toBeNull());
  });

  it('says when a wishlist link is wrong', async () => {
    window.location.hash = '#/nobody';
    locale.set('en');
    const { findByText, container } = render(App);
    await findByText('Wishlist not found');
    expect(container.textContent).not.toContain('How to join');
  });

  it('marks reserved and purchased gifts as taken', async () => {
    window.location.hash = '#/alexey';
    locale.set('en');
    mockApi({
      gifts: ['available', 'reserved', 'purchased'].map((status, id) => ({
        id,
        name: status,
        status,
        created_at: '2026-01-01',
      })),
    });
    const { findAllByText } = render(App);
    expect(await findAllByText('Taken')).toHaveLength(2);
  });

  it('wraps taken gifts, and hides the filters while there are few gifts', async () => {
    window.location.hash = '#/alexey';
    locale.set('en');
    mockApi({
      gifts: ['available', 'reserved'].map((status, i) => ({
        id: i + 1,
        name: `Gift ${status}`,
        status,
        created_at: '2026-01-01',
      })),
    });
    const { findByText, queryByLabelText } = render(App);
    await findByText('1 of 2 free');
    expect(queryByLabelText('Filter gifts...')).toBeNull();
    const isWrapped = (name) =>
      !document.querySelector(`[aria-label="View details: ${name}"] .wrap`).matches('.open');
    expect(isWrapped('Gift available')).toBe(false);
    expect(isWrapped('Gift reserved')).toBe(true);
  });

  it('ignores a failed request for a wishlist that is not open any more', async () => {
    locale.set('en');
    mockApi();
    const other = { id: 2, slug: 'user-a', name: 'User A', avatar_emoji: '🌸' };
    const lamp = { id: 1, name: 'Lamp', status: 'available', created_at: '2026-01-01' };
    const answer = global.fetch.getMockImplementation();
    const failures = [];
    global.fetch = vi.fn(async (url, options) => {
      if (url === '/api/users/alexey/gifts')
        return new Promise((_, reject) => failures.push(() => reject(new Error('Offline'))));
      if (url === '/api/users/user-a') return jsonResponse(other);
      if (url === '/api/users/user-a/gifts') return jsonResponse([lamp]);
      return answer(url, options);
    });

    window.location.hash = '#/alexey';
    const { findByText, queryByText, queryByRole } = render(App);
    await waitFor(() => expect(failures.length).toBeGreaterThan(0));
    window.location.hash = '#/user-a';
    await findByText('Lamp');
    // A reload that is still on its way would bring the gifts back and hide the failure
    await new Promise((resolve) => setTimeout(resolve, 100));

    failures.forEach((fail) => fail());
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(queryByText('Lamp')).toBeTruthy();
    expect(queryByRole('alert')).toBeNull();
  });

  it('offers to reset filters when nothing matches', async () => {
    window.location.hash = '#/alexey';
    locale.set('en');
    mockApi({
      gifts: ['Lamp', 'Book', 'Chair', 'Cup', 'Bag', 'Ball', 'Pen'].map((name, i) => ({
        id: i + 1,
        name,
        status: 'available',
        created_at: '2026-01-01',
      })),
    });
    const { findByText, findByLabelText, getAllByText, container } = render(App);
    await findByText('Lamp');
    await fireEvent.input(await findByLabelText('Filter gifts...'), { target: { value: 'zzz' } });
    await findByText('Nothing found');
    await fireEvent.click(getAllByText('Reset filters')[0]);
    await findByText('Lamp');
    expect(container.textContent).not.toContain('Nothing found');
    expect(document.documentElement.lang).toBe('en');
  });

  it('opens root login with login field', async () => {
    const { container, getByRole } = render(App);

    await waitFor(() => {
      expect(container.textContent).toContain('How it works');
    });

    await fireEvent.click(getByRole('button', { name: /^log in$/i }));

    await waitFor(() => {
      expect(container.querySelector('#wishlist-address')).toBeTruthy();
      expect(container.querySelector('#auth-password')).toBeTruthy();
    });
  });

  it('opens the owner wishlist after root login when the users list is stale', async () => {
    mockApi({ userList: [], loginUser: users[0], gifts: [] });

    const { container, getByRole } = render(App);

    await waitFor(() => {
      expect(container.textContent).toContain('How it works');
    });

    await fireEvent.click(getByRole('button', { name: /^log in$/i }));
    await fireEvent.input(container.querySelector('#wishlist-address'), {
      target: { value: 'alexey' },
    });
    await fireEvent.input(container.querySelector('#auth-password'), {
      target: { value: 'wishlist2025' },
    });
    await fireEvent.click(getByRole('button', { name: /^login$/i }));

    await waitFor(() => {
      expect(window.location.hash).toBe('#/alexey');
      expect(container.textContent).toContain('No gifts');
      expect(container.textContent).toContain('Copy link');
    });
  });

  it('opens invite instructions from the root invite CTA', async () => {
    const { container, getAllByRole } = render(App);

    await waitFor(() => {
      expect(container.textContent).toContain('How to join');
    });

    await fireEvent.click(getAllByRole('button', { name: /^how to join$/i })[0]);

    await waitFor(() => {
      expect(container.textContent).toContain('How to get your own wishlist');
      expect(container.textContent).toContain('Ask a friend for a link');
      expect(container.querySelector('#auth-password')).toBeFalsy();
    });
  });

  it('shows loading state initially', () => {
    window.location.hash = '#/alexey';
    const { container } = render(App);
    expect(container.textContent.includes('Loading')).toBeTruthy();
  });

  it('displays empty state when selected user has no gifts', async () => {
    window.location.hash = '#/alexey';
    mockApi({ gifts: [] });

    const { container } = render(App);

    await waitFor(() => {
      expect(container.textContent).toContain('No gifts');
      expect(container.textContent).toContain('Login');
    });
  });

  it('displays gifts when loaded for selected user', async () => {
    window.location.hash = '#/alexey';
    mockApi({
      gifts: [
        {
          id: 1,
          name: 'Test Gift',
          category_code: 'electronics',
          priority_code: 'medium',
          status: 'available',
          created_at: new Date().toISOString(),
        },
      ],
    });

    const { container } = render(App);

    await waitFor(() => {
      expect(container.textContent).toContain('Test Gift');
    });
  });

  it('renders invite registration from hash route', async () => {
    window.location.hash = '#/invite/test-token';
    mockApi();

    const { container } = render(App);

    await waitFor(() => {
      expect(container.textContent).toContain('Invite registration');
      expect(container.querySelector('#invite-name')?.value).toBe('Invited User');
    });
  });
});
