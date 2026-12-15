import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Login from './Login.vue';

const mocks = vi.hoisted(() => ({ passwordLoginEnabled: false }));

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useRoute: () => ({ path: '/login', fullPath: '/login' }),
}));

vi.mock('@/constants/auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/constants/auth')>();
  return {
    ...actual,
    get PASSWORD_LOGIN_ENABLED() {
      return mocks.passwordLoginEnabled;
    },
  };
});

vi.mock('@/services', () => ({
  getAuthService: () => ({ login: vi.fn(), getOAuthProviderConfig: vi.fn() }),
}));

const buttonLabels = (wrapper: ReturnType<typeof mount>) =>
  wrapper.findAll('button').map((button) => button.text());

describe('Login', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    mocks.passwordLoginEnabled = false;
  });

  it('shows only GitHub sign-in when password login is not enabled', () => {
    const wrapper = mount(Login);

    expect(buttonLabels(wrapper)).toContain('Continue with GitHub');
    expect(wrapper.text()).toContain('with your GitHub account');
    expect(wrapper.text()).not.toContain('or sign in with a PMR account');
    expect(wrapper.find('form').exists()).toBe(false);
    expect(wrapper.find('#password').exists()).toBe(false);
  });

  it('shows the PMR account form after GitHub sign-in when password login is enabled', () => {
    mocks.passwordLoginEnabled = true;
    const wrapper = mount(Login);
    const labels = buttonLabels(wrapper);

    expect(labels.indexOf('Continue with GitHub')).toBeGreaterThanOrEqual(0);
    expect(labels.indexOf('Continue with GitHub')).toBeLessThan(labels.indexOf('Login'));
    expect(wrapper.text()).toContain('or sign in with a PMR account');
    expect(wrapper.find('#username').exists()).toBe(true);
    expect(wrapper.find('#password').exists()).toBe(true);
  });

  it('does not move focus when the page opens', () => {
    mocks.passwordLoginEnabled = true;
    const wrapper = mount(Login, { attachTo: document.body });

    expect(document.activeElement).toBe(document.body);
    wrapper.unmount();
  });
});
