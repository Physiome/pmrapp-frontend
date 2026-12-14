<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import ActionButton from '@/components/atoms/ActionButton.vue';
import GitHubIcon from '@/components/icons/GitHubIcon.vue';
import LoadingIcon from '@/components/icons/LoadingIcon.vue';
import {
  AUTH_SESSION_MODE,
  BACKEND_OAUTH_CALLBACK_PATH,
  OAUTH_CALLBACK_PATH,
  OAUTH_ERROR_MESSAGES,
  OAUTH_PROVIDERS,
} from '@/constants/auth';
import { getAuthService } from '@/services';
import type { OAuthProviderId } from '@/types/auth';
import {
  buildOAuthAuthoriseUrl,
  clearPendingOAuthRequest,
  generateOAuthState,
  joinUrl,
  storeOAuthState,
} from '@/utils/auth';
import { getUserFacingMessage } from '@/utils/userFacingError';

const PROVIDER: OAuthProviderId = 'github';
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL;
const APP_BASE_URL = import.meta.env.BASE_URL;

const authService = getAuthService();
const emit = defineEmits<{
  error: [message: string];
  busyChange: [isBusy: boolean];
}>();

const isRedirecting = ref(false);

watch(
  isRedirecting,
  (busyState) => {
    emit('busyChange', busyState);
  },
  { immediate: true },
);

// Reset the button and discard the abandoned request when the user comes back from GitHub
// with the browser's Back button and the page is restored from the back/forward cache.
const handlePageShow = (event: PageTransitionEvent) => {
  if (event.persisted) {
    isRedirecting.value = false;
    clearPendingOAuthRequest();
  }
};

onMounted(() => {
  // Being on the login page means no OAuth sign-in is completing,
  // so discard any request the user abandoned (e.g. by going back from GitHub).
  // Otherwise, in cookie mode, a session from another sign-in
  // could later be labelled as a GitHub login.
  clearPendingOAuthRequest();
  window.addEventListener('pageshow', handlePageShow);
});

onBeforeUnmount(() => {
  window.removeEventListener('pageshow', handlePageShow);
});

/**
 * Sends the browser to GitHub to authorise the app.
 * - Bearer mode: GitHub redirects back to the app's OAuth callback page, which checks the state
 *   and exchanges the code for a bearer token.
 * - Cookie mode: GitHub redirects back to the backend, which sets the session cookie
 *   and then redirects to the site root.
 */
const handleGitHubLoginClick = async () => {
  isRedirecting.value = true;

  try {
    const { client_id, target } = await authService.getOAuthProviderConfig(PROVIDER);
    const state = generateOAuthState();
    // In cookie mode the state is not sent (the backend does not check it),
    // but the pending request is still stored
    // so the app knows which provider was used once it is signed in.
    storeOAuthState(state, PROVIDER);

    const isBearerMode = AUTH_SESSION_MODE === 'bearer';
    window.location.href = buildOAuthAuthoriseUrl({
      target,
      clientId: client_id,
      redirectUri: isBearerMode
        ? joinUrl(APP_BASE_URL, OAUTH_CALLBACK_PATH)
        : joinUrl(API_BASE_URL, BACKEND_OAUTH_CALLBACK_PATH),
      state: isBearerMode ? state : undefined,
    });
  } catch (err) {
    const label = OAUTH_PROVIDERS[PROVIDER].label;
    emit('error', getUserFacingMessage(err, OAUTH_ERROR_MESSAGES.providerUnavailable(label)));
    isRedirecting.value = false;
  }
};
</script>

<template>
  <ActionButton
    type="button"
    variant="secondary"
    size="lg"
    :disabled="isRedirecting"
    class="w-full"
    content-section="login_page"
    custom-classes="!border-gray-300 dark:!border-gray-600 !text-foreground hover:!text-foreground"
    @click="handleGitHubLoginClick"
  >
    <LoadingIcon v-if="isRedirecting" class="w-5 h-5" />
    <GitHubIcon v-else class="w-5 h-5" />
    {{ isRedirecting ? 'Redirecting to GitHub...' : 'Continue with GitHub' }}
  </ActionButton>
</template>
