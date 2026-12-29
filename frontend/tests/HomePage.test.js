import { cleanup, fireEvent, render } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import HomePage from '../src/lib/HomePage.svelte';
import { locale } from '../src/lib/stores/locale.js';

describe('home page of guests', () => {
  beforeEach(() => locale.set('en'));
  afterEach(cleanup);

  it('shows what a reservation does when a gift is tapped', async () => {
    const { getByRole, getByText } = render(HomePage);

    await fireEvent.click(getByRole('button', { name: /Teapot\s*Free/ }));
    expect(getByRole('button', { name: /Teapot\s*Taken/ })).toBeTruthy();
    expect(getByText(/This gift is yours/)).toBeTruthy();

    await fireEvent.click(getByRole('button', { name: /Teapot\s*Taken/ }));
    expect(getByRole('button', { name: /Teapot\s*Free/ })).toBeTruthy();
    expect(getByText('Tap a gift to reserve it')).toBeTruthy();
  });
});
