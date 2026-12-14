import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '@/stores/auth';
import { UserFacingError } from '@/utils/userFacingError';
import Profile from './Profile.vue';

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  logout: vi.fn(),
  unlinkExtLink: vi.fn(),
}));

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: mocks.push }),
  useRoute: () => ({ path: '/profile', fullPath: '/profile' }),
}));

vi.mock('@/services', () => ({
  getAuthService: () => ({ logout: mocks.logout, unlinkExtLink: mocks.unlinkExtLink }),
  getGitHubService: () => ({ getUser: vi.fn() }),
}));

const mountProfile = () =>
  mount(Profile, {
    global: {
      stubs: {
        ConfirmDialog: {
          props: ['show', 'title'],
          emits: ['confirm', 'cancel'],
          template: `<div v-if="show" :data-dialog="title">
            <button class="confirm" @click="$emit('confirm')">Confirm</button>
          </div>`,
        },
      },
    },
  });

const findButton = (wrapper: ReturnType<typeof mountProfile>, text: string) =>
  wrapper.findAll('button').find((button) => button.text().includes(text));

const infoRows = (wrapper: ReturnType<typeof mountProfile>) =>
  wrapper
    .findAll('.info-row')
    .map((row) => [row.get('.label-field').text(), row.get('.info-value').text()]);

const disconnect = async (wrapper: ReturnType<typeof mountProfile>) => {
  await findButton(wrapper, 'Disconnect GitHub')?.trigger('click');
  await wrapper.get('[data-dialog="Disconnect GitHub"] .confirm').trigger('click');
  await flushPromises();
};

describe('Profile', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    localStorage.clear();
    mocks.push.mockReset();
    mocks.logout.mockReset();
    mocks.logout.mockResolvedValue(undefined);
    mocks.unlinkExtLink.mockReset();
    mocks.unlinkExtLink.mockResolvedValue(undefined);
  });

  it('shows the GitHub username, full name and email for a GitHub user', () => {
    const authStore = useAuthStore();
    authStore.setAuth('token', 'user@example.com');
    authStore.setLoginMethod('github');
    authStore.setGitHubAccount({ id: '583231', login: 'octocat', name: 'The Octocat' });

    const wrapper = mountProfile();

    expect(infoRows(wrapper)).toEqual([
      ['Username', 'octocat'],
      ['Full name', 'The Octocat'],
      ['Email', 'user@example.com'],
    ]);
    expect(wrapper.get('img').attributes('src')).toBe(
      'https://avatars.githubusercontent.com/u/583231',
    );
    expect(findButton(wrapper, 'Disconnect GitHub')).toBeDefined();
    expect(findButton(wrapper, 'Log out')).toBeUndefined();
    // The note explains that access on GitHub is not revoked, with a link to revoke it.
    expect(wrapper.text()).toContain("does not remove PMR's access to your GitHub account");
    expect(wrapper.find('a[href="https://github.com/settings/apps/authorizations"]').exists()).toBe(
      true,
    );
  });

  it('shows only the username and Log out for a password user', () => {
    const authStore = useAuthStore();
    authStore.setAuth('token', 'user');
    authStore.setLoginMethod('password');

    const wrapper = mountProfile();

    expect(infoRows(wrapper)).toEqual([['Username', 'user']]);
    expect(wrapper.find('img').exists()).toBe(false);
    expect(findButton(wrapper, 'Log out')).toBeDefined();
    expect(findButton(wrapper, 'Disconnect GitHub')).toBeUndefined();
    expect(wrapper.find('a[href="https://github.com/settings/apps/authorizations"]').exists()).toBe(
      false,
    );
  });

  it('disables Disconnect GitHub until the linked account is loaded', () => {
    const authStore = useAuthStore();
    authStore.setAuth('token', 'user@example.com');
    authStore.setLoginMethod('github');

    const wrapper = mountProfile();

    expect(findButton(wrapper, 'Disconnect GitHub')?.attributes('disabled')).toBeDefined();
  });

  it('unlinks GitHub and logs out', async () => {
    const authStore = useAuthStore();
    authStore.setAuth('token', 'user@example.com');
    authStore.setLoginMethod('github');
    authStore.setGitHubAccount({ id: '583231', login: 'octocat', name: null });
    const wrapper = mountProfile();

    await disconnect(wrapper);

    expect(mocks.unlinkExtLink).toHaveBeenCalledWith('github', '583231');
    expect(mocks.logout).toHaveBeenCalled();
    expect(authStore.isAuthenticated).toBe(false);
    expect(mocks.push).toHaveBeenCalledWith('/');
  });

  it('still clears the session if signing out fails after unlinking', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const authStore = useAuthStore();
    authStore.setAuth('token', 'user@example.com');
    authStore.setLoginMethod('github');
    authStore.setGitHubAccount({ id: '583231', login: 'octocat', name: null });
    mocks.logout.mockRejectedValue(new Error('Logout failed: 500'));
    const wrapper = mountProfile();

    await disconnect(wrapper);

    expect(authStore.isAuthenticated).toBe(false);
    consoleError.mockRestore();
  });

  it('shows an error and stays signed in when unlinking fails', async () => {
    const authStore = useAuthStore();
    authStore.setAuth('token', 'user@example.com');
    authStore.setLoginMethod('github');
    authStore.setGitHubAccount({ id: '583231', login: 'octocat', name: null });
    mocks.unlinkExtLink.mockRejectedValue(
      new UserFacingError('Failed to disconnect your GitHub account. Please try again.'),
    );
    const wrapper = mountProfile();

    await disconnect(wrapper);

    expect(wrapper.get('[role="alert"]').text()).toBe(
      'Failed to disconnect your GitHub account. Please try again.',
    );
    expect(mocks.logout).not.toHaveBeenCalled();
    expect(authStore.isAuthenticated).toBe(true);
    expect(authStore.githubUserId).toBe('583231');
  });
});
