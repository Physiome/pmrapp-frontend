<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import ActionButton from '@/components/atoms/ActionButton.vue';
import CloseButton from '@/components/atoms/CloseButton.vue';
import GitHubLogin from '@/components/molecules/GitHubLogin.vue';
import { LOGIN_ERROR_MESSAGES, PASSWORD_LOGIN_ENABLED } from '@/constants/auth';
import { getAuthService } from '@/services';
import { useAuthStore } from '@/stores/auth';
import { getUserFacingMessage } from '@/utils/userFacingError';

const router = useRouter();
const authStore = useAuthStore();
const username = ref('');
const usernameInput = ref<HTMLInputElement | null>(null);
const password = ref('');
const error = ref<string | null>(null);
const isLoading = ref(false);
const isGitHubLoading = ref(false);
const ERROR_AUTO_HIDE_MS = 5000;
let errorTimer: ReturnType<typeof setTimeout> | null = null;

const authService = getAuthService();

const clearErrorTimer = () => {
  if (!errorTimer) {
    return;
  }

  clearTimeout(errorTimer);
  errorTimer = null;
};

const focusUsernameInput = () => {
  usernameInput.value?.focus();
};

watch(error, (newError) => {
  clearErrorTimer();

  if (!newError) {
    return;
  }

  errorTimer = setTimeout(() => {
    error.value = null;
    errorTimer = null;
  }, ERROR_AUTO_HIDE_MS);
});

onBeforeUnmount(() => {
  clearErrorTimer();
});

const handleSubmit = async () => {
  if (isGitHubLoading.value) {
    return;
  }

  error.value = null;

  if (!username.value || !password.value) {
    error.value = 'Please enter both username and password';
    focusUsernameInput();
    return;
  }

  isLoading.value = true;

  try {
    const token = await authService.login({
      login: username.value,
      password: password.value,
    });

    // Store auth state.
    authStore.setAuth(token, username.value);
    authStore.setLoginMethod('password');
    // A password account may also have a GitHub account linked: load its avatar and name.
    void authStore.refreshLinkedAccounts();

    // Redirect to profile page.
    router.push('/profile');
  } catch (err) {
    error.value = getUserFacingMessage(err, LOGIN_ERROR_MESSAGES.generic);
    focusUsernameInput();
  } finally {
    isLoading.value = false;
  }
};
</script>

<template>
  <!-- Error message -->
  <div
    class="error-box flex items-center max-w-md mx-auto mb-4 transition-all"
    :class="
      error
        ? 'visible opacity-100 translate-y-0 pointer-events-auto'
        : 'invisible opacity-0 translate-y-[100%] pointer-events-none'
    "
  >
    <p class="text-sm">{{ error }}</p>
    <CloseButton @click="error = null" class="ml-auto" aria-label="Close error message" />
  </div>

  <div class="max-w-md mx-auto box relative">
    <!-- Show GitHub login description if the username/password form is not enabled -->
    <p
      class="text-center text-gray-600 dark:text-gray-400 mb-5 md:px-4"
      v-if="!PASSWORD_LOGIN_ENABLED"
    >
      Sign in to the Physiome Model Repository with your GitHub account.
    </p>

    <GitHubLogin @error="error = $event" @busy-change="isGitHubLoading = $event" />

    <!-- The username/password form is hidden while PASSWORD_LOGIN_ENABLED is false. -->
    <template v-if="PASSWORD_LOGIN_ENABLED">
      <div class="auth-divider text-gray-600 dark:text-gray-400 my-6">
        or sign in with a PMR account
      </div>

      <form @submit.prevent="handleSubmit" class="space-y-4">
        <!-- Username field -->
        <div>
          <label for="username" class="label-field block mb-2"> Username </label>
          <input
            ref="usernameInput"
            id="username"
            v-model="username"
            type="text"
            autocomplete="username"
            required
            :disabled="isGitHubLoading"
            class="input-field w-full"
            placeholder="Enter your username"
          />
        </div>

        <!-- Password field -->
        <div>
          <label for="password" class="label-field block mb-2"> Password </label>
          <input
            id="password"
            v-model="password"
            type="password"
            autocomplete="current-password"
            required
            :disabled="isGitHubLoading"
            class="input-field w-full"
            placeholder="Enter your password"
          />
        </div>

        <!-- Submit button -->
        <ActionButton
          type="submit"
          variant="primary"
          size="lg"
          :disabled="isLoading || isGitHubLoading"
          class="w-full"
          content-section="login_page"
        >
          {{ isLoading ? 'Logging in...' : 'Login' }}
        </ActionButton>
      </form>
    </template>
  </div>
</template>

<style scoped>
@import "@/assets/label.css";
@import "@/assets/input.css";
@import "@/assets/box.css";
@import "@/assets/error-box.css";

.auth-divider {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  font-size: 0.875rem;

  &::before,
  &::after {
    content: "";
    flex: 1;
    height: 1px;
    background-color: currentColor;
    opacity: 0.35;
  }
}
</style>
