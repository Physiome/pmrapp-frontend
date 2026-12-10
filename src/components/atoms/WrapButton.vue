<script setup lang="ts">
import { computed } from 'vue';
import ActionButton from '@/components/atoms/ActionButton.vue';
import WrapIcon from '@/components/icons/WrapIcon.vue';

const props = defineProps<{
  title?: string;
  active?: boolean;
  disabled?: boolean;
}>();

const buttonTitle = computed(() => {
  if (props.title) return props.title;
  return props.active ? 'Unwrap words' : 'Wrap words';
});
</script>

<template>
  <ActionButton
    variant="icon"
    size="sm"
    :disabled="props.disabled"
    :tooltip="buttonTitle"
    :aria-label="buttonTitle"
    :custom-classes="props.active ? 'bg-gray-100 dark:bg-gray-700' : undefined"
  >
    <WrapIcon class="w-4 h-4" />
  </ActionButton>
</template>
