<script setup lang="ts">
import { computed, ref } from 'vue';
import { type RouteLocationRaw, useRoute } from 'vue-router';
import Tooltip from '@/components/atoms/Tooltip.vue';
import { trackButtonClick } from '@/utils/analytics';
import { isFocusVisible } from '@/utils/focus';

type ButtonVariant = 'primary' | 'secondary' | 'link' | 'icon';
type ButtonSize = 'sm' | 'md' | 'lg';

interface Props {
  type?: 'button' | 'submit' | 'reset';
  variant?: ButtonVariant;
  size?: ButtonSize;
  to?: RouteLocationRaw;
  href?: string;
  disabled?: boolean;
  contentSection?: string;
  download?: string | boolean;
  target?: string;
  rel?: string;
  tooltip?: string;
  // Keeps the tooltip shown without hover or focus, e.g. for feedback such as "Copied!".
  tooltipOpen?: boolean;
  customClasses?: string;
}

const props = withDefaults(defineProps<Props>(), {
  variant: 'primary',
  type: 'button',
  size: 'md',
  disabled: false,
  contentSection: 'global',
  target: '_self',
  rel: '',
});

const route = useRoute();

const buttonEl = ref<HTMLElement | null>(null);
const isHovered = ref(false);

const isTooltipVisible = computed(() => !props.disabled && (isHovered.value || props.tooltipOpen));

// Shared by the link and button elements. The tooltip shows on hover, and on keyboard focus only,
// not after a mouse click (which would leave it open).
const showTooltip = () => {
  isHovered.value = true;
};

const hideTooltip = () => {
  isHovered.value = false;
};

const handleFocus = (event: FocusEvent) => {
  if (isFocusVisible(event)) {
    showTooltip();
  }
};

const handleClick = (event: Event) => {
  const target = event.currentTarget as HTMLElement | null;
  // Icon-only buttons have no text, so fall back to their accessible name.
  const buttonText = target?.textContent?.trim() || target?.getAttribute('aria-label') || '';

  trackButtonClick({
    button_name: buttonText,
    content_section: props.contentSection,
    link_category: route.path,
  });
};

// Links styled as buttons respond to Space like real buttons do.
// Without this, Space scrolls the page, because browsers only activate links with Enter.
// The `link` variant looks like a text link, so it keeps link behaviour.
const isButtonStyledLink = computed(() => props.variant !== 'link');

const handleSpaceKey = (event: KeyboardEvent) => {
  if (!isButtonStyledLink.value) return;

  event.preventDefault();

  // Like a button, ignore the repeats from a held key, so one press opens one tab or download.
  if (event.repeat) return;

  (event.currentTarget as HTMLElement).click();
};

const disabledClasses = {
  primary: 'disabled:opacity-60 disabled:cursor-not-allowed',
  secondary: 'disabled:opacity-60 disabled:cursor-not-allowed',
  link: 'disabled:opacity-60 disabled:cursor-not-allowed',
  icon: 'disabled:opacity-60 disabled:cursor-not-allowed',
};

const secondaryLightModeClasses =
  'bg-gray-100 hover:bg-gray-100 border-primary hover:text-link-hover';
const secondaryDarkModeClasses =
  'dark:bg-gray-700 dark:hover:bg-gray-600 dark:border-gray-700 dark:hover:text-link!';

const transitionClasses = 'transition duration-200 ease-linear';

const variantClasses = {
  primary: `px-3 py-1 rounded border border-primary bg-primary text-white hover:opacity-90 ${transitionClasses}`,
  secondary: `px-3 py-1 rounded border text-link ${transitionClasses} ${secondaryLightModeClasses} ${secondaryDarkModeClasses}`,
  link: `text-primary hover:text-primary-hover ${transitionClasses}`,
  icon: `p-2 rounded text-gray-700 dark:text-gray-300 hover:not-disabled:bg-gray-100 dark:hover:not-disabled:bg-gray-700 ${transitionClasses}`,
};

const sizeClasses = {
  sm: 'text-sm rounded',
  md: 'text-base rounded-md',
  lg: 'text-base px-4 py-2 rounded-lg',
};

const buttonClasses = 'inline-flex items-center justify-center gap-2 cursor-pointer';
</script>

<template>
  <a
    v-if="href"
    ref="buttonEl"
    :href="href"
    :class="[
      variantClasses[variant],
      sizeClasses[size],
      disabledClasses[variant],
      buttonClasses,
      customClasses,
    ]"
    :download="download || undefined"
    :target="target"
    :rel="rel"
    @click="handleClick"
    @keydown.space="handleSpaceKey"
    @mouseenter="showTooltip"
    @mouseleave="hideTooltip"
    @focus="handleFocus"
    @blur="hideTooltip"
  >
    <slot />
    <Tooltip v-if="tooltip" :visible="isTooltipVisible" :anchor-el="buttonEl">{{
      tooltip
    }}</Tooltip>
  </a>
  <RouterLink
    v-else-if="to"
    :to="to"
    :class="[variantClasses[variant], sizeClasses[size], buttonClasses, customClasses]"
    @click="handleClick"
    @keydown.space="handleSpaceKey"
  >
    <slot />
  </RouterLink>
  <button
    v-else
    ref="buttonEl"
    :class="[
      variantClasses[variant],
      sizeClasses[size],
      disabledClasses[variant],
      buttonClasses,
      customClasses,
    ]"
    :type="type"
    :disabled="disabled"
    @click="handleClick"
    @mouseenter="showTooltip"
    @mouseleave="hideTooltip"
    @focus="handleFocus"
    @blur="hideTooltip"
  >
    <slot />
    <Tooltip v-if="tooltip" :visible="isTooltipVisible" :anchor-el="buttonEl">{{
      tooltip
    }}</Tooltip>
  </button>
</template>
