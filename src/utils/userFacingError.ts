/**
 * An error whose message is written for users and is safe to show in the UI.
 * Services throw it for failures they can explain (e.g. "Incorrect username or password").
 * Any other error, such as a network failure (`Failed to fetch`)
 * or a technical one (`... 500`), is not shown.
 */
export class UserFacingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UserFacingError';
  }
}

/**
 * Returns the message to show for a caught error: the error's own message
 * when it is a `UserFacingError`, otherwise `fallback`.
 * Other errors are logged so they can still be investigated.
 */
export const getUserFacingMessage = (error: unknown, fallback: string): string => {
  if (error instanceof UserFacingError) {
    return error.message;
  }

  console.error(error);
  return fallback;
};
