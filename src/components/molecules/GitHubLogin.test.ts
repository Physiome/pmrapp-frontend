import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OAUTH_STATE_KEY } from '@/constants/auth';
import { storeOAuthState } from '@/utils/auth';
import { UserFacingError } from '@/utils/userFacingError';
import GitHubLogin from './GitHubLogin.vue';

const mocks = vi.hoisted(() => ({
  sessionMode: 'bearer' as 'bearer' | 'cookie',
  getOAuthProviderConfig: vi.fn(),
}));

vi.mock('vue-router', () => ({
  useRoute: () => ({ path: '/login', fullPath: '/login' }),
}));

vi.mock('@/constants/auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/constants/auth')>();
  return {
    ...actual,
    get AUTH_SESSION_MODE() {
      return mocks.sessionMode;
    },
  };
});

vi.mock('@/services', () => ({
  getAuthService: () => ({ getOAuthProviderConfig: mocks.getOAuthProviderConfig }),
}));

const originalLocation = window.location;
let assignedHref = '';

const clickLogin = async () => {
  const wrapper = mount(GitHubLogin);
  await wrapper.get('button').trigger('click');
  await flushPromises();
  return wrapper;
};

describe('GitHubLogin', () => {
  beforeEach(() => {
    mocks.sessionMode = 'bearer';
    mocks.getOAuthProviderConfig.mockReset();
    mocks.getOAuthProviderConfig.mockResolvedValue({
      client_id: 'Iv23example',
      target: 'https://github.com/login/oauth/authorize',
    });
    sessionStorage.clear();
    assignedHref = '';
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: {
        origin: originalLocation.origin,
        get href() {
          return assignedHref;
        },
        set href(value: string) {
          assignedHref = value;
        },
      },
    });
  });

  afterEach(() => {
    Object.defineProperty(window, 'location', { configurable: true, value: originalLocation });
  });

  it('redirects to GitHub with the app callback and a stored state in bearer mode', async () => {
    await clickLogin();

    expect(mocks.getOAuthProviderConfig).toHaveBeenCalledWith('github');
    const url = new URL(assignedHref);
    expect(url.origin + url.pathname).toBe('https://github.com/login/oauth/authorize');
    expect(url.searchParams.get('client_id')).toBe('Iv23example');
    expect(url.searchParams.get('redirect_uri')).toBe(
      new URL(`${import.meta.env.BASE_URL}callback/oauth`, originalLocation.origin).toString(),
    );

    const stored = JSON.parse(sessionStorage.getItem(OAUTH_STATE_KEY) ?? '{}');
    expect(stored.provider).toBe('github');
    expect(url.searchParams.get('state')).toBe(stored.state);
  });

  it('redirects to GitHub with the backend callback and no state in cookie mode', async () => {
    mocks.sessionMode = 'cookie';

    await clickLogin();

    const url = new URL(assignedHref);
    expect(url.searchParams.get('redirect_uri')).toMatch(/\/login\/oauth$/);
    expect(url.searchParams.has('state')).toBe(false);
    expect(JSON.parse(sessionStorage.getItem(OAUTH_STATE_KEY) ?? '{}').provider).toBe('github');
  });

  it('discards an abandoned request when the login page is shown', () => {
    storeOAuthState('abandoned', 'github');
    mount(GitHubLogin);
    expect(sessionStorage.getItem(OAUTH_STATE_KEY)).toBeNull();
  });

  it('discards the request and re-enables the button when restored from the back/forward cache', async () => {
    const wrapper = await clickLogin();
    expect(sessionStorage.getItem(OAUTH_STATE_KEY)).not.toBeNull();
    expect(wrapper.get('button').attributes('disabled')).toBeDefined();

    // A normal page show (not from the cache) leaves the request alone.
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: false }));
    expect(sessionStorage.getItem(OAUTH_STATE_KEY)).not.toBeNull();

    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    await flushPromises();
    expect(sessionStorage.getItem(OAUTH_STATE_KEY)).toBeNull();
    expect(wrapper.get('button').attributes('disabled')).toBeUndefined();
    wrapper.unmount();
  });

  it('emits an error and re-enables the button when the backend is unavailable', async () => {
    mocks.getOAuthProviderConfig.mockRejectedValue(
      new UserFacingError('GitHub sign-in is not available right now. Please try again later.'),
    );

    const wrapper = await clickLogin();

    expect(assignedHref).toBe('');
    expect(wrapper.emitted('error')?.[0]).toEqual([
      'GitHub sign-in is not available right now. Please try again later.',
    ]);
    expect(wrapper.emitted('busyChange')?.at(-1)).toEqual([false]);
    expect(wrapper.get('button').attributes('disabled')).toBeUndefined();
  });

  it('emits a generic message, not the browser error, when the backend cannot be reached', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.getOAuthProviderConfig.mockRejectedValue(new TypeError('Failed to fetch'));

    const wrapper = await clickLogin();

    expect(wrapper.emitted('error')?.[0]).toEqual([
      'GitHub sign-in is not available right now. Please try again later.',
    ]);
    expect(consoleError).toHaveBeenCalled();
    consoleError.mockRestore();
  });
});
