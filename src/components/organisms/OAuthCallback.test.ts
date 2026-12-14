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
  getExtLinks: vi.fn(),
}));

vi.mock('vue-router', () => ({
  useRouter: () => ({ replace: mocks.replace }),
  useRoute: () => ({ path: '/callback/oauth', fullPath: '/callback/oauth' }),
}));

vi.mock('@/services', () => ({
  getAuthService: () => ({
    loginWithOAuth: mocks.loginWithOAuth,
    getCurrentUser: mocks.getCurrentUser,
    getExtLinks: mocks.getExtLinks,
  }),
  getGitHubService: () => ({ getUser: vi.fn() }),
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
    mocks.getExtLinks.mockReset();
    mocks.getExtLinks.mockResolvedValue({});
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
    // The linked account's avatar and name are loaded with the new token.
    expect(mocks.getExtLinks).toHaveBeenCalledWith('bearer-token');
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

  it.each([
    ['access_denied', 'GitHub sign-in was cancelled.'],
    ['application_suspended', 'GitHub sign-in is not available right now. Please try again later.'],
    ['redirect_uri_mismatch', 'GitHub sign-in is not available right now. Please try again later.'],
    ['something_else', 'GitHub sign-in failed. Please try again.'],
  ])('shows a fixed message for the provider error %s', async (errorCode, message) => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    storeOAuthState('state-1', 'github');
    visitCallback({
      error: errorCode,
      error_description: 'Text from the provider.',
      state: 'state-1',
    });

    const wrapper = await mountCallback();

    expect(wrapper.get('[role="alert"]').text()).toBe(message);
    expect(wrapper.text()).not.toContain('Text from the provider.');
    // The provider's text is still logged for debugging.
    expect(consoleError).toHaveBeenCalledWith(
      `OAuth error from github: ${errorCode}`,
      'Text from the provider.',
    );
    consoleError.mockRestore();
  });

  it('does not show text from a crafted error link', async () => {
    visitCallback({
      error: 'x',
      error_description: 'Your account is locked. Call +1-555-0100.',
    });

    const wrapper = await mountCallback();

    expect(wrapper.get('[role="alert"]').text()).toBe(
      'Sign-in could not be verified. Please try again.',
    );
    expect(wrapper.text()).not.toContain('Your account is locked');
  });

  it('does not show an error link with a state from another sign-in', async () => {
    storeOAuthState('state-1', 'github');
    visitCallback({ error: 'x', error_description: 'Injected text.', state: 'other' });

    const wrapper = await mountCallback();

    expect(wrapper.get('[role="alert"]').text()).toBe(
      'Sign-in could not be verified. Please try again.',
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
