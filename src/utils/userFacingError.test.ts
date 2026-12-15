import { afterEach, describe, expect, it, vi } from 'vitest';
import { getUserFacingMessage, UserFacingError } from './userFacingError';

describe('getUserFacingMessage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns the message of a user-facing error without logging it', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(getUserFacingMessage(new UserFacingError('Incorrect password.'), 'Fallback')).toBe(
      'Incorrect password.',
    );
    expect(consoleError).not.toHaveBeenCalled();
  });

  it('returns the fallback for any other error, and logs it', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const networkError = new TypeError('Failed to fetch');

    expect(getUserFacingMessage(networkError, 'Fallback')).toBe('Fallback');
    expect(getUserFacingMessage('not an error', 'Fallback')).toBe('Fallback');
    expect(consoleError).toHaveBeenCalledWith(networkError);
  });
});
