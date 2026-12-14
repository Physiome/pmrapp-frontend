import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '@/stores/auth';
import { storeOAuthState } from '@/utils/auth';
import { UserFacingError } from '@/utils/userFacingError';
import OAuthCallback from './OAuthCallback.vue';

const mocks = vi.hoisted(() => ({
  replace: vi.fn(),
  loginWithOAuth: vi.fn(),
  getCurrentUser: vi.fn(),
}));

vi.mock('vue-router', () => ({
  useRouter: () => ({ replace: mocks.replace }),
  useRoute: () => ({ path: '/callback/oauth', fullPath: '/callback/oauth' }),
}));

vi.mock('@/services', () => ({
  getAuthService: () => ({
    loginWithOAuth: mocks.loginWithOAuth,
    getCurrentUser: mocks.getCurrentUser,
  }),
}));

const GITHUB_ISSUER = 'https://github.com/login/oauth';

const visitCallback = (query: Record<string, string>) => {
  window.history.replaceState(null, '', `/callback/oauth?${new URLSearchParams(query)}`);
};

const mountCallback = async () => {
  const wrapper = mount(OAuthCallback, {
    global: { stubs: { RouterLink: { template: '<a><slot /></a>' } } },
  });
  await flushPromises();
  return wrapper;
};

describe('OAuthCallback', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    localStorage.clear();
    sessionStorage.clear();
    mocks.replace.mockReset();
    mocks.loginWithOAuth.mockReset();
    mocks.getCurrentUser.mockReset();
  });

  it('exchanges the code, stores the session and goes to the profile page', async () => {
    storeOAuthState('state-1', 'github');
    visitCallback({ code: 'code-1', state: 'state-1', iss: GITHUB_ISSUER });
    mocks.loginWithOAuth.mockResolvedValue('bearer-token');
    mocks.getCurrentUser.mockResolvedValue({ id: 1, name: 'user@example.com', created_ts: 0 });

    await mountCallback();

    expect(mocks.loginWithOAuth).toHaveBeenCalledWith('code-1', GITHUB_ISSUER, 'github');
    expect(mocks.getCurrentUser).toHaveBeenCalledWith('bearer-token');
    const authStore = useAuthStore();
    expect(authStore.isAuthenticated).toBe(true);
    expect(authStore.token).toBe('bearer-token');
    expect(authStore.username).toBe('user@example.com');
    expect(authStore.loginMethod).toBe('github');
    expect(mocks.replace).toHaveBeenCalledWith('/profile');
  });

  it('removes the code and state from the address bar', async () => {
    storeOAuthState('state-1', 'github');
    visitCallback({ code: 'code-1', state: 'state-1', iss: GITHUB_ISSUER });
    mocks.loginWithOAuth.mockResolvedValue('bearer-token');
    mocks.getCurrentUser.mockResolvedValue({ id: 1, name: 'user', created_ts: 0 });

    await mountCallback();

    expect(window.location.search).toBe('');
  });

  it('rejects a state that does not match', async () => {
    storeOAuthState('state-1', 'github');
    visitCallback({ code: 'code-1', state: 'other', iss: GITHUB_ISSUER });

    const wrapper = await mountCallback();

    expect(wrapper.get('[role="alert"]').text()).toContain('could not be verified');
    expect(mocks.loginWithOAuth).not.toHaveBeenCalled();
    expect(mocks.replace).not.toHaveBeenCalled();
  });

  it('rejects an issuer that is missing or does not match the provider', async () => {
    storeOAuthState('state-1', 'github');
    visitCallback({ code: 'code-1', state: 'state-1', iss: 'https://example.org/oauth' });

    const wrapper = await mountCallback();

    expect(wrapper.get('[role="alert"]').text()).toContain('unexpected provider');
    expect(mocks.loginWithOAuth).not.toHaveBeenCalled();

    storeOAuthState('state-2', 'github');
    visitCallback({ code: 'code-1', state: 'state-2' });
    const secondWrapper = await mountCallback();
    expect(secondWrapper.get('[role="alert"]').text()).toContain('unexpected provider');
  });

  it('shows the error sent by the provider', async () => {
    storeOAuthState('state-1', 'github');
    visitCallback({
      error: 'access_denied',
      error_description: 'The user has denied your application access.',
      state: 'state-1',
    });

    const wrapper = await mountCallback();

    expect(wrapper.get('[role="alert"]').text()).toBe(
      'GitHub sign-in failed. The user has denied your application access.',
    );
  });

  it('shows an error when the backend rejects the code', async () => {
    storeOAuthState('state-1', 'github');
    visitCallback({ code: 'bad', state: 'state-1', iss: GITHUB_ISSUER });
    mocks.loginWithOAuth.mockRejectedValue(
      new UserFacingError('GitHub sign-in failed. Please try again.'),
    );

    const wrapper = await mountCallback();

    expect(wrapper.get('[role="alert"]').text()).toBe('GitHub sign-in failed. Please try again.');
    expect(useAuthStore().isAuthenticated).toBe(false);
    expect(wrapper.text()).toContain('Back to login');
  });

  it('shows a generic message, not technical details, for other failures', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    storeOAuthState('state-1', 'github');
    visitCallback({ code: 'code-1', state: 'state-1', iss: GITHUB_ISSUER });
    mocks.loginWithOAuth.mockResolvedValue('bearer-token');
    mocks.getCurrentUser.mockRejectedValue(new Error('Failed to get the current user: 500'));

    const wrapper = await mountCallback();

    expect(wrapper.get('[role="alert"]').text()).toBe('GitHub sign-in failed. Please try again.');
    expect(wrapper.text()).not.toContain('500');
    expect(consoleError).toHaveBeenCalled();
    consoleError.mockRestore();
  });
});
