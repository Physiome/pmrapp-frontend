import { mount, RouterLinkStub, type VueWrapper } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ActionButton from '@/components/atoms/ActionButton.vue';
import Tooltip from '@/components/atoms/Tooltip.vue';

const { isFocusVisible } = vi.hoisted(() => ({ isFocusVisible: vi.fn() }));

vi.mock('@/utils/focus', () => ({ isFocusVisible }));

vi.mock('vue-router', () => ({
  useRoute: () => ({ path: '/' }),
}));

const { trackButtonClick } = vi.hoisted(() => ({ trackButtonClick: vi.fn() }));

vi.mock('@/utils/analytics', () => ({ trackButtonClick }));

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

describe('ActionButton Space key on links', () => {
  // Dispatches Space on the link and reports whether it was clicked and the scroll prevented.
  const pressSpace = (wrapper: VueWrapper, repeat = false) => {
    const link = wrapper.find('a').element;
    const onClick = vi.fn((event: Event) => event.preventDefault());
    link.addEventListener('click', onClick);

    const event = new KeyboardEvent('keydown', {
      key: ' ',
      code: 'Space',
      repeat,
      bubbles: true,
      cancelable: true,
    });
    link.dispatchEvent(event);

    return { clicked: onClick.mock.calls.length, scrollPrevented: event.defaultPrevented };
  };

  it.each(['icon', 'primary', 'secondary'] as const)(
    'activates an href link with the %s variant on Space instead of scrolling',
    (variant) => {
      const wrapper = mount(ActionButton, { props: { href: '#', variant } });

      expect(pressSpace(wrapper)).toEqual({ clicked: 1, scrollPrevented: true });
    },
  );

  it('activates a button-styled router link with Space', () => {
    const wrapper = mount(ActionButton, {
      props: { to: '/exposure', variant: 'primary' },
      global: { stubs: { RouterLink: RouterLinkStub } },
    });

    expect(pressSpace(wrapper)).toEqual({ clicked: 1, scrollPrevented: true });
  });

  it('ignores repeats from a held Space key', () => {
    const wrapper = mount(ActionButton, { props: { href: '#', variant: 'icon' } });

    expect(pressSpace(wrapper, true)).toEqual({ clicked: 0, scrollPrevented: true });
  });

  it('keeps link behaviour for the link variant', () => {
    const wrapper = mount(ActionButton, { props: { href: '#', variant: 'link' } });

    expect(pressSpace(wrapper)).toEqual({ clicked: 0, scrollPrevented: false });
  });
});

describe('ActionButton tooltip state and tracking', () => {
  beforeEach(() => {
    isFocusVisible.mockReset();
    trackButtonClick.mockReset();
  });

  it('keeps the tooltip shown with tooltipOpen', () => {
    const wrapper = mount(ActionButton, { props: { tooltip: 'Copied!', tooltipOpen: true } });

    expect(isTooltipVisible(wrapper)).toBe(true);
  });

  it('does not show the tooltip when disabled', async () => {
    const wrapper = mount(ActionButton, {
      props: { tooltip: 'Download', disabled: true, tooltipOpen: true },
    });

    await wrapper.find('button').trigger('mouseenter');

    expect(isTooltipVisible(wrapper)).toBe(false);
  });

  it('tracks an icon-only button by its accessible name', async () => {
    const wrapper = mount(ActionButton, {
      props: { variant: 'icon' },
      attrs: { 'aria-label': 'Copy code' },
    });

    await wrapper.find('button').trigger('click');

    expect(trackButtonClick).toHaveBeenCalledWith(
      expect.objectContaining({ button_name: 'Copy code' }),
    );
  });
});
