import { beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render, waitFor } from '@testing-library/svelte';
import AddGiftModal from '../src/lib/AddGiftModal.svelte';
import { locale } from '../src/lib/stores/locale.js';
import { toasts } from '../src/lib/stores/toasts.js';
import { parseGift, readProductPage } from '../src/lib/utils/api.js';
import { findLink } from '../src/lib/utils/link.js';

vi.mock('../src/lib/stores/toasts.js', () => ({
  toasts: { error: vi.fn(), success: vi.fn(), info: vi.fn() },
}));
vi.mock('../src/lib/utils/api.js', () => ({
  parseGift: vi.fn(),
  readProductPage: vi.fn(),
  createUserGift: vi.fn(),
  fetchCategories: vi.fn(async () => []),
  fetchPriorities: vi.fn(async () => []),
}));

const LAMP = {
  name: 'Lamp',
  image: 'https://shop.example/lamp.jpg',
  price_amount: 2990,
  price_currency: 'RSD',
};

function open(canUseAi = false) {
  const { container } = render(AddGiftModal, { props: { userSlug: 'owner', canUseAi } });
  const field = (id) => container.querySelector(`#gift-${id}`);
  const fill = async (text) => {
    await fireEvent.input(field('fill'), { target: { value: text } });
    await fireEvent.keyDown(field('fill'), { key: 'Enter' });
  };
  const button = (text) =>
    [...container.querySelectorAll('button')].find((b) => b.textContent.trim() === text);
  return { container, field, fill, button };
}

beforeEach(() => {
  vi.clearAllMocks();
  readProductPage.mockReset();
  parseGift.mockReset();
  locale.set('en');
});

it('finds a link in what people paste', () => {
  expect(findLink(' https://shop.example/p?a=1 ')).toBe('https://shop.example/p?a=1');
  expect(findLink('Garden chair\nhttps://shop.example/p/1')).toBe('https://shop.example/p/1');
  expect(findLink('www.shop.example/p/1')).toBe('https://www.shop.example/p/1');
  for (const text of ['PlayStation 5', 'a lamp, about 30.5 EUR', '3.5', '', null])
    expect(findLink(text)).toBeNull();
});

it('fills the form from a pasted link without AI', async () => {
  readProductPage.mockResolvedValue(LAMP);
  const { container, field, button } = open();
  await fireEvent.paste(field('fill'), {
    clipboardData: { getData: () => 'Lamp https://shop.example/p/1' },
  });
  await waitFor(() => expect(field('name').value).toBe('Lamp'));
  expect(readProductPage).toHaveBeenCalledWith('https://shop.example/p/1');
  expect(field('price').value).toBe('2990');
  expect(container.querySelector('select[aria-label="Currency"]').value).toBe('RSD');
  expect(field('image').value).toBe(LAMP.image);
  expect(field('link').value).toBe('https://shop.example/p/1');
  expect(parseGift).not.toHaveBeenCalled();
  expect(button('With AI')).toBeUndefined();
});

it('replaces the data of the previous link but not what the user typed', async () => {
  readProductPage.mockResolvedValueOnce(LAMP).mockResolvedValueOnce({
    name: 'Chair',
    image: null,
    price_amount: null,
    price_currency: null,
  });
  const { field, fill } = open();
  await fill('https://shop.example/p/1');
  await waitFor(() => expect(field('name').value).toBe('Lamp'));
  await fireEvent.input(field('name'), { target: { value: 'My lamp' } });
  await fill('https://shop.example/p/2');
  await waitFor(() => expect(field('price').value).toBe(''));
  expect(field('name').value).toBe('My lamp');
  expect(field('image').value).toBe('');
  expect(field('link').value).toBe('https://shop.example/p/2');
});

it('keeps the link when the shop refuses or the page is not a product', async () => {
  readProductPage
    .mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'METADATA_UPSTREAM_ERROR' }))
    .mockResolvedValueOnce({
      name: null,
      image: 'https://shop.example/logo.png',
      price_amount: null,
    });
  const { field, fill } = open();
  await fill('https://shop.example/p/1');
  await waitFor(() => expect(toasts.error).toHaveBeenCalled());
  expect(field('link').value).toBe('https://shop.example/p/1');
  await fill('https://shop.example/p/2');
  await waitFor(() => expect(toasts.info).toHaveBeenCalled());
  expect(field('link').value).toBe('https://shop.example/p/2');
  expect(field('image').value).toBe('');
});

it('asks for a link when text is entered without AI access', async () => {
  const { fill } = open();
  await fill('PlayStation 5');
  expect(toasts.error).toHaveBeenCalledWith('Paste a link to a product page');
  expect(parseGift).not.toHaveBeenCalled();
});

it('lets members with AI access use AI for a link', async () => {
  readProductPage.mockResolvedValue(LAMP);
  parseGift.mockResolvedValue({ name: 'Desk lamp', category: 'home' });
  const { field, fill, button } = open(true);
  await fill('https://shop.example/p/1');
  await waitFor(() => expect(field('name').value).toBe('Lamp'));
  await waitFor(() => expect(button('With AI').disabled).toBe(false));
  await fireEvent.input(field('fill'), {
    target: { value: 'Lamp shop.example/p/1 https://shop.example/p/1' },
  });
  await fireEvent.click(button('With AI'));
  await waitFor(() => expect(field('name').value).toBe('Desk lamp'));
  expect(parseGift).toHaveBeenCalledWith('https://shop.example/p/1', 'en');
});

it('reads the page when Enter follows the link at once', async () => {
  readProductPage.mockResolvedValue(LAMP);
  const { field } = open(true);
  const input = field('fill');
  input.value = 'https://shop.example/p/1';
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  await waitFor(() => expect(field('name').value).toBe('Lamp'));
  expect(parseGift).not.toHaveBeenCalled();
});

it('asks AI by itself when the page cannot be read', async () => {
  readProductPage
    .mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'METADATA_UPSTREAM_ERROR' }))
    .mockResolvedValueOnce({
      name: null,
      image: 'https://shop.example/logo.png',
      price_amount: null,
    });
  parseGift
    .mockResolvedValueOnce({
      name: 'Lamp',
      description: 'Warm light',
      category: 'home',
      price: null,
    })
    .mockResolvedValueOnce({ name: 'Chair', description: 'For guests' });
  const { field, fill } = open(true);
  await fill('https://shop.example/p/1');
  await waitFor(() => expect(field('name').value).toBe('Lamp'));
  expect(parseGift).toHaveBeenLastCalledWith('https://shop.example/p/1', 'en', { skipPage: true });
  expect(field('description').value).toBe('Warm light');
  expect(toasts.error).not.toHaveBeenCalled();

  await fireEvent.input(field('description'), { target: { value: 'My own words' } });
  await fill('https://shop.example/p/2');
  await waitFor(() => expect(field('name').value).toBe('Chair'));
  expect(parseGift).toHaveBeenLastCalledWith('https://shop.example/p/2', 'en', { skipPage: false });
  expect(field('description').value).toBe('My own words');
  expect(field('image').value).toBe('');
});

it('shows why the page failed when AI cannot help either', async () => {
  const failure = (code) => Object.assign(new Error('x'), { code });
  readProductPage
    .mockRejectedValueOnce(failure('METADATA_TIMEOUT'))
    .mockRejectedValueOnce(failure('METADATA_URL_BLOCKED'));
  parseGift.mockRejectedValue(new Error('no AI'));
  const { field, fill } = open(true);
  await fill('https://shop.example/p/1');
  await waitFor(() => expect(toasts.error).toHaveBeenCalledTimes(1));
  expect(toasts.error.mock.calls[0][0]).toMatch(/too long/);
  await waitFor(() => expect(field('fill').readOnly).toBe(false));
  await fill('http://10.0.0.1/');
  await waitFor(() => expect(toasts.error).toHaveBeenCalledTimes(2));
  expect(parseGift).toHaveBeenCalledTimes(1);
});
