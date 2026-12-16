<script setup lang="ts">
import { z } from 'zod';
import type {
  Attachment,
  Category,
  CreatedShareLink,
  Environment,
  IssueComment,
  IssueDetail,
  IssueStatus,
  Priority,
  Project,
  ProjectSummary,
  User,
} from '~/types';

const route = useRoute();
const api = useApi();
const toast = useToast();
const { user } = useAuth();
const issueId = Number(route.params.id);

const issue = ref<IssueDetail | null>(null);
const categories = ref<Category[]>([]);
const projects = ref<ProjectSummary[]>([]);
const projectOptions = computed(() => {
  const options = activeProjectOptions(projects.value);
  const current = issue.value?.project;
  if (current && !options.some(option => option.value === current)) {
    options.unshift({ label: `${current} (current project)`, value: current });
  }
  return options;
});
const agents = ref<User[]>([]);
const loading = ref(true);
const loadError = ref('');
const saving = ref(false);
const uploading = ref(false);

const isAgent = computed(() => user.value?.role === 'pjowner' || user.value?.role === 'admin');
const isRequesterOwner = computed(() => user.value?.role === 'requester' && issue.value?.requesterId === user.value?.id);
const isFrozen = computed(() => issue.value?.status === 'resolved' || issue.value?.status === 'closed' || issue.value?.status === 'cancelled');
const canEditDetails = computed(
  () =>
    Boolean(issue.value && !isFrozen.value && (isAgent.value || (isRequesterOwner.value && issue.value.status === 'submitted'))),
);
const canUpload = computed(() => canEditDetails.value);

const statusSelection = ref<IssueStatus>('submitted');
const prioritySelection = ref<Priority>('medium');
const environmentSelection = ref<Environment>('production');
const projectSelection = ref<Project>('');
const categorySelection = ref<number>(0);
const assigneeSelection = ref<number>(0);

const statusItems = computed(() => {
  const current = issue.value?.status;
  if (!current) return [];
  return [current, ...NEXT_STATUSES[current]].map((status) => ({
    label: STATUS_META[status].label,
    value: status,
  }));
});
const priorityItems = (['low', 'medium', 'high', 'critical'] as const).map((priority) => ({
  label: PRIORITY_META[priority].label,
  value: priority,
}));
const categoryItems = computed(() =>
  categories.value
    .filter((category) => category.project === issue.value?.project)
    .map((category) => ({ label: category.name, value: category.id })),
);
const environmentItems = computed(() =>
  (projects.value.find((project) => project.key === issue.value?.project)?.environments ?? []).map(
    (environment) => ({ label: environment.name, value: environment.key }),
  ),
);
const assigneeItems = computed(() => [
  { label: 'Unassigned', value: 0 },
  ...agents.value.map((agent) => ({ label: `${agent.name} (${roleLabel(agent.role)})`, value: agent.id })),
]);

function syncSelections() {
  if (!issue.value) return;
  statusSelection.value = issue.value.status;
  prioritySelection.value = issue.value.priority;
  environmentSelection.value = issue.value.environment;
  projectSelection.value = issue.value.project;
  categorySelection.value = issue.value.categoryId;
  assigneeSelection.value = issue.value.assigneeId ?? 0;
}

async function load() {
  loading.value = true;
  loadError.value = '';
  try {
    issue.value = await api<IssueDetail>(`/issues/${issueId}`);
    syncSelections();
  } catch (error) {
    loadError.value = apiErrorMessage(error);
  } finally {
    loading.value = false;
  }
}

async function loadMeta() {
  const [categoryResult, agentResult, projectResult] = await Promise.allSettled([
    api<Category[]>('/categories'),
    isAgent.value ? api<User[]>('/users/assignable') : Promise.resolve([] as User[]),
    api<ProjectSummary[]>('/projects'),
  ]);
  if (categoryResult.status === 'fulfilled') categories.value = categoryResult.value;
  if (agentResult.status === 'fulfilled') agents.value = agentResult.value;
  if (projectResult.status === 'fulfilled') projects.value = projectResult.value;
  else toast.add({ title: 'Could not load projects', description: apiErrorMessage(projectResult.reason), color: 'error' });
}

async function patchIssue(patch: Record<string, unknown>, message: string) {
  saving.value = true;
  try {
    issue.value = await api<IssueDetail>(`/issues/${issueId}`, { method: 'PATCH', body: patch });
    syncSelections();
    toast.add({ title: message, color: 'success', icon: 'i-lucide-check-circle-2' });
  } catch (error) {
    toast.add({ title: 'Update failed', description: apiErrorMessage(error), color: 'error', icon: 'i-lucide-alert-circle' });
    syncSelections();
  } finally {
    saving.value = false;
  }
}

function onStatusChange(value: IssueStatus) {
  if (value === issue.value?.status) return;
  if (value === 'cancelled') {
    cancelReason.value = '';
    cancelError.value = '';
    cancelOpen.value = true;
    return;
  }
  patchIssue({ status: value }, 'Status updated');
}

const cancelOpen = ref(false);
const cancelReason = ref('');
const cancelError = ref('');
const cancelSubmitting = ref(false);

async function confirmCancel() {
  const reason = cancelReason.value.trim();
  if (reason.length < 5) {
    cancelError.value = 'Enter at least 5 characters explaining the cancellation.';
    return;
  }
  cancelSubmitting.value = true;
  cancelError.value = '';
  try {
    issue.value = await api<IssueDetail>(`/issues/${issueId}`, {
      method: 'PATCH',
      body: { status: 'cancelled', cancelReason: reason },
    });
    syncSelections();
    cancelOpen.value = false;
    toast.add({ title: 'Ticket cancelled', color: 'success', icon: 'i-lucide-check-circle-2' });
  } catch (error) {
    cancelError.value = apiErrorMessage(error);
    syncSelections();
  } finally {
    cancelSubmitting.value = false;
  }
}

function onPriorityChange(value: Priority) {
  if (value === issue.value?.priority) return;
  patchIssue({ priority: value }, 'Priority updated');
}

function onEnvironmentChange(value: Environment) {
  if (value === issue.value?.environment) return;
  patchIssue({ environment: value }, 'Environment updated');
}

function onProjectChange(value: Project) {
  if (value === issue.value?.project) return;
  const category = categories.value.find((item) => item.project === value);
  const environment = projects.value.find((item) => item.key === value)?.environments[0];
  if (!category || !environment) {
    toast.add({
      title: 'No categories for this project',
      description: 'Create a category and environment for the project first.',
      color: 'error',
      icon: 'i-lucide-alert-circle',
    });
    syncSelections();
    return;
  }
  patchIssue({ project: value, categoryId: category.id, environment: environment.key }, 'Project updated');
}

function onCategoryChange(value: number) {
  if (value === issue.value?.categoryId) return;
  patchIssue({ categoryId: value }, 'Category updated');
}

function onAssigneeChange(value: number) {
  if (value === (issue.value?.assigneeId ?? 0)) return;
  patchIssue({ assigneeId: value === 0 ? null : value }, 'Assignee updated');
}

const commentText = ref('');
const commentSubmitting = ref(false);
const commentError = ref('');

async function addComment() {
  const body = commentText.value.trim();
  if (body.length < 2) {
    commentError.value = 'Enter at least 2 characters.';
    return;
  }
  commentSubmitting.value = true;
  commentError.value = '';
  try {
    const comment = await api<IssueComment>(`/issues/${issueId}/comments`, {
      method: 'POST',
      body: { body },
    });
    issue.value?.comments.push(comment);
    commentText.value = '';
    toast.add({ title: 'Note added', color: 'success', icon: 'i-lucide-check-circle-2' });
  } catch (error) {
    commentError.value = apiErrorMessage(error);
  } finally {
    commentSubmitting.value = false;
  }
}

const editOpen = ref(false);
const editSubmitting = ref(false);
const editError = ref('');
const editSchema = z.object({
  subject: z.string().trim().min(5, 'Use at least 5 characters').max(200, 'Keep the subject under 200 characters'),
  description: z.string().trim().min(10, 'Describe the issue in at least 10 characters').max(10000, 'Keep it under 10,000 characters'),
  categoryId: z.number({ message: 'Choose a category' }).int().positive('Choose a category'),
  priority: z.enum(['low', 'medium', 'high', 'critical']),
  environment: z.string().trim().min(1, 'Choose an environment'),
  project: z.string().trim().min(1, 'Choose a project').max(80),
});
const editState = reactive<{
  subject: string;
  description: string;
  categoryId?: number;
  priority: Priority;
  environment: Environment;
  project: Project;
}>({
  subject: '',
  description: '',
  categoryId: undefined,
  priority: 'medium',
  environment: 'production',
  project: '',
});

const editCategoryItems = computed(() =>
  categories.value
    .filter((category) => category.project === editState.project)
    .map((category) => ({ label: category.name, value: category.id })),
);
const editEnvironmentItems = computed(() =>
  (projects.value.find((project) => project.key === editState.project)?.environments ?? []).map(
    (environment) => ({ label: environment.name, value: environment.key }),
  ),
);

watch(
  () => editState.project,
  () => {
    if (!editCategoryItems.value.some((item) => item.value === editState.categoryId)) {
      editState.categoryId = editState.project === issue.value?.project ? issue.value.categoryId : editCategoryItems.value[0]?.value;
    }
    if (!editEnvironmentItems.value.some((item) => item.value === editState.environment)) {
      editState.environment = editState.project === issue.value?.project ? issue.value.environment : editEnvironmentItems.value[0]?.value ?? '';
    }
  },
);

function openEdit() {
  if (!issue.value) return;
  editState.subject = issue.value.subject;
  editState.description = issue.value.description;
  editState.categoryId = issue.value.categoryId;
  editState.priority = issue.value.priority;
  editState.environment = issue.value.environment;
  editState.project = issue.value.project;
  editError.value = '';
  editOpen.value = true;
}

async function saveEdit() {
  editSubmitting.value = true;
  editError.value = '';
  try {
    issue.value = await api<IssueDetail>(`/issues/${issueId}`, {
      method: 'PATCH',
      body: {
        subject: editState.subject,
        description: editState.description,
        categoryId: editState.categoryId,
        priority: editState.priority,
        environment: editState.environment,
        project: editState.project,
      },
    });
    syncSelections();
    editOpen.value = false;
    toast.add({ title: 'Issue updated', color: 'success', icon: 'i-lucide-check-circle-2' });
  } catch (error) {
    editError.value = apiErrorMessage(error);
  } finally {
    editSubmitting.value = false;
  }
}

async function uploadAttachments(files: File[]) {
  if (!files.length) return;
  uploading.value = true;
  let failed = 0;
  try {
    for (const file of files) {
      const body = new FormData();
      body.append('file', file);
      try {
        await api(`/issues/${issueId}/attachments`, { method: 'POST', body });
      } catch {
        failed += 1;
      }
    }
    await load();
    if (failed) {
      toast.add({
        title: `${failed} file${failed === 1 ? '' : 's'} could not be uploaded`,
        color: 'error',
        icon: 'i-lucide-alert-circle',
      });
    } else {
      toast.add({
        title: `${files.length} file${files.length === 1 ? '' : 's'} attached`,
        color: 'success',
        icon: 'i-lucide-check-circle-2',
      });
    }
  } finally {
    uploading.value = false;
  }
}

async function downloadAttachment(attachment: Attachment) {
  try {
    const blob = await api<Blob>(`/issues/${issueId}/attachments/${attachment.id}/download`, { responseType: 'blob' });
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

function attachmentIcon(mime: string): string {
  if (mime.startsWith('image/')) return 'i-lucide-image';
  if (mime === 'application/pdf') return 'i-lucide-file-text';
  if (mime.includes('zip') || mime.includes('word') || mime.includes('spreadsheet')) return 'i-lucide-file-archive';
  return 'i-lucide-file-text';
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
    const blob = await api<Blob>(`/issues/${issueId}/attachments/${attachment.id}/download`, { responseType: 'blob' });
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

function prettyField(field: string | null): string {
  if (field === 'categoryId') return 'category';
  if (field === 'assigneeId') return 'assignee';
  return field ?? 'details';
}

function historyText(entry: IssueDetail['history'][number]): string {
  if (entry.action === 'created') return 'created this issue';
  if (entry.action === 'intake_created') return 'opened a ticket for requester details';
  if (entry.action === 'submitted_via_link') return 'submitted the ticket through the shared link';
  if (entry.action === 'vendor_status_changed') {
    const from = entry.fromValue ? (STATUS_META[entry.fromValue as IssueStatus]?.label ?? entry.fromValue) : 'unknown';
    const to = entry.toValue ? (STATUS_META[entry.toValue as IssueStatus]?.label ?? entry.toValue) : 'unknown';
    return `changed status from ${from} to ${to}`;
  }
  if (entry.action === 'status_changed') {
    const from = entry.fromValue ? (STATUS_META[entry.fromValue as IssueStatus]?.label ?? entry.fromValue) : 'unknown';
    const to = entry.toValue ? (STATUS_META[entry.toValue as IssueStatus]?.label ?? entry.toValue) : 'unknown';
    const text = `changed status from ${from} to ${to}`;
    return entry.reason ? `${text}: ${entry.reason}` : text;
  }
  if (entry.action === 'attachment_added') return `attached ${entry.toValue ?? 'a file'}`;
  if (entry.action === 'assigned') return 'changed the assignee';
  if (entry.action === 'jira_linked') return `linked Jira issue ${entry.toValue ?? ''}`.trim();
  if (entry.action === 'jira_sync_failed') return 'Jira sync failed';
  return `updated the ${prettyField(entry.field)}`;
}

function historyActor(entry: IssueDetail['history'][number]): string {
  if (entry.action === 'vendor_status_changed') return 'Vendor';
  if (entry.action === 'submitted_via_link') return 'Requester';
  return entry.actorName ?? 'System';
}

const linkOpen = ref(false);
const linkUrl = ref('');
const linkVendorMode = ref(false);
const linkLoading = ref(false);

async function createShareLink(enableVendor: boolean, fresh = false) {
  linkLoading.value = true;
  try {
    const result = enableVendor
      ? await api<CreatedShareLink>(`/issues/${issueId}/vendor-access`, { method: 'PATCH' })
      : await api<CreatedShareLink>(`/issues/${issueId}/share-link${fresh ? '?new=true' : ''}`, { method: 'POST' });
    linkUrl.value = `${window.location.origin}${result.path}`;
    linkVendorMode.value = enableVendor || Boolean(result.vendorEnabled);
    linkOpen.value = true;
  } catch (error) {
    toast.add({ title: 'Could not create link', description: apiErrorMessage(error), color: 'error', icon: 'i-lucide-alert-circle' });
  } finally {
    linkLoading.value = false;
  }
}

async function copyShareLink() {
  try {
    await navigator.clipboard.writeText(linkUrl.value);
    toast.add({ title: 'Link copied', color: 'success', icon: 'i-lucide-copy' });
  } catch {
    toast.add({ title: 'Could not copy', description: 'Select the link and copy it manually.', color: 'error' });
  }
}

onMounted(async () => {
  await Promise.all([load(), loadMeta()]);
});
</script>

<template>
  <div>
    <NuxtLink
      to="/"
      class="inline-flex items-center gap-1 rounded text-sm text-slate-600 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
    >
      <UIcon name="i-lucide-chevron-left" class="size-4" aria-hidden="true" />
      Back to issues
    </NuxtLink>

    <div v-if="loading" class="mt-6 space-y-4">
      <USkeleton class="h-8 w-2/3" />
      <USkeleton class="h-4 w-40" />
      <div class="grid gap-4 lg:grid-cols-3">
        <USkeleton class="h-64 lg:col-span-2" />
        <USkeleton class="h-64" />
      </div>
      <span class="sr-only" role="status">Loading issue</span>
    </div>

    <UAlert
      v-else-if="loadError || !issue"
      class="mt-6"
      color="error"
      variant="subtle"
      icon="i-lucide-alert-circle"
      title="Could not load this issue"
      :description="loadError"
    >
      <template #actions>
        <UButton label="Retry" color="error" variant="outline" size="sm" @click="load" />
        <UButton to="/" label="Back to issues" color="neutral" variant="ghost" size="sm" />
      </template>
    </UAlert>

    <template v-else>
      <div class="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-2">
            <span class="font-mono text-sm font-semibold text-slate-500">{{ issue.reference }}</span>
            <StatusBadge :status="issue.status" />
            <PriorityBadge :priority="issue.priority" />
          </div>
          <h1 class="mt-2 break-words text-2xl font-semibold tracking-tight text-slate-900">{{ issue.subject }}</h1>
          <p class="mt-1 text-sm text-slate-600">
            Requested by {{ issue.requesterName }} · {{ formatDate(issue.createdAt) }}
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <UButton
            v-if="isAgent && issue.status === 'draft'"
            label="Requester link"
            icon="i-lucide-link"
            color="neutral"
            variant="outline"
            :loading="linkLoading"
            @click="createShareLink(false)"
          />
          <UButton
            v-else-if="isAgent && issue.status !== 'resolved' && issue.status !== 'closed'"
            label="Vendor link"
            icon="i-lucide-share-2"
            color="neutral"
            variant="outline"
            :loading="linkLoading"
            @click="createShareLink(true)"
          />
          <UButton
            v-if="isAgent && (issue.status === 'draft' || issue.status === 'submitted')"
            label="New requester link"
            icon="i-lucide-refresh-cw"
            color="neutral"
            variant="ghost"
            :loading="linkLoading"
            @click="createShareLink(false, true)"
          />
          <UButton
            v-if="canEditDetails && isRequesterOwner"
            label="Edit issue"
            icon="i-lucide-pencil"
            color="neutral"
            variant="outline"
            @click="openEdit"
          />
        </div>
      </div>

      <UAlert
        v-if="issue.status === 'draft'"
        class="mt-4"
        color="info"
        variant="subtle"
        icon="i-lucide-hourglass"
        title="Waiting for requester details"
        description="Send the single-use requester link. The ticket moves to Submitted automatically when the requester saves the form."
      />

      <UAlert
        v-if="isFrozen"
        class="mt-4"
        color="neutral"
        variant="subtle"
        icon="i-lucide-lock"
        title="This ticket is locked"
        description="Resolved and cancelled tickets can no longer be changed."
      />

      <UAlert
        v-if="issue.jiraSyncStatus === 'failed'"
        class="mt-4"
        color="warning"
        variant="subtle"
        icon="i-lucide-alert-triangle"
        title="Jira sync failed"
        :description="issue.jiraSyncError ?? 'The issue was saved in the helpdesk but not posted to Jira.'"
      />
      <UAlert
        v-else-if="issue.jiraSyncStatus === 'pending'"
        class="mt-4"
        color="info"
        variant="subtle"
        icon="i-lucide-loader-circle"
        title="Sending to Jira…"
      />

      <div class="mt-6 grid gap-4 lg:grid-cols-3">
        <div class="space-y-4 lg:col-span-2">
          <section class="rounded-lg border border-slate-200 bg-white p-5 shadow-sm" aria-labelledby="description-heading">
            <h2 id="description-heading" class="text-sm font-semibold text-slate-900">Description</h2>
            <p class="mt-3 whitespace-pre-line break-words text-sm leading-relaxed text-slate-700">{{ issue.description }}</p>
          </section>

          <section v-if="issue.status !== 'draft'" class="rounded-lg border border-slate-200 bg-white p-5 shadow-sm" aria-labelledby="attachments-heading">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <h2 id="attachments-heading" class="text-sm font-semibold text-slate-900">
                Attachments <span class="font-normal text-slate-500">({{ issue.attachments.length }})</span>
              </h2>
            </div>

            <div v-if="canUpload" class="mt-3">
              <AttachmentDropzone :disabled="uploading" :uploading="uploading" @files="uploadAttachments" />
            </div>

            <p v-if="!issue.attachments.length" class="mt-3 text-sm text-slate-500">
              No files attached yet.
            </p>
            <ul v-else class="mt-3 divide-y divide-slate-100">
              <li v-for="attachment in issue.attachments" :key="attachment.id" class="flex items-center gap-3 py-3">
                <UIcon :name="attachmentIcon(attachment.mimeType)" class="size-5 shrink-0 text-slate-400" aria-hidden="true" />
                <div class="min-w-0 flex-1">
                  <p class="truncate text-sm font-medium text-slate-800">{{ attachment.filename }}</p>
                  <p class="text-xs text-slate-500">
                    {{ formatBytes(attachment.sizeBytes) }} · {{ attachment.uploadedByName ?? 'Unknown' }} ·
                    {{ formatDate(attachment.createdAt) }}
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
                  :title="`Download ${attachment.filename}`"
                  @click="downloadAttachment(attachment)"
                />
              </li>
            </ul>
          </section>

          <section class="rounded-lg border border-slate-200 bg-white p-5 shadow-sm" aria-labelledby="activity-heading">
            <h2 id="activity-heading" class="text-sm font-semibold text-slate-900">Activity</h2>
            <p v-if="!issue.history.length" class="mt-3 text-sm text-slate-500">No activity recorded.</p>
            <ol v-else class="mt-3 space-y-4">
              <li v-for="entry in issue.history" :key="entry.id" class="flex gap-3">
                <span class="mt-1.5 size-2 shrink-0 rounded-full bg-slate-300" aria-hidden="true" />
                <div class="min-w-0">
                  <p class="text-sm text-slate-700">
                    <span class="font-medium text-slate-900">{{ historyActor(entry) }}</span>
                    {{ historyText(entry) }}
                  </p>
                  <p class="text-xs text-slate-500">{{ formatDate(entry.createdAt) }}</p>
                </div>
              </li>
            </ol>
          </section>

          <section
            v-if="issue.comments.length || (isAgent && issue.status !== 'draft')"
            class="rounded-lg border border-slate-200 bg-white p-5 shadow-sm"
            aria-labelledby="comments-heading"
          >
            <div class="flex items-center justify-between gap-3">
              <h2 id="comments-heading" class="text-sm font-semibold text-slate-900">Notes &amp; updates</h2>
              <span v-if="issue.comments.length" class="text-xs text-slate-500">{{ issue.comments.length }}</span>
            </div>

            <form
              v-if="isAgent && issue.status !== 'draft'"
              class="mt-3 border-b border-slate-100 pb-4"
              @submit.prevent="addComment"
            >
              <UTextarea
                v-model="commentText"
                :rows="3"
                maxlength="2000"
                placeholder="Add a note about the fix, a finding, or the next step..."
                class="w-full"
                :disabled="commentSubmitting"
                aria-label="Add a note to this issue"
              />
              <div class="mt-2 flex flex-wrap items-center justify-between gap-3">
                <p v-if="commentError" class="text-xs text-red-600" role="alert">{{ commentError }}</p>
                <span v-else class="text-xs text-slate-500">{{ commentText.length }}/2000</span>
                <UButton
                  label="Add note"
                  icon="i-lucide-message-square-plus"
                  type="submit"
                  size="sm"
                  :loading="commentSubmitting"
                  :disabled="commentSubmitting || commentText.trim().length < 2"
                />
              </div>
            </form>

            <p v-if="!issue.comments.length" class="mt-3 text-sm text-slate-500">
              No notes yet. Use the box above to record what was checked or fixed.
            </p>
            <ul v-else class="mt-4 space-y-4">
              <li v-for="comment in issue.comments" :key="comment.id">
                <p class="text-sm font-medium text-slate-900">{{ comment.authorName }}</p>
                <p class="mt-1 whitespace-pre-line break-words text-sm text-slate-700">{{ comment.body }}</p>
                <p class="mt-1 text-xs text-slate-500">{{ formatDate(comment.createdAt) }}</p>
              </li>
            </ul>
          </section>
        </div>

        <aside class="space-y-4">
          <section class="rounded-lg border border-slate-200 bg-white p-5 shadow-sm" aria-labelledby="details-heading">
            <h2 id="details-heading" class="text-sm font-semibold text-slate-900">Details</h2>
            <dl class="mt-3 space-y-3 text-sm">
              <div class="flex items-center justify-between gap-3">
                <dt class="text-slate-500">Category</dt>
                <dd class="text-right font-medium text-slate-900">{{ issue.categoryName }}</dd>
              </div>
              <div class="flex items-center justify-between gap-3">
                <dt class="text-slate-500">Project</dt>
                <dd class="text-right font-medium text-slate-900">{{ issue.projectName ?? projectLabel(projects, issue.project) }}</dd>
              </div>
              <div class="flex items-center justify-between gap-3">
                <dt class="text-slate-500">Environment</dt>
                <dd class="text-right font-medium text-slate-900">{{ issue.environmentName }}</dd>
              </div>
              <div class="flex items-center justify-between gap-3">
                <dt class="text-slate-500">Priority</dt>
                <dd><PriorityBadge :priority="issue.priority" /></dd>
              </div>
              <div class="flex items-center justify-between gap-3">
                <dt class="text-slate-500">Assignee</dt>
                <dd class="text-right font-medium text-slate-900">{{ issue.assigneeName ?? 'Unassigned' }}</dd>
              </div>
              <div class="flex items-center justify-between gap-3">
                <dt class="text-slate-500">Requester</dt>
                <dd class="text-right font-medium text-slate-900">{{ issue.requesterName }}</dd>
              </div>
              <div class="flex items-center justify-between gap-3">
                <dt class="text-slate-500">Updated</dt>
                <dd class="text-right text-slate-700">{{ formatDate(issue.updatedAt) }}</dd>
              </div>
              <div v-if="issue.jiraSyncStatus === 'synced' && issue.jiraIssueUrl" class="flex items-center justify-between gap-3">
                <dt class="text-slate-500">Jira</dt>
                <dd>
                  <a
                    :href="issue.jiraIssueUrl"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="inline-flex items-center gap-1 rounded font-medium text-sky-700 hover:text-sky-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
                  >
                    {{ issue.jiraIssueKey }}
                    <UIcon name="i-lucide-external-link" class="size-3.5" aria-hidden="true" />
                  </a>
                </dd>
              </div>
            </dl>
          </section>

          <section
            v-if="isAgent && issue.status !== 'draft' && !isFrozen"
            class="rounded-lg border border-slate-200 bg-white p-5 shadow-sm"
            aria-labelledby="manage-heading"
          >
            <h2 id="manage-heading" class="text-sm font-semibold text-slate-900">Manage issue</h2>
            <p class="mt-1 text-xs text-slate-500">Changes are saved immediately and recorded in the activity log.</p>
            <div class="mt-4 space-y-4">
              <UFormField label="Status" name="status">
                <USelect
                  v-model="statusSelection"
                  :items="statusItems"
                  class="w-full"
                  :disabled="saving"
                  aria-label="Issue status"
                  @update:model-value="onStatusChange"
                />
              </UFormField>
              <UFormField label="Priority" name="priority">
                <USelect
                  v-model="prioritySelection"
                  :items="priorityItems"
                  class="w-full"
                  :disabled="saving"
                  aria-label="Issue priority"
                  @update:model-value="onPriorityChange"
                />
              </UFormField>
              <UFormField label="Project" name="project">
                <USelect
                  v-model="projectSelection"
                  :items="projectOptions"
                  class="w-full"
                  :disabled="saving"
                  aria-label="Issue project"
                  @update:model-value="onProjectChange"
                />
              </UFormField>
              <UFormField label="Environment" name="environment">
                <USelect
                  v-model="environmentSelection"
                  :items="environmentItems"
                  class="w-full"
                  :disabled="saving"
                  aria-label="Issue environment"
                  @update:model-value="onEnvironmentChange"
                />
              </UFormField>
              <UFormField label="Category" name="category">
                <USelect
                  v-model="categorySelection"
                  :items="categoryItems"
                  class="w-full"
                  :disabled="saving"
                  aria-label="Issue category"
                  @update:model-value="onCategoryChange"
                />
              </UFormField>
              <UFormField label="Assignee" name="assignee">
                <USelect
                  v-model="assigneeSelection"
                  :items="assigneeItems"
                  class="w-full"
                  :disabled="saving"
                  aria-label="Issue assignee"
                  @update:model-value="onAssigneeChange"
                />
              </UFormField>
            </div>
          </section>
        </aside>
      </div>

      <UModal v-model:open="editOpen" title="Edit issue" :dismissible="!editSubmitting">
        <template #body>
          <UAlert
            v-if="editError"
            class="mb-4"
            color="error"
            variant="subtle"
            icon="i-lucide-alert-circle"
            :title="editError"
            role="alert"
          />
          <UForm :schema="editSchema" :state="editState" class="space-y-4" @submit="saveEdit">
            <UFormField label="Subject" name="subject" required>
              <UInput v-model="editState.subject" class="w-full" :disabled="editSubmitting" />
            </UFormField>
            <UFormField label="Description" name="description" required>
              <UTextarea v-model="editState.description" :rows="7" class="w-full" :disabled="editSubmitting" />
            </UFormField>
            <div class="grid gap-4 sm:grid-cols-2">
              <UFormField label="Project" name="project" required>
                <USelect v-model="editState.project" :items="projectOptions" class="w-full" :disabled="editSubmitting" />
              </UFormField>
              <UFormField label="Environment" name="environment" required>
                <USelect
                  v-model="editState.environment"
                  :items="editEnvironmentItems"
                  class="w-full"
                  :disabled="editSubmitting"
                />
              </UFormField>
              <UFormField label="Category" name="categoryId" required>
                <USelect v-model="editState.categoryId" :items="editCategoryItems" class="w-full" :disabled="editSubmitting" />
              </UFormField>
              <UFormField label="Priority" name="priority" required>
                <USelect v-model="editState.priority" :items="priorityItems" class="w-full" :disabled="editSubmitting" />
              </UFormField>
            </div>
            <div class="flex justify-end gap-2 border-t border-slate-200 pt-4">
              <UButton label="Cancel" color="neutral" variant="ghost" type="button" :disabled="editSubmitting" @click="editOpen = false" />
              <UButton label="Save changes" type="submit" :loading="editSubmitting" :disabled="editSubmitting" />
            </div>
          </UForm>
        </template>
      </UModal>

      <UModal
        v-model:open="cancelOpen"
        title="Cancel ticket"
        :dismissible="!cancelSubmitting"
        @update:open="(open) => { if (!open) syncSelections(); }"
      >
        <template #body>
          <UAlert
            v-if="cancelError"
            class="mb-4"
            color="error"
            variant="subtle"
            icon="i-lucide-alert-circle"
            :title="cancelError"
            role="alert"
          />
          <UFormField
            label="Reason for cancellation"
            name="cancelReason"
            required
            help="Recorded in the activity log so the team knows why this ticket was cancelled."
          >
            <UTextarea
              v-model="cancelReason"
              :rows="4"
              class="w-full"
              :disabled="cancelSubmitting"
              placeholder="Explain why this ticket is being cancelled…"
            />
          </UFormField>
          <div class="mt-5 flex justify-end gap-2 border-t border-slate-200 pt-4">
            <UButton label="Keep ticket" color="neutral" variant="ghost" :disabled="cancelSubmitting" @click="cancelOpen = false" />
            <UButton label="Cancel ticket" color="error" :loading="cancelSubmitting" :disabled="cancelSubmitting" @click="confirmCancel" />
          </div>
        </template>
      </UModal>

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

      <UModal v-model:open="linkOpen" :title="!linkVendorMode ? 'Requester link' : 'Vendor link'">
        <template #body>
          <UAlert
            color="success"
            variant="subtle"
            icon="i-lucide-link"
            :title="!linkVendorMode ? 'Requester link ready' : 'Vendor link ready'"
            :description="
              !linkVendorMode
                ? 'Send this single-use link to the requester. It expires in 7 days, or when the ticket is resolved.'
                : 'Vendor access is now enabled on this same link. It expires in 30 days, or when the ticket is resolved.'
            "
          />
          <div class="mt-4 flex gap-2">
            <UInput :model-value="linkUrl" readonly class="w-full" :aria-label="!linkVendorMode ? 'Requester link' : 'Vendor link'" />
            <UButton label="Copy" icon="i-lucide-copy" @click="copyShareLink" />
          </div>
          <p class="mt-3 text-xs text-slate-500">
            This is the same ticket link. The requester link stops accepting input after submission; vendor access is an additional stage on the same URL.
          </p>
          <div class="mt-5 flex justify-end">
            <UButton label="Done" @click="linkOpen = false" />
          </div>
        </template>
      </UModal>
    </template>
  </div>
</template>
