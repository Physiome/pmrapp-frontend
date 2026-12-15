import type { AuthSessionMode, OAuthProvider, OAuthProviderId } from '@/types/auth';

export const OAUTH_STATE_KEY = 'oauth_pending_request';

/**
 * How long a started OAuth request stays valid.
 * GitHub's authorisation codes expire after 10 minutes,
 * so an older request cannot complete and is ignored.
 */
export const OAUTH_PENDING_REQUEST_TTL_MS = 10 * 60 * 1000;

/**
 * Supported OAuth2 providers, keyed by the provider identifier
 * used in the backend's `/api/auth/<provider>` endpoint.
 */
export const OAUTH_PROVIDERS: Record<OAuthProviderId, OAuthProvider> = {
  github: {
    label: 'GitHub',
    issuer: 'https://github.com/login/oauth',
  },
};

/** Base URL of GitHub avatars by numeric user ID (`<base><id>`); no token is needed. */
export const GITHUB_AVATAR_BASE_URL = 'https://avatars.githubusercontent.com/u/';

/**
 * Base URL of GitHub's public user endpoint by numeric user ID (`<base><id>`), used for the
 * GitHub username and display name. Without a token it is limited to 60 requests per hour per
 * IP address, so the result is cached and only loaded again when the linked account changes.
 */
export const GITHUB_API_USER_BASE_URL = 'https://api.github.com/user/';

/**
 * GitHub's page listing the GitHub Apps a user has authorised, where they can revoke PMR's
 * access. The backend cannot revoke it, as it does not keep the user's GitHub token.
 */
export const GITHUB_APP_AUTHORISATIONS_URL = 'https://github.com/settings/apps/authorizations';

/**
 * Path (relative to the app's base path) that OAuth2 providers redirect back to,
 * in both session modes. It must be registered as a callback URL in the provider's app settings.
 */
export const OAUTH_CALLBACK_PATH = 'callback/oauth';

/**
 * How the session with the backend is kept, set by `VITE_AUTH_SESSION_MODE`.
 * Defaults to `bearer`, which works whether or not the frontend and backend share a domain.
 */
export const AUTH_SESSION_MODE: AuthSessionMode =
  import.meta.env.VITE_AUTH_SESSION_MODE === 'cookie' ? 'cookie' : 'bearer';

/**
 * How long the session check against `/api/current_user` may take before it is abandoned
 * and the stored state is kept.
 * The router waits for this check before showing `/login` and `/profile`.
 */
export const SESSION_CHECK_TIMEOUT_MS = 5000;

/**
 * How old the last session check may be before it is repeated when the user returns to the tab
 * or opens `/login` or `/profile`. The backend gives no expiry time, so the frontend asks again.
 */
export const SESSION_RECHECK_INTERVAL_MS = 5 * 60 * 1000;

/**
 * The `localStorage` keys that hold the authentication state. A change to any of them in another
 * tab makes this tab re-read the state, and logging out removes all of them.
 */
export const AUTH_STORAGE_KEYS = [
  'auth_token',
  'username',
  'name',
  'email',
  'avatar_url',
  'auth_method',
  'github_user_id',
  'github_login',
] as const;

/**
 * Disables login via `VITE_LOGIN_DISABLED`, hiding the login button
 * and making the login and profile pages inaccessible.
 * If `VITE_LOGIN_DISABLED` is not defined, login is shown by default.
 */
export const LOGIN_DISABLED = import.meta.env.VITE_LOGIN_DISABLED === 'true';

/**
 * Shows the username/password form on the login page, set by `VITE_PASSWORD_LOGIN_ENABLED`.
 * Hidden unless it is `true`.
 * Has no effect when login is disabled (`LOGIN_DISABLED`).
 */
export const PASSWORD_LOGIN_ENABLED = import.meta.env.VITE_PASSWORD_LOGIN_ENABLED === 'true';

export const LOGIN_ERROR_MESSAGES = {
  invalidCredentials: 'Incorrect username or password. Please try again.',
  forbidden: 'Your account does not have permission to sign in here.',
  tooManyRequests: 'Too many login attempts. Please wait a moment and try again.',
  serviceUnavailable: 'The sign-in service is temporarily unavailable. Please try again later.',
  generic: 'Unable to sign in right now. Please try again.',
} as const;

export const OAUTH_ERROR_MESSAGES = {
  generic: (provider: string) => `${provider} sign-in failed. Please try again.`,
  providerUnavailable: (provider: string) =>
    `${provider} sign-in is not available right now. Please try again later.`,
  stateVerification: 'Sign-in could not be verified. Please try again.',
  issuerMismatch:
    'Sign-in could not be verified because the response came from an unexpected provider.',
  missingCode: 'Sign-in could not be completed because the response was incomplete.',
  cancelled: (provider: string) => `${provider} sign-in was cancelled.`,
  unlink: (provider: string) => `Failed to disconnect your ${provider} account. Please try again.`,
} as const;

export const LOGOUT_ERROR_MESSAGES = {
  generic: 'Failed to log out. Please try again.',
} as const;
