<script setup lang="ts">
import { z } from 'zod';
import type { Attachment, IntakeView, IssueStatus, ShareTicketView, VendorView } from '~/types';

definePageMeta({ layout: 'public' });

const route = useRoute();
const api = useApi();
const toast = useToast();
const token = String(route.params.token);

const view = ref<ShareTicketView | null>(null);
const loading = ref(true);
const loadError = ref('');
const submitting = ref(false);
const savingNote = ref(false);
const savingStatus = ref(false);
const statusSelection = ref<IssueStatus | undefined>(undefined);
const noteError = ref('');
const fileInput = ref<HTMLInputElement | null>(null);
const uploadingFiles = ref(false);
const uploadError = ref('');
const isDragging = ref(false);
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_FILES_PER_REQUEST = 10;
const ACCEPTED_FILES = '.png,.jpg,.jpeg,.webp,.gif,.pdf,.txt,.log,.csv,.zip,.docx,.xlsx';

const intakeSchema = z.object({
  subject: z.string().trim().min(5, 'Use at least 5 characters').max(200, 'Keep the subject under 200 characters'),
  description: z
    .string()
    .trim()
    .min(10, 'Describe the issue in at least 10 characters')
    .max(10000, 'Keep the description under 10,000 characters'),
  categoryId: z.number({ message: 'Choose a category' }).int().positive('Choose a category'),
  priority: z.enum(['low', 'medium', 'high', 'critical']),
  environment: z.string().trim().min(1, 'Choose an environment'),
  project: z.string().trim().min(1, 'Choose a project').max(80),
});
const intake = reactive<{
  subject: string;
  description: string;
  categoryId?: number;
  priority: 'low' | 'medium' | 'high' | 'critical';
  environment: string;
  project: string;
}>({
  subject: '',
  description: '',
  categoryId: undefined,
  priority: 'medium',
  environment: 'production',
  project: '',
});

const noteSchema = z.object({
  authorName: z.string().trim().min(2, 'Enter your name').max(80, 'Keep the name under 80 characters'),
  body: z.string().trim().min(2, 'Add a short update').max(2000, 'Keep the update under 2,000 characters'),
});
const note = reactive({ authorName: '', body: '' });

const categoryItems = computed(() =>
  view.value?.stage === 'intake' ? view.value.categories.map((c) => ({ label: c.name, value: c.id })) : [],
);
const environmentItems = computed(() =>
  view.value?.stage === 'intake'
    ? view.value.environments.map((environment) => ({ label: environment.name, value: environment.key }))
    : [],
);
const statusItems = computed(() =>
  view.value?.stage === 'vendor'
    ? view.value.allowedStatuses.map((status) => ({ label: STATUS_META[status].label, value: status }))
    : [],
);

const intakeView = computed(() => (view.value?.stage === 'intake' ? (view.value as IntakeView & { stage: 'intake' }) : null));
const waitingView = computed(() =>
  view.value?.stage === 'waiting'
    ? (view.value as Extract<ShareTicketView, { stage: 'waiting' }>)
    : null,
);
const vendorView = computed(() => (view.value?.stage === 'vendor' ? (view.value as VendorView & { stage: 'vendor' }) : null));

async function load() {
  loading.value = true;
  loadError.value = '';
  try {
    view.value = await api<ShareTicketView>(`/public/ticket/${token}`);
    if (view.value.stage === 'intake') {
      intake.subject = view.value.subject;
      intake.description = view.value.description ?? '';
      intake.categoryId = view.value.categoryId;
      intake.priority = view.value.priority;
      intake.environment = view.value.environment;
      intake.project = view.value.project;
    }
    if (view.value.stage === 'vendor') {
      note.authorName = note.authorName || localStorage.getItem('helpdesk_vendor_name') || '';
    }
  } catch (error) {
    loadError.value = apiErrorMessage(error);
  } finally {
    loading.value = false;
  }
}

async function submitIntake() {
  submitting.value = true;
  try {
    await api(`/public/ticket/${token}/intake`, { method: 'POST', body: { ...intake } });
    await load();
    toast.add({ title: 'Request submitted', color: 'success', icon: 'i-lucide-check-circle-2' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } catch (error) {
    toast.add({ title: 'Could not submit', description: apiErrorMessage(error), color: 'error', icon: 'i-lucide-alert-circle' });
  } finally {
    submitting.value = false;
  }
}

async function addNote() {
  savingNote.value = true;
  noteError.value = '';
  try {
    const comment = await api<VendorView['comments'][number]>(`/public/ticket/${token}/notes`, {
      method: 'POST',
      body: note,
    });
    if (vendorView.value) vendorView.value.comments.push(comment);
    localStorage.setItem('helpdesk_vendor_name', note.authorName);
    note.body = '';
    toast.add({ title: 'Update added', color: 'success', icon: 'i-lucide-check-circle-2' });
  } catch (error) {
    noteError.value = apiErrorMessage(error);
  } finally {
    savingNote.value = false;
  }
}

async function changeStatus(status: IssueStatus) {
  savingStatus.value = true;
  try {
    await api(`/public/ticket/${token}/status`, { method: 'PATCH', body: { status } });
    await load();
    statusSelection.value = undefined;
    toast.add({ title: `Ticket moved to ${STATUS_META[status].label}`, color: 'success', icon: 'i-lucide-check-circle-2' });
  } catch (error) {
    toast.add({ title: 'Could not update status', description: apiErrorMessage(error), color: 'error', icon: 'i-lucide-alert-circle' });
  } finally {
    savingStatus.value = false;
  }
}

function openFilePicker() {
  if (!uploadingFiles.value) fileInput.value?.click();
}

function onFileInput(event: Event) {
  const input = event.target as HTMLInputElement;
  uploadFiles(Array.from(input.files ?? []));
  input.value = '';
}

function onDrop(event: DragEvent) {
  isDragging.value = false;
  uploadFiles(Array.from(event.dataTransfer?.files ?? []));
}

function onPaste(event: ClipboardEvent) {
  if (!intakeView.value || submitting.value) return;
  const files = Array.from(event.clipboardData?.files ?? []);
  if (!files.length) return;
  event.preventDefault();
  uploadFiles(files);
}

async function uploadFiles(files: File[]) {
  if (!files.length || uploadingFiles.value) return;
  const accepted = files.filter((file) => {
    if (file.size > MAX_FILE_BYTES) {
      toast.add({
        title: 'File too large',
        description: `${file.name} is over 10 MB.`,
        color: 'error',
        icon: 'i-lucide-alert-circle',
      });
      return false;
    }
    return true;
  });
  if (!accepted.length) return;

  uploadingFiles.value = true;
  uploadError.value = '';
  let uploaded = 0;
  try {
    // The API accepts 10 files per request, so larger drops are uploaded in batches.
    for (let index = 0; index < accepted.length; index += MAX_FILES_PER_REQUEST) {
      const batch = accepted.slice(index, index + MAX_FILES_PER_REQUEST);
      const form = new FormData();
      for (const file of batch) form.append('files', file, file.name);
      const result = await api<Attachment[]>(`/public/ticket/${token}/attachments`, { method: 'POST', body: form });
      uploaded += result.length;
      if (view.value?.stage === 'intake') view.value.attachments.push(...result);
    }
    toast.add({
      title: `${uploaded} attachment${uploaded === 1 ? '' : 's'} added`,
      color: 'success',
      icon: 'i-lucide-paperclip',
    });
  } catch (error) {
    uploadError.value = apiErrorMessage(error);
  } finally {
    uploadingFiles.value = false;
  }
}

function attachmentIcon(mime: string): string {
  if (mime.startsWith('image/')) return 'i-lucide-image';
  if (mime === 'application/pdf') return 'i-lucide-file-text';
  if (mime.includes('zip') || mime.includes('word') || mime.includes('spreadsheet')) return 'i-lucide-file-archive';
  return 'i-lucide-file-text';
}

async function downloadAttachment(attachment: Attachment) {
  try {
    const blob = await api<Blob>(`/public/ticket/${token}/attachments/${attachment.id}/download`, {
      responseType: 'blob',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = attachment.filename;
    link.click();
    URL.revokeObjectURL(url);
  } catch (error) {
    toast.add({ title: 'Download failed', description: apiErrorMessage(error), color: 'error', icon: 'i-lucide-alert-circle' });
  }
}

const previewOpen = ref(false);
const previewFullscreen = ref(false);
const previewFile = ref<Attachment | null>(null);
const previewMode = ref<'image' | 'pdf' | 'text' | null>(null);
const previewUrl = ref('');
const previewText = ref('');
const previewLoading = ref(false);
const previewError = ref('');

function previewKind(mime: string): 'image' | 'pdf' | 'text' | null {
  if (mime.startsWith('image/')) return 'image';
  if (mime === 'application/pdf') return 'pdf';
  if (mime.startsWith('text/')) return 'text';
  return null;
}

function canPreview(mime: string): boolean {
  return previewKind(mime) !== null;
}

async function previewAttachment(attachment: Attachment) {
  previewFile.value = attachment;
  previewMode.value = previewKind(attachment.mimeType);
  previewUrl.value = '';
  previewText.value = '';
  previewError.value = '';
  previewOpen.value = true;
  previewLoading.value = true;
  try {
    const blob = await api<Blob>(`/public/ticket/${token}/attachments/${attachment.id}/download`, {
      responseType: 'blob',
    });
    if (previewMode.value === 'image' || previewMode.value === 'pdf') {
      previewUrl.value = URL.createObjectURL(blob);
    } else if (previewMode.value === 'text') {
      previewText.value = await blob.text();
    }
  } catch (error) {
    previewError.value = apiErrorMessage(error);
  } finally {
    previewLoading.value = false;
  }
}

function closePreview() {
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value);
  previewOpen.value = false;
  previewFullscreen.value = false;
  previewFile.value = null;
  previewMode.value = null;
  previewUrl.value = '';
  previewText.value = '';
  previewError.value = '';
}

function downloadPreview() {
  if (previewFile.value) downloadAttachment(previewFile.value);
}

onMounted(() => {
  load();
  document.addEventListener('paste', onPaste);
});
onBeforeUnmount(() => document.removeEventListener('paste', onPaste));
</script>

<template>
  <div>
    <div v-if="loading" class="space-y-4">
      <USkeleton class="h-8 w-2/3" />
      <USkeleton class="h-4 w-1/2" />
      <USkeleton class="h-96 w-full" />
      <span class="sr-only" role="status">Loading ticket</span>
    </div>

    <div v-else-if="loadError" class="rounded-lg border border-slate-200 bg-white p-8 text-center shadow-sm">
      <UIcon name="i-lucide-link-2-off" class="mx-auto size-10 text-slate-400" aria-hidden="true" />
      <h1 class="mt-3 text-lg font-semibold text-slate-900">This link is not available</h1>
      <p class="mt-2 text-sm text-slate-600">{{ loadError }}</p>
      <p class="mt-4 text-xs text-slate-500">Contact the helpdesk if you still need assistance.</p>
    </div>

    <!-- Stage 1: requester fills the draft -->
    <template v-else-if="intakeView">
      <div>
        <p class="text-xs font-semibold uppercase tracking-wider text-sky-700">Helpdesk request</p>
        <h1 class="mt-2 text-2xl font-semibold tracking-tight text-slate-900">Complete your support request</h1>
        <p class="mt-2 text-sm text-slate-600">Hi {{ intakeView.requesterName }}, please add the details so the team can investigate.</p>
        <div class="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <UBadge color="neutral" variant="subtle" :label="intakeView.reference" />
          <span class="text-slate-500">Created for {{ intakeView.requesterName }}</span>
        </div>
      </div>

      <div class="mt-6 rounded-lg border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <UForm :schema="intakeSchema" :state="intake" class="space-y-5" @submit="submitIntake">
          <UFormField label="Subject" name="subject" required>
            <UInput v-model="intake.subject" class="w-full" :disabled="submitting" autocomplete="off" />
          </UFormField>
          <div>
            <div class="flex flex-wrap items-center justify-between gap-2">
              <p class="text-sm font-medium text-slate-900">
                Attachments <span class="font-normal text-slate-500">(optional)</span>
              </p>
              <span v-if="uploadingFiles" class="inline-flex items-center gap-1.5 text-xs font-medium text-sky-700" role="status">
                <UIcon name="i-lucide-loader-circle" class="size-3.5 animate-spin" aria-hidden="true" />
                Uploading…
              </span>
            </div>

            <div
              class="mt-2 rounded-lg border-2 border-dashed px-4 py-6 text-center transition-colors"
              :class="isDragging ? 'border-sky-400 bg-sky-50' : 'border-slate-200 bg-slate-50 hover:border-sky-300 hover:bg-sky-50/50'"
              role="button"
              tabindex="0"
              :aria-disabled="uploadingFiles || submitting"
              aria-label="Add attachments by browsing, dropping files, or pasting"
              @click="openFilePicker"
              @keydown.enter.prevent="openFilePicker"
              @keydown.space.prevent="openFilePicker"
              @dragover.prevent="isDragging = true"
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
              <p class="mt-1 text-xs text-slate-400">Images, PDF, text, CSV, ZIP, Word or Excel · up to 10 files, 10 MB each</p>
            </div>
            <input
              ref="fileInput"
              type="file"
              multiple
              :accept="ACCEPTED_FILES"
              class="sr-only"
              tabindex="-1"
              aria-hidden="true"
              @change="onFileInput"
            />

            <UAlert
              v-if="uploadError"
              class="mt-3"
              color="error"
              variant="subtle"
              icon="i-lucide-alert-circle"
              :title="uploadError"
              role="alert"
            />

            <ul
              v-if="intakeView.attachments.length"
              class="mt-3 divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 bg-white"
            >
              <li v-for="attachment in intakeView.attachments" :key="attachment.id" class="flex items-center gap-3 px-4 py-3">
                <UIcon :name="attachmentIcon(attachment.mimeType)" class="size-5 shrink-0 text-slate-400" aria-hidden="true" />
                <div class="min-w-0 flex-1">
                  <p class="truncate text-sm font-medium text-slate-800">{{ attachment.filename }}</p>
                  <p class="text-xs text-slate-500">
                    {{ formatBytes(attachment.sizeBytes) }} · {{ formatDate(attachment.createdAt) }}
                  </p>
                </div>
                <UButton
                  v-if="canPreview(attachment.mimeType)"
                  icon="i-lucide-eye"
                  color="neutral"
                  variant="ghost"
                  size="sm"
                  :aria-label="`Preview ${attachment.filename}`"
                  :title="`Preview ${attachment.filename}`"
                  @click="previewAttachment(attachment)"
                />
                <UButton
                  icon="i-lucide-download"
                  color="neutral"
                  variant="ghost"
                  size="sm"
                  :aria-label="`Download ${attachment.filename}`"
                  @click="downloadAttachment(attachment)"
                />
              </li>
            </ul>
            <p v-else-if="!uploadingFiles" class="mt-2 text-xs text-slate-500">No attachments yet.</p>
          </div>
          <UFormField label="Description" name="description" required help="What happened, any error messages, and the steps to reproduce it.">
            <UTextarea v-model="intake.description" :rows="8" class="w-full" :disabled="submitting" placeholder="Describe the issue in detail…" />
          </UFormField>
          <div class="grid gap-5 sm:grid-cols-2">
            <UFormField label="Project" name="project" required>
              <UInput :model-value="intakeView?.projectName ?? intake.project" class="w-full" readonly />
            </UFormField>
            <UFormField label="Environment" name="environment" required>
              <USelect v-model="intake.environment" :items="environmentItems" class="w-full" :disabled="submitting" />
            </UFormField>
            <UFormField label="Category" name="categoryId" required>
              <USelect v-model="intake.categoryId" :items="categoryItems" class="w-full" :disabled="submitting" />
            </UFormField>
            <UFormField label="Priority" name="priority" required>
              <USelect
                v-model="intake.priority"
                :items="[
                  { label: 'Low', value: 'low' },
                  { label: 'Medium', value: 'medium' },
                  { label: 'High', value: 'high' },
                  { label: 'Critical', value: 'critical' },
                ]"
                class="w-full"
                :disabled="submitting"
              />
            </UFormField>
          </div>

          <UButton type="submit" label="Submit request" icon="i-lucide-send" size="lg" block :loading="submitting" :disabled="submitting" />
        </UForm>
      </div>
    </template>

    <!-- Stage 2: submitted, waiting for the helpdesk to enable vendor access -->
    <div v-else-if="waitingView" class="rounded-lg border border-slate-200 bg-white p-8 text-center shadow-sm">
      <span class="mx-auto flex size-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
        <UIcon name="i-lucide-check" class="size-6" aria-hidden="true" />
      </span>
      <h1 class="mt-4 text-xl font-semibold text-slate-900">Request submitted</h1>
      <p class="mt-2 text-sm text-slate-600">
        <span class="font-mono font-semibold">{{ waitingView.reference }}</span> has been sent to the helpdesk.
      </p>
      <div class="mx-auto mt-5 max-w-md rounded-md border border-slate-200 bg-slate-50 p-4 text-left">
        <p class="text-sm font-medium text-slate-900">{{ waitingView.subject }}</p>
        <p class="mt-1 text-xs text-slate-500">Submitted by {{ waitingView.requesterName }} · {{ formatDate(waitingView.submittedAt) }}</p>
      </div>
      <p class="mt-4 text-sm text-slate-500">
        The team will review it. If vendor investigation is needed, they will enable vendor access on this same link.
      </p>
    </div>

    <!-- Stage 3: vendor access enabled on the same link -->
    <template v-else-if="vendorView">
      <div>
        <div class="flex flex-wrap items-center gap-2">
          <span class="font-mono text-sm font-semibold text-slate-500">{{ vendorView.reference }}</span>
          <StatusBadge :status="vendorView.status" />
          <PriorityBadge :priority="vendorView.priority" />
        </div>
        <h1 class="mt-2 break-words text-2xl font-semibold tracking-tight text-slate-900">{{ vendorView.subject }}</h1>
        <p class="mt-1 text-sm text-slate-600">
          {{ vendorView.projectName }} · {{ vendorView.environmentName }} ·
          {{ vendorView.categoryName }} · {{ vendorView.requesterName }}
        </p>
      </div>

      <div class="mt-6 grid gap-4">
        <section class="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
          <h2 class="text-sm font-semibold text-slate-900">Issue details</h2>
          <p class="mt-3 whitespace-pre-line break-words text-sm leading-relaxed text-slate-700">{{ vendorView.description }}</p>
          <p class="mt-3 text-xs text-slate-500">Updated {{ formatDate(vendorView.updatedAt) }}</p>
        </section>

        <section class="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
          <h2 class="text-sm font-semibold text-slate-900">
            Attachments <span class="font-normal text-slate-500">({{ vendorView.attachments.length }})</span>
          </h2>
          <p v-if="!vendorView.attachments.length" class="mt-2 text-sm text-slate-500">No files attached.</p>
          <ul v-else class="mt-3 divide-y divide-slate-100">
            <li v-for="attachment in vendorView.attachments" :key="attachment.id" class="flex items-center gap-3 py-3">
              <UIcon :name="attachmentIcon(attachment.mimeType)" class="size-5 shrink-0 text-slate-400" aria-hidden="true" />
              <div class="min-w-0 flex-1">
                <p class="truncate text-sm font-medium text-slate-800">{{ attachment.filename }}</p>
                <p class="text-xs text-slate-500">{{ formatBytes(attachment.sizeBytes) }} · {{ formatDate(attachment.createdAt) }}</p>
              </div>
              <UButton
                v-if="canPreview(attachment.mimeType)"
                icon="i-lucide-eye"
                color="neutral"
                variant="ghost"
                size="sm"
                :aria-label="`Preview ${attachment.filename}`"
                :title="`Preview ${attachment.filename}`"
                @click="previewAttachment(attachment)"
              />
              <UButton icon="i-lucide-download" color="neutral" variant="ghost" size="sm" :aria-label="`Download ${attachment.filename}`" @click="downloadAttachment(attachment)" />
            </li>
          </ul>
        </section>

        <section v-if="vendorView.comments.length" class="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
          <h2 class="text-sm font-semibold text-slate-900">Investigation updates</h2>
          <ul class="mt-3 space-y-4">
            <li v-for="comment in vendorView.comments" :key="comment.id">
              <p class="text-sm font-medium text-slate-900">{{ comment.authorName }}</p>
              <p class="mt-1 whitespace-pre-line break-words text-sm text-slate-700">{{ comment.body }}</p>
              <p class="mt-1 text-xs text-slate-500">{{ formatDate(comment.createdAt) }}</p>
            </li>
          </ul>
        </section>

        <section class="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
          <h2 class="text-sm font-semibold text-slate-900">Add an investigation update</h2>
          <p class="mt-1 text-xs text-slate-500">The helpdesk and requester timeline will see this note.</p>
          <UAlert v-if="noteError" class="mt-3" color="error" variant="subtle" icon="i-lucide-alert-circle" :title="noteError" />
          <UForm :schema="noteSchema" :state="note" class="mt-3 space-y-4" @submit="addNote">
            <UFormField label="Your name" name="authorName" required>
              <UInput v-model="note.authorName" class="w-full" :disabled="savingNote" autocomplete="name" />
            </UFormField>
            <UFormField label="Update" name="body" required>
              <UTextarea v-model="note.body" :rows="4" class="w-full" :disabled="savingNote" placeholder="What did you find or change?" />
            </UFormField>
            <UButton type="submit" label="Add update" icon="i-lucide-message-square-plus" :loading="savingNote" :disabled="savingNote" />
          </UForm>
        </section>

        <section v-if="statusItems.length" class="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
          <h2 class="text-sm font-semibold text-slate-900">Update ticket status</h2>
          <p class="mt-1 text-xs text-slate-500">Move the ticket to the stage that reflects your investigation.</p>
          <USelect
            v-model="statusSelection"
            :items="statusItems"
            placeholder="Move ticket to…"
            class="mt-3 w-full sm:max-w-xs"
            :disabled="savingStatus"
            aria-label="Move ticket to a new status"
            @update:model-value="(value) => value && changeStatus(value as IssueStatus)"
          />
        </section>
      </div>
    </template>

    <UModal
      v-model:open="previewOpen"
      :title="previewFile?.filename ?? 'Attachment preview'"
      :fullscreen="previewFullscreen"
      :ui="previewFullscreen ? {} : { content: 'max-w-5xl' }"
      @update:open="(open) => { if (!open) closePreview(); }"
    >
      <template #body>
        <div v-if="previewLoading" class="flex items-center justify-center py-16 text-sm text-slate-500">
          <UIcon name="i-lucide-loader-circle" class="mr-2 size-5 animate-spin" aria-hidden="true" />
          Loading preview…
        </div>
        <UAlert
          v-else-if="previewError"
          color="error"
          variant="subtle"
          icon="i-lucide-alert-circle"
          :title="previewError"
          role="alert"
        />
        <img
          v-else-if="previewMode === 'image' && previewUrl"
          :src="previewUrl"
          :alt="previewFile?.filename ?? 'Attachment'"
          :class="[
            'mx-auto w-auto rounded',
            previewFullscreen ? 'max-h-[calc(100vh-12rem)]' : 'max-h-[80vh]',
          ]"
        />
        <iframe
          v-else-if="previewMode === 'pdf' && previewUrl"
          :src="previewUrl"
          :title="previewFile?.filename ?? 'PDF preview'"
          :class="[
            'w-full rounded border border-slate-200',
            previewFullscreen ? 'h-[calc(100vh-12rem)]' : 'h-[70vh]',
          ]"
        />
        <pre
          v-else-if="previewMode === 'text'"
          :class="[
            'overflow-auto whitespace-pre-wrap break-words rounded bg-slate-50 p-4 text-xs text-slate-700',
            previewFullscreen ? 'max-h-[calc(100vh-12rem)]' : 'max-h-[80vh]',
          ]"
        >{{ previewText }}</pre>
        <div class="mt-4 flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-4">
          <UButton
            :label="previewFullscreen ? 'Exit full screen' : 'Full screen'"
            :icon="previewFullscreen ? 'i-lucide-minimize-2' : 'i-lucide-maximize-2'"
            color="neutral"
            variant="outline"
            @click="previewFullscreen = !previewFullscreen"
          />
          <UButton label="Download" icon="i-lucide-download" color="neutral" variant="outline" @click="downloadPreview" />
          <UButton label="Close" @click="closePreview" />
        </div>
      </template>
    </UModal>
  </div>
</template>
