import {
  GITHUB_AVATAR_BASE_URL,
  OAUTH_PENDING_REQUEST_TTL_MS,
  OAUTH_PROVIDERS,
  OAUTH_STATE_KEY,
} from '@/constants/auth';
import type { OAuthProviderId, PendingOAuthRequest } from '@/types/auth';

/**
 * Joins a base URL and a relative path with exactly one slash between them.
 * Relative base URLs (e.g. the app's base path `/pmrapp-frontend/`) are resolved against the
 * current origin.
 *
 * @example joinUrl('https://example.org/', 'login/oauth') // 'https://example.org/login/oauth'
 * @example joinUrl('/pmrapp-frontend', 'callback/oauth') // 'https://<origin>/pmrapp-frontend/callback/oauth'
 */
export const joinUrl = (baseUrl: string, path: string): string => {
  const base = new URL(baseUrl, window.location.origin);
  if (!base.pathname.endsWith('/')) {
    base.pathname = `${base.pathname}/`;
  }
  return new URL(path.replace(/^\/+/, ''), base).toString();
};

/**
 * Builds the URL of the provider's authorisation endpoint that the browser is sent to.
 * `state` is only sent when the frontend will check it,
 * i.e. when the frontend handles the callback (`bearer` mode).
 */
export const buildOAuthAuthoriseUrl = ({
  target,
  clientId,
  redirectUri,
  state,
}: {
  target: string;
  clientId: string;
  redirectUri: string;
  state?: string;
}): string => {
  const url = new URL(target);
  url.searchParams.set('client_id', clientId);
  url.searchParams.set('redirect_uri', redirectUri);
  if (state) {
    url.searchParams.set('state', state);
  }
  return url.toString();
};

/**
 * Finds the provider whose issuer matches the `iss` value from the OAuth2 callback.
 * The value must already be URL-decoded (as `URLSearchParams.get` returns it).
 */
export const getOAuthProviderByIssuer = (issuer: string | null): OAuthProviderId | null => {
  if (!issuer) return null;

  const match = (Object.keys(OAUTH_PROVIDERS) as OAuthProviderId[]).find(
    (provider) => OAUTH_PROVIDERS[provider].issuer === issuer,
  );
  return match ?? null;
};

/**
 * Generates a cryptographically random state value for OAuth CSRF protection.
 */
export const generateOAuthState = (): string => crypto.randomUUID();

/**
 * Stores the OAuth state value, and the provider it was sent to,
 * in sessionStorage before redirecting to the provider.
 */
export const storeOAuthState = (state: string, provider: OAuthProviderId): void => {
  const pendingRequest: PendingOAuthRequest = { state, provider, createdAt: Date.now() };
  sessionStorage.setItem(OAUTH_STATE_KEY, JSON.stringify(pendingRequest));
};

/**
 * Removes the OAuth request that is in progress,
 * e.g. when the user comes back to the login page without completing it.
 */
export const clearPendingOAuthRequest = (): void => {
  sessionStorage.removeItem(OAUTH_STATE_KEY);
};

/**
 * Reads the OAuth request that is in progress.
 * Returns `null` if there is none, if it is malformed,
 * or if it is older than `OAUTH_PENDING_REQUEST_TTL_MS`.
 */
const readPendingOAuthRequest = (): PendingOAuthRequest | null => {
  const stored = sessionStorage.getItem(OAUTH_STATE_KEY);
  if (!stored) return null;

  try {
    const parsed = JSON.parse(stored) as Partial<PendingOAuthRequest>;
    if (typeof parsed.state !== 'string' || typeof parsed.provider !== 'string') return null;
    if (!(parsed.provider in OAUTH_PROVIDERS)) return null;
    if (typeof parsed.createdAt !== 'number') return null;
    const age = Date.now() - parsed.createdAt;
    if (age < 0 || age > OAUTH_PENDING_REQUEST_TTL_MS) return null;
    return {
      state: parsed.state,
      provider: parsed.provider as OAuthProviderId,
      createdAt: parsed.createdAt,
    };
  } catch {
    return null;
  }
};

const constantTimeEquals = (a: string, b: string): boolean => {
  if (a.length !== b.length) return false;

  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return result === 0;
};

/**
 * Returns the provider of the OAuth request that is in progress
 * and removes it from sessionStorage, without checking the state.
 * Used in `cookie` mode, where the backend handles the callback
 * and the frontend only needs to know which provider the user signed in with.
 */
export const consumePendingOAuthProvider = (): OAuthProviderId | null => {
  const pendingRequest = readPendingOAuthRequest();
  clearPendingOAuthRequest();
  return pendingRequest?.provider ?? null;
};

/**
 * Validates the incoming OAuth state against the stored value
 * and removes it from sessionStorage (one-time use).
 * Uses a constant-time comparison to prevent timing attacks.
 *
 * @returns The provider the request was sent to, or `null` if the state does not match.
 */
export const validateOAuthState = (expectedState: string | null): OAuthProviderId | null => {
  const pendingRequest = readPendingOAuthRequest();
  sessionStorage.removeItem(OAUTH_STATE_KEY);

  if (!expectedState || !pendingRequest) return null;

  return constantTimeEquals(pendingRequest.state, expectedState) ? pendingRequest.provider : null;
};

/** Returns the URL of a GitHub user's avatar from their numeric user ID. */
export const getGitHubAvatarUrl = (githubUserId: string): string =>
  `${GITHUB_AVATAR_BASE_URL}${encodeURIComponent(githubUserId)}`;
