<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import ActionButton from '@/components/atoms/ActionButton.vue';
import ConfirmDialog from '@/components/atoms/ConfirmDialog.vue';
import GitHubIcon from '@/components/icons/GitHubIcon.vue';
import LogoutIcon from '@/components/icons/LogoutIcon.vue';
import UserIcon from '@/components/icons/UserIcon.vue';
import {
  GITHUB_APP_AUTHORISATIONS_URL,
  LOGOUT_ERROR_MESSAGES,
  OAUTH_ERROR_MESSAGES,
  OAUTH_PROVIDERS,
} from '@/constants/auth';
import { getAuthService } from '@/services';
import { useAuthStore } from '@/stores/auth';
import { getUserFacingMessage } from '@/utils/userFacingError';

const authStore = useAuthStore();
const router = useRouter();
const authService = getAuthService();

const isGitHubUser = computed(() => authStore.loginMethod === 'github');

const avatarClasses = [
  'flex flex-shrink-0 items-center justify-center w-16 h-16 overflow-hidden',
  'rounded-full bg-primary text-white text-xl font-bold select-none',
];

const showLogOutConfirm = ref(false);
const showDisconnectGitHubConfirm = ref(false);
const isDisconnectingGitHub = ref(false);
const disconnectGitHubError = ref<string | null>(null);

const confirmLogOut = () => {
  showLogOutConfirm.value = true;
};

const handleLogOut = async () => {
  showLogOutConfirm.value = false;
  try {
    await authService.logout();
    authStore.clearAuth();
    router.push('/');
  } catch (error) {
    console.error(LOGOUT_ERROR_MESSAGES.generic, error);
  }
};

const cancelLogOut = () => {
  showLogOutConfirm.value = false;
};

const confirmDisconnectGitHub = () => {
  disconnectGitHubError.value = null;
  showDisconnectGitHubConfirm.value = true;
};

/**
 * Unlinks the GitHub account from the PMR account, then logs out.
 * PMR's access on GitHub itself is not revoked (no GitHub token).
 */
const handleDisconnectGitHub = async () => {
  showDisconnectGitHubConfirm.value = false;
  const githubUserId = authStore.githubUserId;
  if (!githubUserId) return;

  isDisconnectingGitHub.value = true;
  try {
    await authService.unlinkExtLink('github', githubUserId);
  } catch (error) {
    disconnectGitHubError.value = getUserFacingMessage(
      error,
      OAUTH_ERROR_MESSAGES.unlink(OAUTH_PROVIDERS.github.label),
    );
    return;
  } finally {
    isDisconnectingGitHub.value = false;
  }

  try {
    await authService.logout();
  } catch (error) {
    // The account is already unlinked; clear the local session anyway.
    console.error(LOGOUT_ERROR_MESSAGES.generic, error);
  }
  authStore.clearAuth();
  router.push('/');
};

const cancelDisconnectGitHub = () => {
  showDisconnectGitHubConfirm.value = false;
};
</script>

<template>
  <div class="max-w-2xl mx-auto space-y-6">
    <!-- Avatar and display name. -->
    <div class="box flex items-center gap-5">
      <div :class="avatarClasses" aria-hidden="true">
        <img v-if="authStore.avatarUrl" :src="authStore.avatarUrl" alt="" class="avatar-img" />
        <UserIcon v-else class="w-8 h-8" />
      </div>
      <div class="min-w-0">
        <p class="text-xl font-semibold truncate text-heading">
          {{ authStore.name || authStore.displayUsername }}
        </p>
      </div>
    </div>

    <!-- Account information. -->
    <section class="box space-y-5" aria-labelledby="account-info-heading">
      <h2 id="account-info-heading" class="section-heading">Account information</h2>

      <div class="info-row">
        <span class="label-field">Username</span>
        <span class="info-value">{{ authStore.displayUsername }}</span>
      </div>

      <div class="info-row" v-if="authStore.name">
        <span class="label-field">Full name</span>
        <span class="info-value">{{ authStore.name }}</span>
      </div>

      <div class="info-row" v-if="authStore.displayEmail">
        <span class="label-field">Email</span>
        <span class="info-value">{{ authStore.displayEmail }}</span>
      </div>
    </section>

    <!-- Account actions. -->
    <section class="box" aria-labelledby="account-actions-heading">
      <h2 id="account-actions-heading" class="section-heading mb-4">Account actions</h2>

      <p v-if="disconnectGitHubError" class="error-box text-sm mb-4" role="alert">
        {{ disconnectGitHubError }}
      </p>

      <!-- GitHub user: show disconnect option. -->
      <ActionButton
        v-if="isGitHubUser"
        type="button"
        variant="secondary"
        size="md"
        content-section="profile_page"
        :disabled="isDisconnectingGitHub || !authStore.githubUserId"
        custom-classes="!border-gray-300 dark:!border-gray-600 !text-foreground hover:!text-foreground"
        @click="confirmDisconnectGitHub"
      >
        <GitHubIcon class="w-4 h-4" />
        {{ isDisconnectingGitHub ? 'Disconnecting GitHub...' : 'Disconnect GitHub' }}
      </ActionButton>

      <p v-if="isGitHubUser" class="mt-4 text-sm text-gray-600 dark:text-gray-400">
        Disconnecting removes the link between your GitHub and PMR accounts and logs you out. It
        does not remove PMR's access to your GitHub account. To remove it, revoke it in your
        <a
          :href="GITHUB_APP_AUTHORISATIONS_URL"
          target="_blank"
          rel="noopener noreferrer"
          class="text-link hover:underline"
          >GitHub settings</a
        >.
      </p>

      <!-- Password user: show logout option. -->
      <ActionButton
        v-else
        type="button"
        variant="secondary"
        size="md"
        content-section="profile_page"
        @click="confirmLogOut"
      >
        <LogoutIcon class="w-4 h-4" />
        Log out
      </ActionButton>
    </section>
  </div>

  <ConfirmDialog
    :show="showLogOutConfirm"
    title="Log out"
    message="Are you sure you want to log out?"
    confirm-label="Log out"
    cancel-label="Cancel"
    @confirm="handleLogOut"
    @cancel="cancelLogOut"
  />

  <ConfirmDialog
    :show="showDisconnectGitHubConfirm"
    title="Disconnect GitHub"
    message="Are you sure you want to disconnect your GitHub account? You will be logged out."
    confirm-label="Disconnect"
    cancel-label="Cancel"
    @confirm="handleDisconnectGitHub"
    @cancel="cancelDisconnectGitHub"
  />
</template>

<style scoped>
@import "@/assets/label.css";
@import "@/assets/box.css";
@import "@/assets/error-box.css";

.avatar-img {
  @apply w-full h-full object-cover;
}

.section-heading {
  @apply text-base font-semibold text-heading border-b border-gray-200 pb-3;
}

.info-row {
  @apply flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-4;
}

.info-row .label-field {
  @apply sm:w-32 shrink-0 font-bold;
}

.info-value {
  @apply text-foreground;
}

@media (prefers-color-scheme: dark) {
  .section-heading {
    @apply border-gray-700;
  }
}
</style>
