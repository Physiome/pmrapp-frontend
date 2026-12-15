import { createPinia } from 'pinia';
import { createApp } from 'vue';
import { createGtag } from 'vue-gtag';
import './assets/main.css';

import App from './App.vue';
import { AUTH_STORAGE_KEYS, LOGIN_DISABLED } from './constants/auth';
import router from './router';
import { useAuthStore } from './stores/auth';

const GA_MEASUREMENT_ID = import.meta.env.VITE_GA_MEASUREMENT_ID;
const isCypress = typeof window !== 'undefined' && 'Cypress' in window;

const app = createApp(App);
const pinia = createPinia();

app.use(pinia);
app.use(router);

if (GA_MEASUREMENT_ID && !isCypress) {
  const gtag = createGtag({
    tagId: GA_MEASUREMENT_ID,
    pageTracker: {
      router,
    },
  });
  app.use(gtag);
}

// Initialise authentication state from local storage.
const authStore = useAuthStore();

// When login is disabled, any previously stored authentication data is stale
// and should be removed so that it is not left behind in storage.
if (LOGIN_DISABLED) {
  authStore.clearAuth();
} else {
  authStore.initAuth();
  // Check the stored session against the backend: this clears an expired session, and in cookie
  // mode restores the session set by the backend's OAuth callback.
  void authStore.syncSession();
}

// Synchronises authentication state across browser tabs.
// When another tab logs in or out, localStorage updates and triggers the storage event in all other tabs.
// Listens for changes to any auth key, including the GitHub profile that is stored after the
// sign-in completes, and debounces reinitialisation so that initAuth() executes only once when
// several keys are set together.
// This listener persists for the application's lifetime and requires no explicit cleanup.
const authStorageKeys = new Set<string>(AUTH_STORAGE_KEYS);
let authStorageSyncTimeout: number | undefined;

window.addEventListener('storage', (event) => {
  if (event.key !== null && authStorageKeys.has(event.key)) {
    if (authStorageSyncTimeout !== undefined) {
      clearTimeout(authStorageSyncTimeout);
    }
    authStorageSyncTimeout = window.setTimeout(() => {
      authStore.initAuth();
    }, 50);
  }
});

// Re-checks the session when the user returns to the tab,
// so that a session that expired while the tab was in the background is noticed.
// Checks at most once every few minutes.
// This listener persists for the application's lifetime and requires no explicit cleanup.
if (!LOGIN_DISABLED) {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      void authStore.syncSessionIfStale();
    }
  });
}

app.mount('#app');
