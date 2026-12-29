import { cubicOut } from 'svelte/easing';
import { prefersReducedMotion } from 'svelte/motion';

/**
 * True when the key press activates the backdrop itself. Key presses bubble up from
 * the dialog, so Enter on a focused button inside it must not close the modal.
 */
export function isBackdropActivation(event) {
  return event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ');
}

/** Enter submits from a text field; on a focused button it must only press that button. */
export function isInputEnter(event) {
  return event.key === 'Enter' && event.target?.tagName === 'INPUT';
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]';

let openDialogs = 0;

const isPhone = () => window.matchMedia('(width < 40rem)').matches;

/** Svelte transition for dialogs: slides from the bottom edge on phones, fades in elsewhere. */
export function sheet() {
  if (prefersReducedMotion.current) return { duration: 0 };
  return isPhone()
    ? { duration: 280, easing: cubicOut, css: (t, u) => `transform: translateY(${u * 100}%)` }
    : {
        duration: 160,
        easing: cubicOut,
        css: (t, u) => `opacity: ${t}; transform: scale(${1 - u * 0.03})`,
      };
}

/** Lets a finger pull the dialog down to close it, unless the touch scrolls its content. */
function swipeToClose(node) {
  let startY = null;
  let distance = 0;

  function isScrolled(element) {
    for (let el = element; el && el !== node.parentElement; el = el.parentElement) {
      if (el.scrollTop > 0) return true;
    }
    return false;
  }
  function start(event) {
    const ignored = !isPhone() || event.touches.length > 1 || isScrolled(event.target);
    startY = ignored || event.target.closest('textarea, select') ? null : event.touches[0].clientY;
    distance = 0;
  }
  function move(event) {
    if (startY === null) return;
    distance = event.touches[0].clientY - startY;
    if (distance < 0 && !node.style.translate) startY = null;
    if (startY === null || (distance < 8 && !node.style.translate)) return;
    event.preventDefault();
    node.style.translate = `0 ${Math.max(0, distance)}px`;
  }
  function end() {
    if (startY === null) return;
    startY = null;
    if (distance > 100)
      node.parentElement.click(); // the same as a tap on the backdrop
    else node.style.translate = '';
  }
  node.addEventListener('touchstart', start, { passive: true });
  node.addEventListener('touchmove', move, { passive: false });
  node.addEventListener('touchend', end);
  node.addEventListener('touchcancel', end);
  return () => {
    node.removeEventListener('touchstart', start);
    node.removeEventListener('touchmove', move);
    node.removeEventListener('touchend', end);
    node.removeEventListener('touchcancel', end);
  };
}

/**
 * Svelte attachment for role="dialog" elements: moves focus into the dialog, keeps Tab
 * inside it, closes it by a swipe down, and returns focus after the dialog closes.
 * The dialog itself gets focus, not a field: that would open the keyboard on phones.
 */
export function dialogFocus(node) {
  const previous = document.activeElement;
  node.style.outline = 'none';
  if (!node.contains(previous)) node.focus({ preventScroll: true });

  function keepTabInside(event) {
    if (event.key !== 'Tab') return;
    const items = [...node.querySelectorAll(FOCUSABLE)].filter(
      (item) => item.checkVisibility?.() ?? true
    );
    if (items.length === 0) return event.preventDefault();
    const edge = event.shiftKey ? items[0] : items.at(-1);
    if (document.activeElement === edge || document.activeElement === node) {
      if (document.activeElement === node && !event.shiftKey) return;
      event.preventDefault();
      (event.shiftKey ? items.at(-1) : items[0]).focus();
    }
  }
  node.addEventListener('keydown', keepTabInside);
  const stopSwipe = swipeToClose(node);
  const root = document.documentElement;
  openDialogs += 1;
  root.style.overflow = 'hidden'; // the page must not scroll behind the dialog

  return () => {
    stopSwipe();
    openDialogs -= 1;
    if (openDialogs === 0) root.style.overflow = '';
    node.removeEventListener('keydown', keepTabInside);
    // Another dialog may have opened while this one was fading out.
    const active = document.activeElement;
    const elsewhere = active && active !== document.body && !node.contains(active);
    if (!elsewhere && previous?.isConnected) previous.focus({ preventScroll: true });
  };
}
