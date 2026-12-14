<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import ActionButton from '@/components/atoms/ActionButton.vue';
import LoadingIcon from '@/components/icons/LoadingIcon.vue';
import { OAUTH_ERROR_MESSAGES, OAUTH_PROVIDERS } from '@/constants/auth';
import { getAuthService } from '@/services';
import { useAuthStore } from '@/stores/auth';
import type { OAuthProviderId } from '@/types/auth';
import { getOAuthProviderByIssuer, validateOAuthState } from '@/utils/auth';
import { getUserFacingMessage } from '@/utils/userFacingError';

const router = useRouter();
const authStore = useAuthStore();
const authService = getAuthService();

const provider = ref<OAuthProviderId | null>(null);
const error = ref<string | null>(null);
const providerLabel = computed(() =>
  provider.value ? OAUTH_PROVIDERS[provider.value].label : 'your account',
);

/**
 * Maps an `error` code from the provider's redirect to a fixed message.
 * The provider's own text (`error_description`) is only logged, never shown:
 * it comes from the URL, so showing it would let anyone put their own message
 * on the page with a crafted link.
 * Codes: https://docs.github.com/en/apps/oauth-apps/maintaining-oauth-apps/troubleshooting-authorization-request-errors
 */
const getOAuthErrorMessage = (
  providerId: OAuthProviderId,
  errorCode: string,
  errorDescription: string | null,
): string => {
  console.error(`OAuth error from ${providerId}: ${errorCode}`, errorDescription ?? '');

  const { label } = OAUTH_PROVIDERS[providerId];
  switch (errorCode) {
    case 'access_denied':
      return OAUTH_ERROR_MESSAGES.cancelled(label);
    // Problems with the app's configuration, which the user cannot fix.
    case 'application_suspended':
    case 'redirect_uri_mismatch':
      return OAUTH_ERROR_MESSAGES.providerUnavailable(label);
    default:
      return OAUTH_ERROR_MESSAGES.generic(label);
  }
};

/**
 * Completes the OAuth2 sign-in after the provider redirects back with `code`, `state` and `iss`
 * (bearer mode). The state is checked against the one stored before the redirect, and `iss` must
 * match the issuer of the provider the request was sent to.
 */
const completeSignIn = async (params: URLSearchParams): Promise<string | null> => {
  // Always consume the stored state, so that it cannot be reused.
  const expectedProvider = validateOAuthState(params.get('state'));

  // Without a valid state, the request did not come from a sign-in started here (e.g. a crafted
  // link), so nothing from the URL is shown.
  if (!expectedProvider) {
    return OAUTH_ERROR_MESSAGES.stateVerification;
  }
  provider.value = expectedProvider;

  // Explicit error from the provider (e.g. the user denied access).
  const oauthError = params.get('error');
  if (oauthError) {
    return getOAuthErrorMessage(expectedProvider, oauthError, params.get('error_description'));
  }

  const code = params.get('code');
  if (!code) {
    return OAUTH_ERROR_MESSAGES.missingCode;
  }

  // URLSearchParams has already decoded `iss` (e.g. `https%3A%2F%2Fgithub.com%2Flogin%2Foauth`).
  const iss = params.get('iss');
  if (!iss || getOAuthProviderByIssuer(iss) !== expectedProvider) {
    return OAUTH_ERROR_MESSAGES.issuerMismatch;
  }

  try {
    const token = await authService.loginWithOAuth(code, iss, expectedProvider);
    const user = await authService.getCurrentUser(token);
    if (!user) {
      return OAUTH_ERROR_MESSAGES.generic(OAUTH_PROVIDERS[expectedProvider].label);
    }

    authStore.setAuth(token, user.name);
    authStore.setLoginMethod(expectedProvider);
    // Load the linked account's avatar and name in the background.
    void authStore.refreshLinkedAccounts();
    return null;
  } catch (err) {
    return getUserFacingMessage(
      err,
      OAUTH_ERROR_MESSAGES.generic(OAUTH_PROVIDERS[expectedProvider].label),
    );
  }
};

onMounted(async () => {
  const params = new URLSearchParams(window.location.search);
  // Remove the code and state from the address bar and the browser history.
  window.history.replaceState(window.history.state, document.title, window.location.pathname);

  const errorMessage = await completeSignIn(params);
  if (errorMessage) {
    error.value = errorMessage;
    return;
  }

  router.replace('/profile');
});
</script>

<template>
  <div class="max-w-md mx-auto box" aria-live="polite">
    <div v-if="error" class="flex flex-col items-center gap-6 text-center">
      <p class="error-box w-full text-sm" role="alert">{{ error }}</p>
      <ActionButton to="/login" variant="primary" size="md" content-section="oauth_callback">
        Back to login
      </ActionButton>
    </div>

    <div v-else class="flex flex-col items-center justify-center py-6 text-center">
      <LoadingIcon class="mb-6 h-12 w-12" />
      <p class="text-base font-medium text-gray-900 dark:text-gray-100">
        Signing in with {{ providerLabel }}...
      </p>
      <p class="mt-4 text-sm text-gray-600 dark:text-gray-400">
        This may take a few seconds. After sign-in, you will be taken to the profile page
        automatically.
      </p>
    </div>
  </div>
</template>

<style scoped>
@import "@/assets/box.css";
@import "@/assets/error-box.css";
</style>
