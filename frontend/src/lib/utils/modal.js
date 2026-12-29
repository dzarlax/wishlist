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
