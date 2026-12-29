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

  it('shows the example as its owner and as friends see it', async () => {
    const { container, getByRole } = render(HomePage);
    const example = container.querySelector('.cover').parentElement;
    expect(example.textContent).not.toContain('Joint gift');

    await fireEvent.click(getByRole('button', { name: 'Friends see' }));
    expect(example.textContent).toContain('Joint gift');
    expect(example.textContent).toContain('You reserved it');

    await fireEvent.click(getByRole('button', { name: 'You see' }));
    expect(example.textContent).not.toContain('You reserved it');
  });

  it('splits the price between those who chip in', async () => {
    const { container, getByRole } = render(HomePage);
    expect(container.textContent).toContain('€160');
    await fireEvent.click(getByRole('button', { name: 'Friend 3' }));
    await fireEvent.click(getByRole('button', { name: 'Friend 4' }));
    expect(container.textContent).toContain('€80');
  });

  it('explains in steps how to get an account, with the name of the menu item', async () => {
    const { getAllByRole, getByRole } = render(HomePage);
    await fireEvent.click(getAllByRole('button', { name: 'How to join' })[0]);
    const steps = [...getByRole('dialog').querySelectorAll('ol > li')].map((s) => s.textContent);
    expect(steps).toHaveLength(3);
    expect(steps[0]).toContain('choose “Invite a friend”');
    expect(getByRole('dialog').textContent).not.toMatch(/administrator|users\.privateHome/);
  });

  it('writes Serbian dates in the Latin script, as the rest of the page', () => {
    locale.set('sr');
    const { container } = render(HomePage);
    expect(container.textContent).toMatch(/za 12 dana/);
    expect(container.textContent).not.toMatch(/[\u0400-\u04FF]/);
  });
});
