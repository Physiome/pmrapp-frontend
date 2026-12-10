import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Popover from '@/components/atoms/Popover.vue';

const { isFocusVisible } = vi.hoisted(() => ({ isFocusVisible: vi.fn() }));

vi.mock('@/utils/focus', () => ({ isFocusVisible }));

describe('Popover', () => {
  let wrapper: VueWrapper | null = null;

  const mountPopover = () =>
    mount(Popover, {
      attachTo: document.body,
      slots: {
        trigger: '<button type="button">Trigger</button>',
        content: '<p>Popover content</p>',
      },
    });

  // The popover content is teleported to the body.
  const isPopoverVisible = () => document.body.querySelector('[role="tooltip"]') !== null;

  // Focus lands on the trigger inside the slot; focusin bubbles to the Popover's wrapper.
  const focusTrigger = async (popover: VueWrapper) => {
    popover.find('button').element.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    await popover.vm.$nextTick();
  };

  beforeEach(() => {
    isFocusVisible.mockReset();
  });

  afterEach(() => {
    wrapper?.unmount();
    wrapper = null;
  });

  it('shows the popover on keyboard focus', async () => {
    isFocusVisible.mockReturnValue(true);
    wrapper = mountPopover();

    await focusTrigger(wrapper);

    expect(isPopoverVisible()).toBe(true);
  });

  it('does not show the popover on mouse focus', async () => {
    isFocusVisible.mockReturnValue(false);
    wrapper = mountPopover();

    await focusTrigger(wrapper);

    expect(isPopoverVisible()).toBe(false);
  });

  it('keeps the popover shown when a hovered trigger is clicked', async () => {
    isFocusVisible.mockReturnValue(false);
    wrapper = mountPopover();

    await wrapper.find('span.inline-flex').trigger('mouseenter');
    await focusTrigger(wrapper);

    expect(isPopoverVisible()).toBe(true);
  });
});
