import {
  AUTH_SESSION_MODE,
  LOGIN_ERROR_MESSAGES,
  OAUTH_ERROR_MESSAGES,
  OAUTH_PROVIDERS,
} from '@/constants/auth';
import type {
  CurrentUser,
  ExtLinkMap,
  LoginCredentials,
  OAuthProviderConfig,
  OAuthProviderId,
} from '@/types/auth';
import { UserFacingError } from '@/utils/userFacingError';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL;

const normaliseErrorText = (errorText: string): string => {
  const trimmed = errorText.trim();
  return trimmed.replace(/^['"]|['"]$/g, '');
};

const getKnownLoginErrorMessage = (key: string): string | undefined => {
  if (key === 'invalidcredentials' || key === 'invalid_credentials') {
    return LOGIN_ERROR_MESSAGES.invalidCredentials;
  }

  return undefined;
};

const getLoginErrorMessageByStatus = (status: number): string => {
  if (status === 401) {
    return LOGIN_ERROR_MESSAGES.invalidCredentials;
  }

  if (status === 403) {
    return LOGIN_ERROR_MESSAGES.forbidden;
  }

  if (status === 429) {
    return LOGIN_ERROR_MESSAGES.tooManyRequests;
  }

  if (status >= 500) {
    return LOGIN_ERROR_MESSAGES.serviceUnavailable;
  }

  return LOGIN_ERROR_MESSAGES.generic;
};

const mapLoginErrorMessage = (errorText: string, status: number): string => {
  if (!errorText) {
    return getLoginErrorMessageByStatus(status);
  }

  const normalisedText = normaliseErrorText(errorText);
  const normalisedKey = normalisedText.toLowerCase();
  const mappedMessage = getKnownLoginErrorMessage(normalisedKey);

  if (mappedMessage) {
    return mappedMessage;
  }

  // If backend returns machine-style codes, avoid exposing raw text.
  const looksLikeMachineCode =
    /^[a-z0-9_-]+$/i.test(normalisedText) || /^[A-Z][a-zA-Z0-9]+$/.test(normalisedText);
  if (looksLikeMachineCode) {
    return getLoginErrorMessageByStatus(status);
  }

  // Preserve human-readable backend detail for unknown cases.
  return normalisedText || getLoginErrorMessageByStatus(status);
};

/**
 * Adds the session credentials to a request: the bearer token when one is given,
 * and the session cookie in `cookie` mode.
 */
const withSession = (init: RequestInit, token: string | null): RequestInit => ({
  ...init,
  ...(AUTH_SESSION_MODE === 'cookie' && { credentials: 'include' as const }),
  headers: {
    ...init.headers,
    ...(token && { Authorization: `Bearer ${token}` }),
  },
});

const getStoredToken = (): string | null => localStorage.getItem('auth_token');

/**
 * Reads a bearer token from a response body.
 * The backend may return the token as a JSON string (`"abc"`) or as plain text (`abc`).
 */
const parseTokenResponse = async (response: Response): Promise<string> => {
  const text = (await response.text()).trim();
  if (text.startsWith('"')) {
    try {
      const parsed: unknown = JSON.parse(text);
      if (typeof parsed === 'string') return parsed;
    } catch {
      // Fall through and use the raw text.
    }
  }
  return text;
};

const isOAuthProviderConfig = (value: unknown): value is OAuthProviderConfig => {
  if (!value || typeof value !== 'object') return false;
  const { client_id, target } = value as Record<string, unknown>;
  return typeof client_id === 'string' && client_id !== '' && typeof target === 'string';
};

export const authService = {
  async login(credentials: LoginCredentials): Promise<string> {
    const response = await fetch(`${API_BASE_URL}/api/bearer/from_login_password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(credentials),
    });

    if (!response.ok) {
      const errorText = await response.text();
      const errorMessage = mapLoginErrorMessage(errorText, response.status);
      throw new UserFacingError(errorMessage);
    }

    return parseTokenResponse(response);
  },

  /**
   * Gets the client ID and authorisation endpoint
   * used to build the OAuth2 request for a provider.
   */
  async getOAuthProviderConfig(provider: OAuthProviderId): Promise<OAuthProviderConfig> {
    const { label } = OAUTH_PROVIDERS[provider];
    const response = await fetch(`${API_BASE_URL}/api/auth/${provider}`);

    if (!response.ok) {
      throw new UserFacingError(OAUTH_ERROR_MESSAGES.providerUnavailable(label));
    }

    const config: unknown = await response.json();
    if (!isOAuthProviderConfig(config)) {
      throw new UserFacingError(OAUTH_ERROR_MESSAGES.providerUnavailable(label));
    }

    return config;
  },

  /**
   * Exchanges the code from an OAuth2 callback for a bearer token.
   * The backend uses `iss` to select the provider.
   */
  async loginWithOAuth(code: string, iss: string, provider: OAuthProviderId): Promise<string> {
    const response = await fetch(`${API_BASE_URL}/api/bearer/from_oauth`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, iss }),
    });

    if (!response.ok) {
      throw new UserFacingError(OAUTH_ERROR_MESSAGES.generic(OAUTH_PROVIDERS[provider].label));
    }

    return parseTokenResponse(response);
  },

  /**
   * Gets the signed-in user, or `null` when the session is missing, has expired
   * or the token is rejected (401/403).
   * Throws on other failures (e.g. 5xx, network errors or when `signal` aborts),
   * so that callers can keep the stored state.
   * Uses the given token, or the stored one if none is given.
   */
  async getCurrentUser(
    token: string | null = getStoredToken(),
    signal?: AbortSignal,
  ): Promise<CurrentUser | null> {
    const response = await fetch(
      `${API_BASE_URL}/api/current_user`,
      withSession({ method: 'POST', signal }, token),
    );

    if (response.status === 401 || response.status === 403) {
      return null;
    }

    if (!response.ok) {
      throw new Error(`Failed to get the current user: ${response.status}`);
    }

    return (await response.json()) as CurrentUser | null;
  },

  /**
   * Gets the external accounts linked to the current user,
   * as a map from the provider's issuer to the user's IDs with that provider.
   */
  async getExtLinks(token: string | null = getStoredToken()): Promise<ExtLinkMap> {
    const response = await fetch(
      `${API_BASE_URL}/api/current_user/ext_links/map`,
      withSession({ method: 'POST' }, token),
    );

    if (!response.ok) {
      throw new Error(`Failed to get the linked accounts: ${response.status}`);
    }

    return (await response.json()) as ExtLinkMap;
  },

  /**
   * Unlinks an external account (e.g. GitHub) from the current user.
   * This does not revoke the app's access on the provider's side.
   */
  async unlinkExtLink(provider: OAuthProviderId, extUserId: string): Promise<void> {
    const response = await fetch(
      `${API_BASE_URL}/api/current_user/ext_links/unlink`,
      withSession(
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ext_provider: OAUTH_PROVIDERS[provider].issuer,
            ext_user_id: extUserId,
          }),
        },
        getStoredToken(),
      ),
    );

    if (!response.ok) {
      throw new UserFacingError(OAUTH_ERROR_MESSAGES.unlink(OAUTH_PROVIDERS[provider].label));
    }
  },

  async logout(): Promise<void> {
    const response = await fetch(
      `${API_BASE_URL}/api/sign_out`,
      withSession(
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
        },
        getStoredToken(),
      ),
    );

    if (!response.ok) {
      throw new Error(`Logout failed: ${response.status}`);
    }
  },
};
