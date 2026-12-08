import { mount, type VueWrapper } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ActionButton from '@/components/atoms/ActionButton.vue';
import Tooltip from '@/components/atoms/Tooltip.vue';

const { isFocusVisible } = vi.hoisted(() => ({ isFocusVisible: vi.fn() }));

vi.mock('@/utils/focus', () => ({ isFocusVisible }));

vi.mock('vue-router', () => ({
  useRoute: () => ({ path: '/' }),
}));

vi.mock('@/utils/analytics', () => ({
  trackButtonClick: vi.fn(),
}));

const isTooltipVisible = (wrapper: VueWrapper) => wrapper.findComponent(Tooltip).props('visible');

describe.each([
  { label: 'button', mountButton: () => mount(ActionButton, { props: { tooltip: 'Download' } }) },
  {
    label: 'link',
    mountButton: () => mount(ActionButton, { props: { tooltip: 'Open', href: '#' } }),
  },
])('ActionButton tooltip ($label)', ({ mountButton }) => {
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
