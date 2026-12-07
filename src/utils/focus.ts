/**
 * Whether the element that received a focus event shows a keyboard focus indicator.
 *
 * Browsers match `:focus-visible` for keyboard focus but not after a mouse click on a button or
 * link, so this lets components (e.g. tooltips) react to keyboard focus only.
 */
export const isFocusVisible = (event: FocusEvent): boolean => {
  const target = event.target;

  if (!(target instanceof Element)) return false;

  try {
    return target.matches(':focus-visible');
  } catch {
    // Environments without :focus-visible support fall back to treating focus as visible.
    return true;
  }
};
