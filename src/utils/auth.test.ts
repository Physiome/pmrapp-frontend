import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OAUTH_PENDING_REQUEST_TTL_MS, OAUTH_STATE_KEY } from '@/constants/auth';
import {
  buildOAuthAuthoriseUrl,
  clearPendingOAuthRequest,
  consumePendingOAuthProvider,
  getGitHubAvatarUrl,
  getOAuthProviderByIssuer,
  joinUrl,
  storeOAuthState,
  validateOAuthState,
} from './auth';

describe('joinUrl', () => {
  it('joins an absolute base URL and a path with one slash', () => {
    expect(joinUrl('https://example.org', 'login/oauth')).toBe('https://example.org/login/oauth');
    expect(joinUrl('https://example.org/', '/login/oauth')).toBe('https://example.org/login/oauth');
  });

  it('keeps the base path of the base URL', () => {
    expect(joinUrl('https://example.org/cors-proxy', 'login/oauth')).toBe(
      'https://example.org/cors-proxy/login/oauth',
    );
  });

  it('resolves a relative base path against the current origin', () => {
    expect(joinUrl('/pmrapp-frontend/', 'callback/oauth')).toBe(
      `${window.location.origin}/pmrapp-frontend/callback/oauth`,
    );
    expect(joinUrl('/', 'callback/oauth')).toBe(`${window.location.origin}/callback/oauth`);
  });
});

describe('buildOAuthAuthoriseUrl', () => {
  it('adds the client ID, redirect URI and state', () => {
    const url = new URL(
      buildOAuthAuthoriseUrl({
        target: 'https://github.com/login/oauth/authorize',
        clientId: 'Iv23example',
        redirectUri: 'http://localhost:5173/callback/oauth',
        state: 'abc',
      }),
    );
    expect(url.origin + url.pathname).toBe('https://github.com/login/oauth/authorize');
    expect(url.searchParams.get('client_id')).toBe('Iv23example');
    expect(url.searchParams.get('redirect_uri')).toBe('http://localhost:5173/callback/oauth');
    expect(url.searchParams.get('state')).toBe('abc');
  });

  it('leaves out the state when none is given', () => {
    const url = new URL(
      buildOAuthAuthoriseUrl({
        target: 'https://github.com/login/oauth/authorize',
        clientId: 'Iv23example',
        redirectUri: 'https://example.org/login/oauth',
      }),
    );
    expect(url.searchParams.has('state')).toBe(false);
  });
});

describe('getOAuthProviderByIssuer', () => {
  it('matches the GitHub issuer', () => {
    expect(getOAuthProviderByIssuer('https://github.com/login/oauth')).toBe('github');
  });

  it('matches the issuer once decoded from the callback query', () => {
    const params = new URLSearchParams('iss=https%3A%2F%2Fgithub.com%2Flogin%2Foauth');
    expect(getOAuthProviderByIssuer(params.get('iss'))).toBe('github');
  });

  it('returns null for an unknown, encoded or missing issuer', () => {
    expect(getOAuthProviderByIssuer('https://example.org/oauth')).toBeNull();
    expect(getOAuthProviderByIssuer('https%3A%2F%2Fgithub.com%2Flogin%2Foauth')).toBeNull();
    expect(getOAuthProviderByIssuer(null)).toBeNull();
  });
});

describe('OAuth state', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it('returns the provider when the state matches, and removes it', () => {
    storeOAuthState('state-1', 'github');
    expect(validateOAuthState('state-1')).toBe('github');
    expect(sessionStorage.getItem(OAUTH_STATE_KEY)).toBeNull();
  });

  it('cannot be used twice', () => {
    storeOAuthState('state-1', 'github');
    validateOAuthState('state-1');
    expect(validateOAuthState('state-1')).toBeNull();
  });

  it('returns null when the state does not match, and still removes it', () => {
    storeOAuthState('state-1', 'github');
    expect(validateOAuthState('state-2')).toBeNull();
    expect(sessionStorage.getItem(OAUTH_STATE_KEY)).toBeNull();
  });

  it('returns null when no state is given or stored', () => {
    expect(validateOAuthState('state-1')).toBeNull();
    storeOAuthState('state-1', 'github');
    expect(validateOAuthState(null)).toBeNull();
  });

  it('ignores a malformed stored request', () => {
    sessionStorage.setItem(OAUTH_STATE_KEY, 'not json');
    expect(validateOAuthState('state-1')).toBeNull();
    sessionStorage.setItem(OAUTH_STATE_KEY, JSON.stringify({ state: 's', provider: 'unknown' }));
    expect(validateOAuthState('s')).toBeNull();
  });

  describe('expiry', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('accepts a request within its lifetime', () => {
      storeOAuthState('state-1', 'github');
      vi.advanceTimersByTime(OAUTH_PENDING_REQUEST_TTL_MS);
      expect(validateOAuthState('state-1')).toBe('github');
    });

    it('rejects an expired request, and removes it', () => {
      storeOAuthState('state-1', 'github');
      vi.advanceTimersByTime(OAUTH_PENDING_REQUEST_TTL_MS + 1);
      expect(validateOAuthState('state-1')).toBeNull();
      expect(sessionStorage.getItem(OAUTH_STATE_KEY)).toBeNull();
    });

    it('does not return the provider of an expired request', () => {
      storeOAuthState('state-1', 'github');
      vi.advanceTimersByTime(OAUTH_PENDING_REQUEST_TTL_MS + 1);
      expect(consumePendingOAuthProvider()).toBeNull();
    });
  });

  it('rejects a stored request without a creation time', () => {
    sessionStorage.setItem(OAUTH_STATE_KEY, JSON.stringify({ state: 's', provider: 'github' }));
    expect(validateOAuthState('s')).toBeNull();
  });

  it('clears the pending request', () => {
    storeOAuthState('state-1', 'github');
    clearPendingOAuthRequest();
    expect(sessionStorage.getItem(OAUTH_STATE_KEY)).toBeNull();
  });

  it('consumes the pending provider without checking the state', () => {
    storeOAuthState('state-1', 'github');
    expect(consumePendingOAuthProvider()).toBe('github');
    expect(consumePendingOAuthProvider()).toBeNull();
  });
});

describe('getGitHubAvatarUrl', () => {
  it('builds the avatar URL from the numeric user ID', () => {
    expect(getGitHubAvatarUrl('583231')).toBe('https://avatars.githubusercontent.com/u/583231');
  });
});
