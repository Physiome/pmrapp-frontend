import { mount, type VueWrapper } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Tooltip from '@/components/atoms/Tooltip.vue';
import WrapButton from '@/components/atoms/WrapButton.vue';

const { isFocusVisible } = vi.hoisted(() => ({ isFocusVisible: vi.fn() }));

vi.mock('@/utils/focus', () => ({ isFocusVisible }));

// The button is rendered by ActionButton, which uses the route and analytics.
vi.mock('vue-router', () => ({
  useRoute: () => ({ path: '/' }),
}));

vi.mock('@/utils/analytics', () => ({
  trackButtonClick: vi.fn(),
}));

const isTooltipVisible = (wrapper: VueWrapper) => wrapper.findComponent(Tooltip).props('visible');

const mountButton = () => mount(WrapButton);

describe('WrapButton tooltip', () => {
  beforeEach(() => {
    isFocusVisible.mockReset();
  });

  it('shows the tooltip on keyboard focus', async () => {
    isFocusVisible.mockReturnValue(true);
    const wrapper = mountButton();

    await wrapper.find('button, a').trigger('focus');

    expect(isTooltipVisible(wrapper)).toBe(true);
  });

  it('does not show the tooltip on mouse focus', async () => {
    isFocusVisible.mockReturnValue(false);
    const wrapper = mountButton();

    await wrapper.find('button, a').trigger('focus');

    expect(isTooltipVisible(wrapper)).toBe(false);
  });

  it('keeps the tooltip shown when a hovered button is clicked', async () => {
    isFocusVisible.mockReturnValue(false);
    const wrapper = mountButton();
    const button = wrapper.find('button, a');

    await button.trigger('mouseenter');
    await button.trigger('focus');

    expect(isTooltipVisible(wrapper)).toBe(true);

    await button.trigger('mouseleave');

    expect(isTooltipVisible(wrapper)).toBe(false);
  });

  it('hides the tooltip on blur', async () => {
    isFocusVisible.mockReturnValue(true);
    const wrapper = mountButton();
    const button = wrapper.find('button, a');

    await button.trigger('focus');
    await button.trigger('blur');

    expect(isTooltipVisible(wrapper)).toBe(false);
  });
});

describe('WrapButton state', () => {
  it('labels the button by what it does next', () => {
    expect(mount(WrapButton).find('button').attributes('aria-label')).toBe('Wrap words');
    expect(
      mount(WrapButton, { props: { active: true } })
        .find('button')
        .attributes('aria-label'),
    ).toBe('Unwrap words');
  });

  it('shows the active state', () => {
    expect(mount(WrapButton).find('button').classes()).not.toContain('bg-gray-100');
    expect(
      mount(WrapButton, { props: { active: true } })
        .find('button')
        .classes(),
    ).toContain('bg-gray-100');
  });

  it('passes clicks to the parent', async () => {
    const onClick = vi.fn();
    const wrapper = mount(WrapButton, { attrs: { onClick } });

    await wrapper.find('button').trigger('click');

    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
