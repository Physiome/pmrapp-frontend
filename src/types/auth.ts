export interface LoginCredentials {
  login: string;
  password: string;
}

/**
 * How the session with the backend is kept:
 * - `bearer`: the frontend stores a bearer token and sends it in the `Authorization` header.
 *   Required when the frontend and the backend are on different sites (e.g. GitHub Pages).
 * - `cookie`: the backend keeps the session in a cookie. Only works when the frontend and the
 *   backend share the same domain.
 */
export type AuthSessionMode = 'bearer' | 'cookie';

/**
 * Identifier of a supported OAuth2 provider. The backend exposes the provider's configuration at
 * `/api/auth/<provider>`.
 */
export type OAuthProviderId = 'github';

export type LoginMethod = 'password' | OAuthProviderId;

export interface OAuthProvider {
  /** Name shown to users, e.g. `GitHub`. */
  label: string;
  /**
   * The `iss` (issuer) value the provider sends back to the OAuth2 callback (RFC 9207).
   * The backend matches it to select the provider.
   */
  issuer: string;
}

/**
 * Configuration returned by the backend's `/api/auth/<provider>` endpoint,
 * used to build the OAuth2 authorisation request.
 */
export interface OAuthProviderConfig {
  client_id: string;
  /** The provider's authorisation endpoint, e.g. `https://github.com/login/oauth/authorize`. */
  target: string;
}

/**
 * The OAuth2 request that is in progress, stored in sessionStorage
 * before redirecting to the provider and checked when the provider redirects back.
 */
export interface PendingOAuthRequest {
  state: string;
  provider: OAuthProviderId;
  /** When the request was started (milliseconds since the epoch). */
  createdAt: number;
}

/** The user returned by the backend's `/api/current_user` endpoint. */
export interface CurrentUser {
  id: number;
  /** The login name. For users created through GitHub, this is their primary email address. */
  name: string;
  created_ts: number;
}

/**
 * External accounts linked to the current user, from `/api/current_user/ext_links/map`:
 * a map from the provider's issuer (e.g. `https://github.com/login/oauth`) to the user's IDs
 * with that provider (for GitHub, the numeric user ID as a string).
 */
export type ExtLinkMap = Record<string, string[]>;

/** The fields used from GitHub's public `GET /user/{id}` endpoint. */
export interface GitHubUser {
  login: string;
  name: string | null;
}

/** The GitHub account linked to the current user. */
export interface GitHubAccount {
  /** GitHub's numeric user ID. */
  id: string;
  /** The GitHub username, or `null` if it could not be loaded. */
  login: string | null;
  /** The GitHub display name, or `null` if not set or not loaded. */
  name: string | null;
}
