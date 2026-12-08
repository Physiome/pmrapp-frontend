import { describe, expect, it, vi } from 'vitest';
import { isFocusVisible } from './focus';

const focusEventOn = (target: EventTarget | null) => ({ target }) as unknown as FocusEvent;

describe('isFocusVisible', () => {
  it('returns true when the target matches :focus-visible', () => {
    const button = document.createElement('button');
    vi.spyOn(button, 'matches').mockReturnValue(true);

    expect(isFocusVisible(focusEventOn(button))).toBe(true);
    expect(button.matches).toHaveBeenCalledWith(':focus-visible');
  });

  it('returns false when the target does not match :focus-visible', () => {
    const button = document.createElement('button');
    vi.spyOn(button, 'matches').mockReturnValue(false);

    expect(isFocusVisible(focusEventOn(button))).toBe(false);
  });

  it('returns true when the selector is not supported', () => {
    const button = document.createElement('button');
    vi.spyOn(button, 'matches').mockImplementation(() => {
      throw new SyntaxError('Unsupported selector');
    });

    expect(isFocusVisible(focusEventOn(button))).toBe(true);
  });

  it('returns false when the target is not an element', () => {
    expect(isFocusVisible(focusEventOn(null))).toBe(false);
    expect(isFocusVisible(focusEventOn(window))).toBe(false);
  });
});
