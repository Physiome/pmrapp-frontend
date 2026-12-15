import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import {
  AUTH_SESSION_MODE,
  OAUTH_PROVIDERS,
  SESSION_CHECK_TIMEOUT_MS,
  SESSION_RECHECK_INTERVAL_MS,
} from '@/constants/auth';
import { getAuthService, getGitHubService } from '@/services';
import type { GitHubAccount, LoginMethod } from '@/types/auth';
import { getGitHubAvatarUrl } from '@/utils/auth';

export const useAuthStore = defineStore('auth', () => {
  const token = ref<string | null>(null);
  const username = ref<string | null>(null);
  const name = ref<string | null>(null);
  const email = ref<string | null>(null);
  const avatarUrl = ref<string | null>(null);
  const isAuthenticated = ref(false);
  const loginMethod = ref<LoginMethod | null>(null);
  // The linked GitHub account, for any login method (a password account can be linked too).
  const githubUserId = ref<string | null>(null);
  const githubLogin = ref<string | null>(null);

  /**
   * The username to show: the GitHub username for users signed in with GitHub (once loaded),
   * otherwise the PMR login name. `username` stays the PMR login name, as the backend reports it.
   */
  const displayUsername = computed(() =>
    loginMethod.value === 'github' && githubLogin.value ? githubLogin.value : username.value,
  );

  /**
   * The email address to show. Users created through GitHub have their primary email address as
   * their PMR login name, so it is used when no email address is stored.
   */
  const displayEmail = computed(() => {
    if (email.value) return email.value;
    return loginMethod.value === 'github' && username.value?.includes('@') ? username.value : null;
  });

  // The in-flight or finished check of the session against the backend.
  let sessionCheck: Promise<void> | null = null;
  // When the latest session check started (milliseconds since the epoch).
  let lastSessionCheckAt = 0;
  // Increases whenever the user signs in or out,
  // so that a session check that started before can tell its result is out of date.
  let authVersion = 0;

  /**
   * Stores the signed-in user.
   * `authToken` is `null` when the session is kept in a cookie (`cookie` mode).
   */
  function setAuth(
    authToken: string | null,
    user: string,
    fullName?: string | null,
    userEmail?: string | null,
    avatarUrlParam?: string | null,
  ) {
    token.value = authToken;
    username.value = user;
    name.value = fullName ?? null;
    email.value = userEmail ?? null;
    avatarUrl.value = avatarUrlParam ?? null;
    githubUserId.value = null;
    githubLogin.value = null;
    isAuthenticated.value = true;
    authVersion++;

    // TEMPORARY: Using localStorage for token persistence
    // so that the login state is shared across all tabs in the same browser.
    // This is not the most secure approach as it's still vulnerable to XSS attacks.
    // This can be HttpOnly cookies or other secure storage mechanisms in the future.
    if (authToken) localStorage.setItem('auth_token', authToken);
    else localStorage.removeItem('auth_token');
    localStorage.setItem('username', user);
    if (fullName) localStorage.setItem('name', fullName);
    else localStorage.removeItem('name');
    if (userEmail) localStorage.setItem('email', userEmail);
    else localStorage.removeItem('email');
    if (avatarUrlParam) localStorage.setItem('avatar_url', avatarUrlParam);
    else localStorage.removeItem('avatar_url');
    localStorage.removeItem('github_user_id');
    localStorage.removeItem('github_login');
  }

  /**
   * Stores the linked GitHub account and shows its avatar and display name, or removes them when
   * `account` is `null` (no account linked).
   */
  function setGitHubAccount(account: GitHubAccount | null) {
    githubUserId.value = account?.id ?? null;
    githubLogin.value = account?.login ?? null;
    name.value = account?.name ?? null;
    avatarUrl.value = account ? getGitHubAvatarUrl(account.id) : null;

    const values: Record<string, string | null> = {
      github_user_id: githubUserId.value,
      github_login: githubLogin.value,
      name: name.value,
      avatar_url: avatarUrl.value,
    };
    for (const [key, value] of Object.entries(values)) {
      if (value) localStorage.setItem(key, value);
      else localStorage.removeItem(key);
    }
  }

  function setLoginMethod(method: LoginMethod) {
    loginMethod.value = method;
    localStorage.setItem('auth_method', method);
  }

  function clearAuth() {
    token.value = null;
    username.value = null;
    name.value = null;
    email.value = null;
    avatarUrl.value = null;
    githubUserId.value = null;
    githubLogin.value = null;
    isAuthenticated.value = false;
    loginMethod.value = null;
    authVersion++;

    // Clear authentication data from localStorage.
    localStorage.removeItem('auth_token');
    localStorage.removeItem('username');
    localStorage.removeItem('name');
    localStorage.removeItem('email');
    localStorage.removeItem('avatar_url');
    localStorage.removeItem('auth_method');
    localStorage.removeItem('github_user_id');
    localStorage.removeItem('github_login');
  }

  function initAuth() {
    authVersion++;
    const storedToken = localStorage.getItem('auth_token');
    const storedUsername = localStorage.getItem('username');
    // In cookie mode, a session may have no token (e.g. one started on the backend's own pages);
    // the cookie is checked by syncSession().
    const hasSession = Boolean(storedToken) || AUTH_SESSION_MODE === 'cookie';

    if (storedUsername && hasSession) {
      token.value = storedToken;
      username.value = storedUsername;
      name.value = localStorage.getItem('name');
      email.value = localStorage.getItem('email');
      avatarUrl.value = localStorage.getItem('avatar_url');
      loginMethod.value = localStorage.getItem('auth_method') as LoginMethod | null;
      githubUserId.value = localStorage.getItem('github_user_id');
      githubLogin.value = localStorage.getItem('github_login');
      isAuthenticated.value = true;
    } else {
      token.value = null;
      username.value = null;
      name.value = null;
      email.value = null;
      avatarUrl.value = null;
      loginMethod.value = null;
      githubUserId.value = null;
      githubLogin.value = null;
      isAuthenticated.value = false;
    }
  }

  /**
   * Loads the GitHub account linked to the signed-in user and shows its avatar, username and
   * display name. GitHub's public API is only called when the linked account changes or its
   * username is not known yet, as it is rate-limited. Failures keep the current state.
   */
  async function refreshLinkedAccounts() {
    if (!isAuthenticated.value) return;
    const checkedVersion = authVersion;

    try {
      const links = await getAuthService().getExtLinks(token.value);
      if (authVersion !== checkedVersion) return;

      const linkedId = links[OAUTH_PROVIDERS.github.issuer]?.[0] ?? null;
      if (!linkedId) {
        if (githubUserId.value) setGitHubAccount(null);
        return;
      }
      if (linkedId === githubUserId.value && githubLogin.value) return;

      let profile: { login: string | null; name: string | null } = { login: null, name: null };
      try {
        profile = await getGitHubService().getUser(linkedId);
      } catch (error) {
        // Still show the avatar, which only needs the ID.
        console.error('Failed to load the GitHub profile.', error);
      }
      if (authVersion !== checkedVersion) return;

      setGitHubAccount({ id: linkedId, ...profile });
    } catch (error) {
      console.error('Failed to load the linked accounts.', error);
    }
  }

  async function checkSession() {
    // In bearer mode there is nothing to check without a token.
    if (AUTH_SESSION_MODE === 'bearer' && !token.value) {
      return;
    }

    const checkedVersion = authVersion;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), SESSION_CHECK_TIMEOUT_MS);

    try {
      const user = await getAuthService().getCurrentUser(token.value, controller.signal);

      // Ignore the result if the user signed in or out while the check was running
      // (e.g. the OAuth callback or a password login finished first):
      // it is about the old session.
      if (authVersion !== checkedVersion) {
        return;
      }

      if (!user) {
        // The session has expired or was signed out elsewhere.
        if (isAuthenticated.value) clearAuth();
        return;
      }

      if (!isAuthenticated.value) {
        // Cookie mode: the browser has a session cookie that the app did not know about.
        // The sign-in method is unknown, as the app's own sign-ins always return a token.
        setAuth(null, user.name);
      } else if (user.name !== username.value) {
        username.value = user.name;
        localStorage.setItem('username', user.name);
      }

      // Not awaited, so that the router does not wait for GitHub.
      void refreshLinkedAccounts();
    } catch (error) {
      // Keep the stored state if the backend cannot be reached,
      // fails or is too slow; it is checked again on reload.
      console.error('Failed to check the session.', error);
    } finally {
      clearTimeout(timeout);
    }
  }

  /**
   * Checks the stored session against the backend's current user and updates the state: clears
   * it if the session has expired, or restores it from the session cookie in `cookie` mode.
   * Repeated calls share the same check unless `force` is set.
   */
  function syncSession(force = false): Promise<void> {
    if (!sessionCheck || force) {
      lastSessionCheckAt = Date.now();
      sessionCheck = checkSession();
    }
    return sessionCheck;
  }

  /**
   * Repeats the session check if the latest one started more than `maxAgeMs` ago (or none has
   * run), so that a session that expired while the tab was open is noticed. Otherwise returns
   * the latest check, which may still be running.
   */
  function syncSessionIfStale(maxAgeMs = SESSION_RECHECK_INTERVAL_MS): Promise<void> {
    if (sessionCheck && Date.now() - lastSessionCheckAt < maxAgeMs) {
      return sessionCheck;
    }
    return syncSession(true);
  }

  return {
    token,
    username,
    name,
    email,
    avatarUrl,
    isAuthenticated,
    loginMethod,
    githubUserId,
    githubLogin,
    displayUsername,
    displayEmail,
    setAuth,
    setLoginMethod,
    setGitHubAccount,
    refreshLinkedAccounts,
    clearAuth,
    initAuth,
    syncSession,
    syncSessionIfStale,
  };
});
