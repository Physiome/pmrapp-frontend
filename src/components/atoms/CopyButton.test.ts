import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import CopyButton from '@/components/atoms/CopyButton.vue';
import Tooltip from '@/components/atoms/Tooltip.vue';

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

const mountButton = () => mount(CopyButton, { props: { text: 'code' } });

describe('CopyButton tooltip', () => {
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

describe('CopyButton copying', () => {
  beforeEach(() => {
    isFocusVisible.mockReset();
    Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } });
  });

  it('copies the text and shows "Copied!" without hover or focus', async () => {
    const wrapper = mount(CopyButton, { props: { text: 'code' }, attachTo: document.body });

    await wrapper.find('button').trigger('click');
    await flushPromises();

    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('code');
    expect(isTooltipVisible(wrapper)).toBe(true);
    // The tooltip is teleported to the body.
    expect(document.body.textContent).toContain('Copied!');
    expect(wrapper.find('button').attributes('aria-label')).toBe('Copied!');
  });

  it('does not show the tooltip when disabled', async () => {
    const wrapper = mount(CopyButton, { props: { text: 'code', disabled: true } });

    await wrapper.find('button').trigger('mouseenter');

    expect(wrapper.find('button').attributes('disabled')).toBeDefined();
    expect(isTooltipVisible(wrapper)).toBe(false);
  });
});
