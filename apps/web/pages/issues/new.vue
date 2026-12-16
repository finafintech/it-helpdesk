<script setup lang="ts">
import { z } from 'zod';
import type { Category, Environment, IssueDetail, JiraAvailability, Project, ProjectSummary } from '~/types';

const api = useApi();
const toast = useToast();

const categories = ref<Category[]>([]);
const projects = ref<ProjectSummary[]>([]);
const projectOptions = computed(() => activeProjectOptions(projects.value));
const categoriesLoading = ref(true);
const jiraAvailability = ref<JiraAvailability[]>([]);
const submitting = ref(false);
const errorMessage = ref('');
const files = ref<File[]>([]);
const MAX_FILE_BYTES = 10 * 1024 * 1024;

const schema = z.object({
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

const state = reactive<{
  subject: string;
  description: string;
  categoryId?: number;
  priority: 'low' | 'medium' | 'high' | 'critical';
  environment: Environment;
  project: Project;
  createInJira: boolean;
}>({
  subject: '',
  description: '',
  categoryId: undefined,
  priority: 'medium',
  environment: 'production',
  project: '',
  createInJira: false,
});

const categoryItems = computed(() =>
  categories.value
    .filter((category) => category.project === state.project)
    .map((category) => ({ label: category.name, value: category.id })),
);
const environmentItems = computed(() =>
  (projects.value.find((project) => project.key === state.project)?.environments ?? []).map((environment) => ({
    label: environment.name,
    value: environment.key,
  })),
);
const priorityItems = [
  { label: 'Low', value: 'low' },
  { label: 'Medium', value: 'medium' },
  { label: 'High', value: 'high' },
  { label: 'Critical', value: 'critical' },
];

const selectedJira = computed(() => jiraAvailability.value.find((item) => item.project === state.project));
const jiraAvailable = computed(() => Boolean(selectedJira.value?.available));
const jiraTarget = computed(() => selectedJira.value?.projectKey ?? '');

watch(
  () => state.project,
  () => {
    if (!jiraAvailable.value) state.createInJira = false;
    if (!categoryItems.value.some((item) => item.value === state.categoryId)) {
      state.categoryId = categoryItems.value[0]?.value;
    }
    if (!environmentItems.value.some((item) => item.value === state.environment)) {
      state.environment = environmentItems.value[0]?.value ?? '';
    }
  },
);

onMounted(async () => {
  const [categoryResult, jiraResult, projectResult] = await Promise.allSettled([
    api<Category[]>('/categories'),
    api<JiraAvailability[]>('/jira/availability'),
    api<ProjectSummary[]>('/projects'),
  ]);

  if (categoryResult.status === 'fulfilled') {
    categories.value = categoryResult.value;
    if (!state.categoryId) state.categoryId = categoryItems.value[0]?.value;
  } else {
    errorMessage.value = apiErrorMessage(categoryResult.reason);
  }

  if (projectResult.status === 'fulfilled') {
    projects.value = projectResult.value;
    state.project = projectOptions.value[0]?.value ?? '';
    if (!projects.value.length) errorMessage.value = 'No active projects. Ask an administrator to activate a project.';
    if (!environmentItems.value.some((item) => item.value === state.environment)) {
      state.environment = environmentItems.value[0]?.value ?? '';
    }
  }

  if (projectResult.status === 'rejected') errorMessage.value = apiErrorMessage(projectResult.reason);

  // Jira is optional: a failure here must not block the helpdesk form.
  if (jiraResult.status === 'fulfilled') jiraAvailability.value = jiraResult.value;

  categoriesLoading.value = false;
});

function addFiles(incoming: File[]): number {
  let added = 0;
  for (const file of incoming) {
    if (file.size > MAX_FILE_BYTES) {
      toast.add({
        title: 'File too large',
        description: `${file.name} is over 10 MB.`,
        color: 'error',
        icon: 'i-lucide-alert-circle',
      });
      continue;
    }
    files.value.push(file);
    added += 1;
  }
  return added;
}

function removeFile(index: number) {
  files.value.splice(index, 1);
}

async function onSubmit() {
  submitting.value = true;
  errorMessage.value = '';
  try {
    const issue = await api<IssueDetail>('/issues', {
      method: 'POST',
      body: { ...state, createInJira: state.createInJira && jiraAvailable.value },
    });

    let failedUploads = 0;
    for (const file of files.value) {
      const body = new FormData();
      body.append('file', file);
      try {
        await api(`/issues/${issue.id}/attachments`, { method: 'POST', body });
      } catch {
        failedUploads += 1;
      }
    }

    if (issue.jiraSyncStatus === 'failed') {
      toast.add({
        title: `${issue.reference} saved, but Jira sync failed`,
        description: issue.jiraSyncError ?? 'The issue was stored locally.',
        color: 'warning',
        icon: 'i-lucide-alert-triangle',
      });
    } else if (issue.jiraSyncStatus === 'synced') {
      toast.add({
        title: `${issue.reference} created and linked to Jira`,
        description: issue.jiraIssueKey ?? undefined,
        color: 'success',
        icon: 'i-lucide-check-circle-2',
      });
    } else {
      toast.add({ title: `${issue.reference} created`, color: 'success', icon: 'i-lucide-check-circle-2' });
    }
    if (failedUploads) {
      toast.add({
        title: `${failedUploads} attachment${failedUploads === 1 ? '' : 's'} could not be uploaded`,
        description: 'The issue was created. Add the file from the issue page.',
        color: 'warning',
        icon: 'i-lucide-alert-triangle',
      });
    }
    await navigateTo(`/issues/${issue.id}`);
  } catch (error) {
    errorMessage.value = apiErrorMessage(error);
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <div class="mx-auto max-w-3xl">
    <div class="mb-6">
      <NuxtLink
        to="/"
        class="inline-flex items-center gap-1 rounded text-sm text-slate-600 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
      >
        <UIcon name="i-lucide-chevron-left" class="size-4" aria-hidden="true" />
        Back to issues
      </NuxtLink>
      <h1 class="mt-3 text-2xl font-semibold tracking-tight text-slate-900">New issue</h1>
      <p class="mt-1 text-sm text-slate-600">Describe the problem and the helpdesk will pick it up.</p>
    </div>

    <UAlert
      v-if="errorMessage"
      class="mb-5"
      color="error"
      variant="subtle"
      icon="i-lucide-alert-circle"
      title="Could not create the issue"
      :description="errorMessage"
      role="alert"
    />

    <div class="rounded-lg border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <UForm :schema="schema" :state="state" class="space-y-5" @submit="onSubmit">
        <UFormField label="Subject" name="subject" required>
          <UInput
            v-model="state.subject"
            placeholder="Short summary of the problem"
            class="w-full"
            :disabled="submitting"
            autocomplete="off"
          />
        </UFormField>

        <UFormField label="Attachments (optional)">
          <div class="space-y-2">
            <AttachmentDropzone :disabled="submitting" @files="(incoming) => addFiles(incoming)" />
            <ul v-if="files.length" class="divide-y divide-slate-100 overflow-hidden rounded-md border border-slate-200">
              <li v-for="(file, index) in files" :key="`${file.name}-${index}`" class="flex items-center gap-3 px-3 py-2">
                <UIcon name="i-lucide-file" class="size-4 shrink-0 text-slate-400" aria-hidden="true" />
                <span class="min-w-0 flex-1 truncate text-sm text-slate-700">
                  {{ file.name }} <span class="text-xs text-slate-500">({{ formatBytes(file.size) }})</span>
                </span>
                <UButton
                  icon="i-lucide-x"
                  color="neutral"
                  variant="ghost"
                  size="sm"
                  :aria-label="`Remove ${file.name}`"
                  :title="`Remove ${file.name}`"
                  @click="removeFile(index)"
                />
              </li>
            </ul>
          </div>
        </UFormField>

        <UFormField
          label="Description"
          name="description"
          required
          help="Include what happened, any error messages, and steps to reproduce."
        >
          <UTextarea
            v-model="state.description"
            :rows="8"
            placeholder="What were you doing, what did you expect, and what happened?"
            class="w-full"
            :disabled="submitting"
          />
        </UFormField>

        <div class="grid gap-5 sm:grid-cols-2">
          <UFormField label="Project" name="project" required help="The system or programme this issue belongs to.">
            <USelect v-model="state.project" :items="projectOptions" class="w-full" :disabled="submitting" />
          </UFormField>

          <UFormField label="Environment" name="environment" required help="Where the issue occurs.">
            <USelect v-model="state.environment" :items="environmentItems" class="w-full" :disabled="submitting" />
          </UFormField>
        </div>

        <div v-if="jiraAvailable" class="rounded-md border border-slate-200 bg-slate-50 p-4">
          <UCheckbox
            v-model="state.createInJira"
            label="Also create this issue in Jira"
            :disabled="submitting"
          />
          <p class="mt-1 text-xs text-slate-500">
            Posts to the configured Jira project <span class="font-mono">{{ jiraTarget }}</span>. The helpdesk keeps the
            issue even if Jira is unavailable.
          </p>
        </div>
        <p v-else class="flex items-start gap-2 text-xs text-slate-500">
          <UIcon name="i-lucide-plug" class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>
            Jira is not configured for {{ projectLabel(projects, state.project) }}. This issue will only be stored in the
            helpdesk.
          </span>
        </p>

        <div class="grid gap-5 sm:grid-cols-2">
          <UFormField label="Category" name="categoryId" required>
            <USelect
              v-model="state.categoryId"
              :items="categoryItems"
              :loading="categoriesLoading"
              placeholder="Choose a category"
              class="w-full"
              :disabled="submitting || categoriesLoading"
            />
          </UFormField>

          <UFormField label="Priority" name="priority" required help="Choose how urgent this is for your work.">
            <USelect v-model="state.priority" :items="priorityItems" class="w-full" :disabled="submitting" />
          </UFormField>
        </div>

        <div class="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-5">
          <UButton to="/" label="Cancel" color="neutral" variant="ghost" :disabled="submitting" />
          <UButton type="submit" label="Submit issue" icon="i-lucide-send" :loading="submitting" :disabled="submitting" />
        </div>
      </UForm>
    </div>
  </div>
</template>
