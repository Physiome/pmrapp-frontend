import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  OAUTH_PENDING_REQUEST_TTL_MS,
  SESSION_CHECK_TIMEOUT_MS,
  SESSION_RECHECK_INTERVAL_MS,
} from '@/constants/auth';
import { storeOAuthState } from '@/utils/auth';
import { useAuthStore } from './auth';

const mocks = vi.hoisted(() => ({
  sessionMode: 'bearer' as 'bearer' | 'cookie',
  getCurrentUser: vi.fn(),
  getExtLinks: vi.fn(),
  getGitHubUser: vi.fn(),
}));

vi.mock('@/constants/auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/constants/auth')>();
  return {
    ...actual,
    get AUTH_SESSION_MODE() {
      return mocks.sessionMode;
    },
  };
});

vi.mock('@/services', () => ({
  getAuthService: () => ({
    getCurrentUser: mocks.getCurrentUser,
    getExtLinks: mocks.getExtLinks,
  }),
  getGitHubService: () => ({ getUser: mocks.getGitHubUser }),
}));

const GITHUB_ISSUER = 'https://github.com/login/oauth';

const currentUser = (name: string) => ({ id: 1, name, created_ts: 0 });

describe('useAuthStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    localStorage.clear();
    sessionStorage.clear();
    mocks.sessionMode = 'bearer';
    mocks.getCurrentUser.mockReset();
    mocks.getExtLinks.mockReset();
    mocks.getExtLinks.mockResolvedValue({});
    mocks.getGitHubUser.mockReset();
  });

  it('initialises with unauthenticated state', () => {
    const store = useAuthStore();
    expect(store.isAuthenticated).toBe(false);
    expect(store.token).toBeNull();
    expect(store.username).toBeNull();
    expect(store.name).toBeNull();
    expect(store.email).toBeNull();
    expect(store.loginMethod).toBeNull();
  });

  describe('setAuth', () => {
    it('sets authenticated state in the store', () => {
      const store = useAuthStore();
      store.setAuth('test-token', 'testuser');
      expect(store.isAuthenticated).toBe(true);
      expect(store.token).toBe('test-token');
      expect(store.username).toBe('testuser');
      expect(store.name).toBeNull();
      expect(store.email).toBeNull();
    });

    it('stores name and email when provided', () => {
      const store = useAuthStore();
      store.setAuth('test-token', 'testuser', 'Test User', 'test@example.com');
      expect(store.name).toBe('Test User');
      expect(store.email).toBe('test@example.com');
    });

    it('does not store a token when the session is kept in a cookie', () => {
      const store = useAuthStore();
      localStorage.setItem('auth_token', 'old-token');
      store.setAuth(null, 'testuser');
      expect(store.isAuthenticated).toBe(true);
      expect(store.token).toBeNull();
      expect(localStorage.getItem('auth_token')).toBeNull();
      expect(localStorage.getItem('username')).toBe('testuser');
    });

    it('persists auth token and username to localStorage', () => {
      const store = useAuthStore();
      store.setAuth('test-token', 'testuser');
      expect(localStorage.getItem('auth_token')).toBe('test-token');
      expect(localStorage.getItem('username')).toBe('testuser');
    });

    it('persists name and email to localStorage when provided', () => {
      const store = useAuthStore();
      store.setAuth('test-token', 'testuser', 'Test User', 'test@example.com');
      expect(localStorage.getItem('name')).toBe('Test User');
      expect(localStorage.getItem('email')).toBe('test@example.com');
    });

    it('removes name and email from localStorage when not provided', () => {
      const store = useAuthStore();
      localStorage.setItem('name', 'Old Name');
      localStorage.setItem('email', 'old@example.com');
      store.setAuth('test-token', 'testuser');
      expect(localStorage.getItem('name')).toBeNull();
      expect(localStorage.getItem('email')).toBeNull();
    });
  });

  describe('setLoginMethod', () => {
    it('sets login method to password', () => {
      const store = useAuthStore();
      store.setLoginMethod('password');
      expect(store.loginMethod).toBe('password');
      expect(localStorage.getItem('auth_method')).toBe('password');
    });

    it('sets login method to github', () => {
      const store = useAuthStore();
      store.setLoginMethod('github');
      expect(store.loginMethod).toBe('github');
      expect(localStorage.getItem('auth_method')).toBe('github');
    });
  });

  describe('clearAuth', () => {
    it('clears authenticated state from the store', () => {
      const store = useAuthStore();
      store.setAuth('test-token', 'testuser', 'Test User', 'test@example.com');
      store.setLoginMethod('github');
      store.clearAuth();
      expect(store.isAuthenticated).toBe(false);
      expect(store.token).toBeNull();
      expect(store.username).toBeNull();
      expect(store.name).toBeNull();
      expect(store.email).toBeNull();
      expect(store.loginMethod).toBeNull();
    });

    it('removes auth token, username, name and email from localStorage', () => {
      const store = useAuthStore();
      store.setAuth('test-token', 'testuser', 'Test User', 'test@example.com');
      store.clearAuth();
      expect(localStorage.getItem('auth_token')).toBeNull();
      expect(localStorage.getItem('username')).toBeNull();
      expect(localStorage.getItem('name')).toBeNull();
      expect(localStorage.getItem('email')).toBeNull();
      expect(localStorage.getItem('auth_method')).toBeNull();
    });
  });

  describe('initAuth', () => {
    it('restores authenticated state from localStorage', () => {
      localStorage.setItem('auth_token', 'stored-token');
      localStorage.setItem('username', 'storeduser');
      localStorage.setItem('name', 'Stored User');
      localStorage.setItem('email', 'stored@example.com');
      const store = useAuthStore();
      store.initAuth();
      expect(store.isAuthenticated).toBe(true);
      expect(store.token).toBe('stored-token');
      expect(store.username).toBe('storeduser');
      expect(store.name).toBe('Stored User');
      expect(store.email).toBe('stored@example.com');
      expect(store.loginMethod).toBeNull();
    });

    it('restores login method from localStorage', () => {
      localStorage.setItem('auth_token', 'stored-token');
      localStorage.setItem('username', 'storeduser');
      localStorage.setItem('auth_method', 'github');
      const store = useAuthStore();
      store.initAuth();
      expect(store.isAuthenticated).toBe(true);
      expect(store.loginMethod).toBe('github');
    });

    it('remains unauthenticated when localStorage has no stored credentials', () => {
      const store = useAuthStore();
      store.initAuth();
      expect(store.isAuthenticated).toBe(false);
      expect(store.token).toBeNull();
      expect(store.username).toBeNull();
    });

    it('clears authenticated state when localStorage credentials are removed (cross-tab logout)', () => {
      const store = useAuthStore();
      store.setAuth('test-token', 'testuser');
      // Simulate another tab clearing localStorage on logout.
      localStorage.removeItem('auth_token');
      localStorage.removeItem('username');
      store.initAuth();
      expect(store.isAuthenticated).toBe(false);
      expect(store.token).toBeNull();
      expect(store.username).toBeNull();
    });

    it('updates state when localStorage credentials change (cross-tab login)', () => {
      const store = useAuthStore();
      // Simulate another tab logging in and writing to localStorage.
      localStorage.setItem('auth_token', 'new-token');
      localStorage.setItem('username', 'newuser');
      store.initAuth();
      expect(store.isAuthenticated).toBe(true);
      expect(store.token).toBe('new-token');
      expect(store.username).toBe('newuser');
    });
  });

  describe('initAuth in cookie mode', () => {
    it('restores a session without a token', () => {
      mocks.sessionMode = 'cookie';
      localStorage.setItem('username', 'storeduser');
      const store = useAuthStore();
      store.initAuth();
      expect(store.isAuthenticated).toBe(true);
      expect(store.token).toBeNull();
    });

    it('does not restore a session without a token in bearer mode', () => {
      localStorage.setItem('username', 'storeduser');
      const store = useAuthStore();
      store.initAuth();
      expect(store.isAuthenticated).toBe(false);
    });
  });

  describe('syncSession', () => {
    it('does not call the backend in bearer mode without a token', async () => {
      const store = useAuthStore();
      await store.syncSession();
      expect(mocks.getCurrentUser).not.toHaveBeenCalled();
    });

    it('clears the session when the backend reports no current user', async () => {
      const store = useAuthStore();
      store.setAuth('expired-token', 'testuser');
      mocks.getCurrentUser.mockResolvedValue(null);

      await store.syncSession(true);

      expect(mocks.getCurrentUser).toHaveBeenCalledWith('expired-token', expect.any(AbortSignal));
      expect(store.isAuthenticated).toBe(false);
      expect(localStorage.getItem('auth_token')).toBeNull();
    });

    it('keeps the session and updates the username from the backend', async () => {
      const store = useAuthStore();
      store.setAuth('token', 'oldname');
      mocks.getCurrentUser.mockResolvedValue(currentUser('newname'));

      await store.syncSession(true);

      expect(store.isAuthenticated).toBe(true);
      expect(store.username).toBe('newname');
      expect(localStorage.getItem('username')).toBe('newname');
    });

    it('keeps the session when the backend cannot be reached', async () => {
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
      const store = useAuthStore();
      store.setAuth('token', 'testuser');
      mocks.getCurrentUser.mockRejectedValue(new Error('offline'));

      await store.syncSession(true);

      expect(store.isAuthenticated).toBe(true);
      consoleError.mockRestore();
    });

    it('ignores a check that finishes after the user has signed in again', async () => {
      const store = useAuthStore();
      store.setAuth('old-token', 'olduser');
      let resolveCheck: (user: null) => void = () => {};
      mocks.getCurrentUser.mockReturnValue(
        new Promise((resolve) => {
          resolveCheck = resolve;
        }),
      );

      const check = store.syncSession(true);
      // A new sign-in (e.g. the OAuth callback) completes while the old token is being checked.
      store.setAuth('new-token', 'newuser');
      resolveCheck(null);
      await check;

      expect(store.isAuthenticated).toBe(true);
      expect(store.token).toBe('new-token');
      expect(localStorage.getItem('auth_token')).toBe('new-token');
    });

    it('ignores a check that finishes after another tab has changed the session', async () => {
      const store = useAuthStore();
      store.setAuth('token', 'testuser');
      let resolveCheck: (user: ReturnType<typeof currentUser>) => void = () => {};
      mocks.getCurrentUser.mockReturnValue(
        new Promise((resolve) => {
          resolveCheck = resolve;
        }),
      );

      const check = store.syncSession(true);
      // Another tab logs out.
      localStorage.clear();
      store.initAuth();
      resolveCheck(currentUser('testuser'));
      await check;

      expect(store.isAuthenticated).toBe(false);
    });

    it('gives up after the timeout and keeps the stored state', async () => {
      vi.useFakeTimers();
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
      const store = useAuthStore();
      store.setAuth('token', 'testuser');
      // A stalled backend: the request only ends when it is aborted.
      mocks.getCurrentUser.mockImplementation(
        (_token: string | null, signal: AbortSignal) =>
          new Promise((_resolve, reject) => {
            signal.addEventListener('abort', () => reject(signal.reason));
          }),
      );

      const check = store.syncSession(true);
      await vi.advanceTimersByTimeAsync(SESSION_CHECK_TIMEOUT_MS);
      await check;

      expect(mocks.getCurrentUser.mock.calls[0]?.[1]?.aborted).toBe(true);
      expect(store.isAuthenticated).toBe(true);
      expect(consoleError).toHaveBeenCalled();
      consoleError.mockRestore();
      vi.useRealTimers();
    });

    it('restores a cookie session without a sign-in method when no OAuth sign-in is pending', async () => {
      mocks.sessionMode = 'cookie';
      const store = useAuthStore();
      mocks.getCurrentUser.mockResolvedValue(currentUser('user@example.com'));

      await store.syncSession();

      expect(store.isAuthenticated).toBe(true);
      expect(store.loginMethod).toBeNull();
    });

    it('does not use an expired OAuth request for the sign-in method', async () => {
      vi.useFakeTimers();
      mocks.sessionMode = 'cookie';
      storeOAuthState('state', 'github');
      vi.advanceTimersByTime(OAUTH_PENDING_REQUEST_TTL_MS + 1);
      const store = useAuthStore();
      mocks.getCurrentUser.mockResolvedValue(currentUser('user@example.com'));

      await store.syncSession();

      expect(store.isAuthenticated).toBe(true);
      expect(store.loginMethod).toBeNull();
      vi.useRealTimers();
    });

    it('restores a cookie session and the provider used to sign in', async () => {
      mocks.sessionMode = 'cookie';
      storeOAuthState('state', 'github');
      const store = useAuthStore();
      mocks.getCurrentUser.mockResolvedValue(currentUser('user@example.com'));

      await store.syncSession();

      expect(mocks.getCurrentUser).toHaveBeenCalledWith(null, expect.any(AbortSignal));
      expect(store.isAuthenticated).toBe(true);
      expect(store.username).toBe('user@example.com');
      expect(store.loginMethod).toBe('github');
    });

    it('shares one check between callers unless forced', async () => {
      mocks.sessionMode = 'cookie';
      const store = useAuthStore();
      mocks.getCurrentUser.mockResolvedValue(null);

      await Promise.all([store.syncSession(), store.syncSession(), store.syncSessionIfStale()]);
      expect(mocks.getCurrentUser).toHaveBeenCalledTimes(1);

      await store.syncSession(true);
      expect(mocks.getCurrentUser).toHaveBeenCalledTimes(2);
    });
  });

  describe('syncSessionIfStale', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('runs a check when none has run yet', async () => {
      const store = useAuthStore();
      store.setAuth('token', 'testuser');
      mocks.getCurrentUser.mockResolvedValue(currentUser('testuser'));

      await store.syncSessionIfStale();

      expect(mocks.getCurrentUser).toHaveBeenCalledTimes(1);
    });

    it('reuses a recent check', async () => {
      const store = useAuthStore();
      store.setAuth('token', 'testuser');
      mocks.getCurrentUser.mockResolvedValue(currentUser('testuser'));

      await store.syncSession();
      await vi.advanceTimersByTimeAsync(SESSION_RECHECK_INTERVAL_MS - 1000);
      await store.syncSessionIfStale();

      expect(mocks.getCurrentUser).toHaveBeenCalledTimes(1);
    });

    it('checks again once the last check is old, and clears an expired session', async () => {
      const store = useAuthStore();
      store.setAuth('token', 'testuser');
      mocks.getCurrentUser.mockResolvedValueOnce(currentUser('testuser'));

      await store.syncSession();
      // The session expires on the backend while the tab stays open.
      mocks.getCurrentUser.mockResolvedValueOnce(null);
      await vi.advanceTimersByTimeAsync(SESSION_RECHECK_INTERVAL_MS);
      await store.syncSessionIfStale();

      expect(mocks.getCurrentUser).toHaveBeenCalledTimes(2);
      expect(store.isAuthenticated).toBe(false);
    });

    it('accepts a custom maximum age', async () => {
      const store = useAuthStore();
      store.setAuth('token', 'testuser');
      mocks.getCurrentUser.mockResolvedValue(currentUser('testuser'));

      await store.syncSession();
      await vi.advanceTimersByTimeAsync(1000);
      await store.syncSessionIfStale(500);

      expect(mocks.getCurrentUser).toHaveBeenCalledTimes(2);
    });
  });

  describe('linked GitHub account', () => {
    it('loads the linked account, its avatar and its profile', async () => {
      const store = useAuthStore();
      store.setAuth('token', 'user@example.com');
      mocks.getExtLinks.mockResolvedValue({ [GITHUB_ISSUER]: ['583231'] });
      mocks.getGitHubUser.mockResolvedValue({ login: 'octocat', name: 'The Octocat' });

      await store.refreshLinkedAccounts();

      expect(mocks.getExtLinks).toHaveBeenCalledWith('token');
      expect(mocks.getGitHubUser).toHaveBeenCalledWith('583231');
      expect(store.githubUserId).toBe('583231');
      expect(store.githubLogin).toBe('octocat');
      expect(store.name).toBe('The Octocat');
      expect(store.avatarUrl).toBe('https://avatars.githubusercontent.com/u/583231');
      expect(localStorage.getItem('github_user_id')).toBe('583231');
      expect(localStorage.getItem('github_login')).toBe('octocat');
      expect(localStorage.getItem('avatar_url')).toBe(
        'https://avatars.githubusercontent.com/u/583231',
      );
    });

    it('does not call GitHub again when the linked account is already known', async () => {
      const store = useAuthStore();
      store.setAuth('token', 'user@example.com');
      mocks.getExtLinks.mockResolvedValue({ [GITHUB_ISSUER]: ['583231'] });
      mocks.getGitHubUser.mockResolvedValue({ login: 'octocat', name: null });

      await store.refreshLinkedAccounts();
      await store.refreshLinkedAccounts();

      expect(mocks.getExtLinks).toHaveBeenCalledTimes(2);
      expect(mocks.getGitHubUser).toHaveBeenCalledTimes(1);
    });

    it('still shows the avatar when the GitHub profile cannot be loaded', async () => {
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
      const store = useAuthStore();
      store.setAuth('token', 'user@example.com');
      mocks.getExtLinks.mockResolvedValue({ [GITHUB_ISSUER]: ['583231'] });
      mocks.getGitHubUser.mockRejectedValue(new Error('rate limited'));

      await store.refreshLinkedAccounts();

      expect(store.githubUserId).toBe('583231');
      expect(store.githubLogin).toBeNull();
      expect(store.avatarUrl).toBe('https://avatars.githubusercontent.com/u/583231');
      consoleError.mockRestore();
    });

    it('removes the GitHub account when it is no longer linked', async () => {
      const store = useAuthStore();
      store.setAuth('token', 'user@example.com');
      store.setGitHubAccount({ id: '583231', login: 'octocat', name: 'The Octocat' });
      mocks.getExtLinks.mockResolvedValue({});

      await store.refreshLinkedAccounts();

      expect(store.githubUserId).toBeNull();
      expect(store.avatarUrl).toBeNull();
      expect(store.name).toBeNull();
      expect(localStorage.getItem('github_user_id')).toBeNull();
    });

    it('ignores the result if the user signed out meanwhile', async () => {
      const store = useAuthStore();
      store.setAuth('token', 'user@example.com');
      let resolveLinks: (links: Record<string, string[]>) => void = () => {};
      mocks.getExtLinks.mockReturnValue(
        new Promise((resolve) => {
          resolveLinks = resolve;
        }),
      );

      const refresh = store.refreshLinkedAccounts();
      store.clearAuth();
      resolveLinks({ [GITHUB_ISSUER]: ['583231'] });
      await refresh;

      expect(store.githubUserId).toBeNull();
      expect(mocks.getGitHubUser).not.toHaveBeenCalled();
    });

    it('does nothing when signed out', async () => {
      const store = useAuthStore();
      await store.refreshLinkedAccounts();
      expect(mocks.getExtLinks).not.toHaveBeenCalled();
    });

    it('is refreshed after a successful session check', async () => {
      const store = useAuthStore();
      store.setAuth('token', 'user@example.com');
      mocks.getCurrentUser.mockResolvedValue(currentUser('user@example.com'));

      await store.syncSession(true);
      await vi.waitFor(() => expect(mocks.getExtLinks).toHaveBeenCalled());
    });

    it('is restored from localStorage and cleared on sign-out', () => {
      localStorage.setItem('auth_token', 'token');
      localStorage.setItem('username', 'user@example.com');
      localStorage.setItem('github_user_id', '583231');
      localStorage.setItem('github_login', 'octocat');
      const store = useAuthStore();

      store.initAuth();
      expect(store.githubUserId).toBe('583231');
      expect(store.githubLogin).toBe('octocat');

      store.clearAuth();
      expect(store.githubUserId).toBeNull();
      expect(localStorage.getItem('github_user_id')).toBeNull();
      expect(localStorage.getItem('github_login')).toBeNull();
    });

    it('is reset by a new sign-in', () => {
      const store = useAuthStore();
      store.setAuth('token', 'first@example.com');
      store.setGitHubAccount({ id: '1', login: 'first', name: null });

      store.setAuth('token-2', 'second@example.com');

      expect(store.githubUserId).toBeNull();
      expect(localStorage.getItem('github_user_id')).toBeNull();
    });
  });

  describe('display fields', () => {
    it('shows the GitHub username and the login email for a GitHub user', () => {
      const store = useAuthStore();
      store.setAuth('token', 'user@example.com');
      store.setLoginMethod('github');
      expect(store.displayUsername).toBe('user@example.com');
      expect(store.displayEmail).toBe('user@example.com');

      store.setGitHubAccount({ id: '583231', login: 'octocat', name: null });
      expect(store.displayUsername).toBe('octocat');
      expect(store.username).toBe('user@example.com');
    });

    it('shows the PMR username and no email for a password user', () => {
      const store = useAuthStore();
      store.setAuth('token', 'user@example.com');
      store.setLoginMethod('password');
      store.setGitHubAccount({ id: '583231', login: 'octocat', name: null });

      expect(store.displayUsername).toBe('user@example.com');
      expect(store.displayEmail).toBeNull();
    });

    it('prefers a stored email address', () => {
      const store = useAuthStore();
      store.setAuth('token', 'user@example.com', null, 'other@example.com');
      store.setLoginMethod('github');
      expect(store.displayEmail).toBe('other@example.com');
    });
  });
});
