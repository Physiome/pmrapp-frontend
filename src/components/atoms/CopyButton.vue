<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue';
import ActionButton from '@/components/atoms/ActionButton.vue';
import CopyIcon from '@/components/icons/CopyIcon.vue';

const props = defineProps<{
  text: string;
  title?: string;
  withHtml?: boolean;
  disabled?: boolean;
}>();

const isCopied = ref(false);
let copiedTimer: ReturnType<typeof setTimeout> | null = null;

// Shown as the tooltip and accessible name; "Copied!" for a short time after copying.
const label = computed(() => (isCopied.value ? 'Copied!' : props.title || 'Copy'));

const handleCopy = async () => {
  if (props.withHtml) {
    await handleCopyHTML();
  } else {
    await handleCopyText();
  }
};

// General use, especially for codesnippets
const handleCopyText = async () => {
  try {
    await navigator.clipboard.writeText(props.text);
    isCopied.value = true;

    if (copiedTimer) {
      clearTimeout(copiedTimer);
    }

    copiedTimer = setTimeout(() => {
      isCopied.value = false;
    }, 2000);
  } catch (err) {
    console.error('Failed to copy:', err);
  }
};

// mainly used for citations with clickable URL
const handleCopyHTML = async () => {
  try {
    const htmlContent = props.text.replaceAll('\n', '<br>');
    const tempElement = document.createElement('div');
    tempElement.innerHTML = props.text;
    const plainTextContent = tempElement.textContent ?? '';

    const htmlBlob = new Blob([htmlContent], { type: 'text/html' });
    const textBlob = new Blob([plainTextContent], { type: 'text/plain' });

    const clipboardItem = new ClipboardItem({
      'text/html': htmlBlob,
      'text/plain': textBlob,
    });

    await navigator.clipboard.write([clipboardItem]);
    isCopied.value = true;

    if (copiedTimer) {
      clearTimeout(copiedTimer);
    }

    copiedTimer = setTimeout(() => {
      isCopied.value = false;
    }, 2000);
  } catch (err) {
    console.error('Error when trying to use navigator.clipboard.write()', err);
  }
};

onBeforeUnmount(() => {
  if (copiedTimer) {
    clearTimeout(copiedTimer);
  }
});
</script>

<template>
  <ActionButton
    variant="icon"
    size="sm"
    :disabled="props.disabled"
    :tooltip="label"
    :tooltip-open="isCopied"
    :aria-label="label"
    @click="handleCopy"
  >
    <CopyIcon class="w-4 h-4" />
  </ActionButton>
</template>
