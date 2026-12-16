<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    disabled?: boolean;
    uploading?: boolean;
    multiple?: boolean;
    help?: string;
  }>(),
  {
    disabled: false,
    uploading: false,
    multiple: true,
    help: 'Images, PDF, text, CSV, ZIP, Word or Excel · up to 10 files, 10 MB each',
  },
);

const emit = defineEmits<{ files: [File[]] }>();

const input = ref<HTMLInputElement | null>(null);
const isDragging = ref(false);
const ACCEPTED_FILES = '.png,.jpg,.jpeg,.webp,.gif,.pdf,.txt,.log,.csv,.zip,.docx,.xlsx';

function pick() {
  if (props.disabled || props.uploading) return;
  input.value?.click();
}

function emitFiles(files: FileList | null | undefined) {
  if (props.disabled || props.uploading) return;
  const list = Array.from(files ?? []);
  if (list.length) emit('files', list);
}

function onChange(event: Event) {
  const target = event.target as HTMLInputElement;
  emitFiles(target.files);
  target.value = '';
}

function onDrop(event: DragEvent) {
  isDragging.value = false;
  emitFiles(event.dataTransfer?.files);
}

function onPaste(event: ClipboardEvent) {
  if (props.disabled || props.uploading) return;
  const files = Array.from(event.clipboardData?.files ?? []);
  if (!files.length) return;
  event.preventDefault();
  emit('files', files);
}

onMounted(() => document.addEventListener('paste', onPaste));
onBeforeUnmount(() => document.removeEventListener('paste', onPaste));
</script>

<template>
  <div>
    <div
      class="rounded-lg border-2 border-dashed px-4 py-6 text-center transition-colors"
      :class="
        disabled || uploading
          ? 'cursor-not-allowed border-slate-200 bg-slate-50 opacity-60'
          : isDragging
            ? 'cursor-pointer border-sky-400 bg-sky-50'
            : 'cursor-pointer border-slate-200 bg-slate-50 hover:border-sky-300 hover:bg-sky-50/50'
      "
      role="button"
      tabindex="0"
      :aria-disabled="disabled || uploading"
      aria-label="Add attachments by browsing, dropping files, or pasting"
      @click="pick"
      @keydown.enter.prevent="pick"
      @keydown.space.prevent="pick"
      @dragover.prevent="!disabled && !uploading && (isDragging = true)"
      @dragleave.prevent="isDragging = false"
      @drop.prevent="onDrop"
    >
      <UIcon
        name="i-lucide-cloud-upload"
        class="mx-auto size-7"
        :class="isDragging ? 'text-sky-600' : 'text-slate-400'"
        aria-hidden="true"
      />
      <p class="mt-2 text-sm text-slate-700">
        Drop files here or
        <span class="font-medium text-sky-700 underline decoration-sky-300 underline-offset-2">browse</span>
      </p>
      <p class="mt-1 text-xs text-slate-500">
        or paste with
        <kbd class="rounded border border-slate-300 bg-white px-1 font-sans text-[11px] text-slate-600">Ctrl</kbd>+<kbd class="rounded border border-slate-300 bg-white px-1 font-sans text-[11px] text-slate-600">V</kbd>
        /
        <kbd class="rounded border border-slate-300 bg-white px-1 font-sans text-[11px] text-slate-600">⌘</kbd>+<kbd class="rounded border border-slate-300 bg-white px-1 font-sans text-[11px] text-slate-600">V</kbd>
      </p>
      <p class="mt-1 text-xs text-slate-400">{{ help }}</p>
    </div>
    <input
      ref="input"
      type="file"
      :multiple="multiple"
      :accept="ACCEPTED_FILES"
      class="sr-only"
      tabindex="-1"
      aria-hidden="true"
      @change="onChange"
    />
  </div>
</template>
