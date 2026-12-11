import { defineStore } from 'pinia';
import { ref } from 'vue';
import {
  AUTH_SESSION_MODE,
  SESSION_CHECK_TIMEOUT_MS,
  SESSION_RECHECK_INTERVAL_MS,
} from '@/constants/auth';
import { getAuthService } from '@/services';
import type { LoginMethod } from '@/types/auth';
import { consumePendingOAuthProvider } from '@/utils/auth';

export const useAuthStore = defineStore('auth', () => {
  const token = ref<string | null>(null);
  const username = ref<string | null>(null);
  const name = ref<string | null>(null);
  const email = ref<string | null>(null);
  const avatarUrl = ref<string | null>(null);
  const isAuthenticated = ref(false);
  const loginMethod = ref<LoginMethod | null>(null);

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
  }

  function initAuth() {
    authVersion++;
    const storedToken = localStorage.getItem('auth_token');
    const storedUsername = localStorage.getItem('username');
    // In cookie mode, a GitHub session has no token; the cookie is checked by syncSession().
    const hasSession = Boolean(storedToken) || AUTH_SESSION_MODE === 'cookie';

    if (storedUsername && hasSession) {
      token.value = storedToken;
      username.value = storedUsername;
      name.value = localStorage.getItem('name');
      email.value = localStorage.getItem('email');
      avatarUrl.value = localStorage.getItem('avatar_url');
      loginMethod.value = localStorage.getItem('auth_method') as LoginMethod | null;
      isAuthenticated.value = true;
    } else {
      token.value = null;
      username.value = null;
      name.value = null;
      email.value = null;
      avatarUrl.value = null;
      loginMethod.value = null;
      isAuthenticated.value = false;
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
        // Cookie mode: the backend has just completed an OAuth sign-in and redirected here.
        setAuth(null, user.name);
        const provider = consumePendingOAuthProvider();
        if (provider) setLoginMethod(provider);
      } else if (user.name !== username.value) {
        username.value = user.name;
        localStorage.setItem('username', user.name);
      }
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
    setAuth,
    setLoginMethod,
    clearAuth,
    initAuth,
    syncSession,
    syncSessionIfStale,
  };
});
