import { cleanup, render } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import WishlistCover from '../src/lib/WishlistCover.svelte';
import { locale } from '../src/lib/stores/locale.js';

const user = { id: 1, slug: 'user-a', name: 'User A', avatar_emoji: '🌸' };
const holidayIn = (days, title = '') => ({ id: 1, title, days, date: new Date(2026, 0, 10) });

function renderCover(holiday) {
  const { container, getByRole } = render(WishlistCover, { user, holiday });
  expect(getByRole('heading', { level: 1 }).textContent).toContain('User A');
  return {
    text: container.textContent,
    garland: Boolean(container.querySelector('.garland')),
    confetti: Boolean(container.querySelector('.confetti')),
  };
}

describe('cover of a wishlist', () => {
  beforeEach(() => locale.set('en'));
  afterEach(cleanup);

  it('is plain when there is no holiday to show, as for guests', () => {
    const cover = renderCover(null);
    expect(cover).toMatchObject({ garland: false, confetti: false });
    expect(cover.text).not.toContain('Birthday');
  });

  it('gets a garland two weeks before a holiday', () => {
    expect(renderCover(holidayIn(15))).toMatchObject({ garland: false, confetti: false });
    cleanup();
    const cover = renderCover(holidayIn(14));
    expect(cover).toMatchObject({ garland: true, confetti: false });
    expect(cover.text).toMatch(/Birthday\s+in 14 days,\s+January 10/);
  });

  it('has confetti on the day', () => {
    const cover = renderCover(holidayIn(0, 'Name day'));
    expect(cover).toMatchObject({ garland: true, confetti: true });
    expect(cover.text).toContain('Name day today!');
  });
});
