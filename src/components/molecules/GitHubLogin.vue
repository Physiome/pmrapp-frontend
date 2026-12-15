<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import ActionButton from '@/components/atoms/ActionButton.vue';
import GitHubIcon from '@/components/icons/GitHubIcon.vue';
import LoadingIcon from '@/components/icons/LoadingIcon.vue';
import { OAUTH_CALLBACK_PATH, OAUTH_ERROR_MESSAGES, OAUTH_PROVIDERS } from '@/constants/auth';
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
  clearPendingOAuthRequest();
  window.addEventListener('pageshow', handlePageShow);
});

onBeforeUnmount(() => {
  window.removeEventListener('pageshow', handlePageShow);
});

/**
 * Sends the browser to GitHub to authorise the app. GitHub redirects back to the app's OAuth
 * callback page, which checks the state and exchanges the code for a bearer token.
 * This is the same in both session modes: the backend's own callback (`/login/oauth`) does not
 * check the state, so using it would allow login CSRF (signing a user in to someone else's
 * account with a forwarded callback link).
 */
const handleGitHubLoginClick = async () => {
  isRedirecting.value = true;

  try {
    const { client_id, target } = await authService.getOAuthProviderConfig(PROVIDER);
    const state = generateOAuthState();
    storeOAuthState(state, PROVIDER);

    window.location.href = buildOAuthAuthoriseUrl({
      target,
      clientId: client_id,
      redirectUri: joinUrl(APP_BASE_URL, OAUTH_CALLBACK_PATH),
      state,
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
