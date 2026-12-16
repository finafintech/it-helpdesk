<script setup lang="ts">
import { z } from 'zod';
import type { JiraEncryptionKeyStatus, JiraSettings, Project, ProjectSummary } from '~/types';

definePageMeta({ middleware: 'admin' });

const api = useApi();
const toast = useToast();
const projects = ref<ProjectSummary[]>([]);

const settings = ref<JiraSettings[]>([]);
const loading = ref(true);
const loadError = ref('');
const modalOpen = ref(false);
const editingProject = ref<Project | null>(null);
const saving = ref(false);
const formError = ref('');
const showToken = ref(false);
const keyStatus = ref<JiraEncryptionKeyStatus | null>(null);
const keyModalOpen = ref(false);
const savingKey = ref(false);
const keyError = ref('');
const showKey = ref(false);
const keyForm = reactive({ key: '' });

const authItems = [
  { label: 'Basic (email + API token)', value: 'basic' },
  { label: 'Bearer (personal access token)', value: 'bearer' },
];

const form = reactive({
  baseUrl: '',
  projectKey: '',
  issueType: 'Task',
  authType: 'basic' as 'basic' | 'bearer',
  email: '',
  apiToken: '',
  isEnabled: true,
});

const schema = z
  .object({
    baseUrl: z.string().trim().url('Enter a full URL, including https://').max(500),
    projectKey: z
      .string()
      .trim()
      .min(1, 'Enter the Jira project key')
      .max(30)
      .regex(/^[A-Za-z][A-Za-z0-9_]*$/, 'Use letters, numbers and underscores'),
    issueType: z.string().trim().min(1, 'Enter an issue type').max(50),
    authType: z.enum(['basic', 'bearer']),
    email: z.string().trim().max(254),
    apiToken: z.string().max(4000),
    isEnabled: z.boolean(),
  })
  .superRefine((value, ctx) => {
    if (value.authType === 'basic' && !z.string().email().safeParse(value.email).success) {
      ctx.addIssue({ code: 'custom', path: ['email'], message: 'Enter a valid email for basic authentication' });
    }
  });

const editingSettings = computed(() => settings.value.find((item) => item.project === editingProject.value));

async function load() {
  loading.value = true;
  loadError.value = '';
  try {
    settings.value = await api<JiraSettings[]>('/jira/settings');
    projects.value = await api<ProjectSummary[]>('/projects', { query: { includeInactive: 'true' } });
    keyStatus.value = await api<JiraEncryptionKeyStatus>('/jira/settings/encryption-key');
  } catch (error) {
    loadError.value = apiErrorMessage(error);
  } finally {
    loading.value = false;
  }
}

function openSettings(project: Project) {
  const existing = settings.value.find((item) => item.project === project);
  editingProject.value = project;
  form.baseUrl = existing?.baseUrl ?? '';
  form.projectKey = existing?.projectKey ?? '';
  form.issueType = existing?.issueType ?? 'Task';
  form.authType = existing?.authType ?? 'basic';
  form.email = existing?.authEmail ?? '';
  form.apiToken = '';
  form.isEnabled = existing?.isEnabled ?? true;
  formError.value = '';
  showToken.value = false;
  modalOpen.value = true;
}

function openKeyModal() {
  keyForm.key = '';
  keyError.value = '';
  showKey.value = false;
  keyModalOpen.value = true;
}

function generateKey() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  keyForm.key = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  showKey.value = true;
}

async function saveKey() {
  savingKey.value = true;
  keyError.value = '';
  try {
    keyStatus.value = await api<JiraEncryptionKeyStatus>('/jira/settings/encryption-key', {
      method: 'PUT',
      body: { key: keyForm.key.trim() },
    });
    keyModalOpen.value = false;
    toast.add({ title: 'Jira encryption key saved', color: 'success', icon: 'i-lucide-check-circle-2' });
  } catch (error) {
    keyError.value = apiErrorMessage(error);
  } finally {
    savingKey.value = false;
  }
}

async function save() {
  if (!editingProject.value) return;
  saving.value = true;
  formError.value = '';
  try {
    const body: Record<string, unknown> = {
      baseUrl: form.baseUrl.trim(),
      projectKey: form.projectKey.trim(),
      issueType: form.issueType.trim(),
      authType: form.authType,
      email: form.authType === 'basic' ? form.email.trim() : null,
      isEnabled: form.isEnabled,
    };
    if (form.apiToken.trim()) body.apiToken = form.apiToken.trim();

    await api(`/jira/settings/${editingProject.value}`, { method: 'PUT', body });
    modalOpen.value = false;
    await load();
    toast.add({ title: 'Jira settings saved', color: 'success', icon: 'i-lucide-check-circle-2' });
  } catch (error) {
    formError.value = apiErrorMessage(error);
  } finally {
    saving.value = false;
  }
}

onMounted(load);
</script>

<template>
  <div>
    <div class="page-header">
      <div>
        <p class="page-eyebrow">Settings</p>
        <h1 class="text-2xl font-semibold tracking-tight text-slate-900">Jira projects</h1>
        <p class="mt-1 text-sm text-slate-600">
          Each helpdesk project can post to its own Jira project with its own token.
        </p>
      </div>
    </div>

    <UAlert
      class="mt-5"
      color="info"
      variant="subtle"
      icon="i-lucide-shield-check"
      title="Tokens are encrypted at rest"
      description="Saved tokens are never returned by the API. Tokens are encrypted with the encryption key configured below."
    />

    <div class="mt-5 rounded-lg border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p class="text-sm font-semibold text-slate-900">Jira encryption key</p>
          <p class="mt-1 text-xs text-slate-500">
            Required before saving a Jira token. The key is encrypted before it is stored.
          </p>
        </div>
        <div class="flex items-center gap-3">
          <UBadge
            :color="keyStatus?.configured ? 'success' : 'warning'"
            variant="subtle"
            :label="keyStatus?.configured ? 'Configured' : 'Not configured'"
            size="sm"
          />
          <UButton
            :label="keyStatus?.configured ? 'Update key' : 'Set key'"
            icon="i-lucide-key-round"
            color="neutral"
            variant="outline"
            size="sm"
            @click="openKeyModal"
          />
        </div>
      </div>
      <p v-if="keyStatus?.source === 'environment'" class="mt-3 text-xs text-slate-500">
        Currently using JIRA_ENCRYPTION_KEY from the server environment. Saving a key here overrides it.
      </p>
    </div>

    <div v-if="loading" class="mt-6 space-y-2 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <USkeleton v-for="n in 3" :key="n" class="h-14 w-full" />
      <span class="sr-only" role="status">Loading Jira settings</span>
    </div>

    <UAlert
      v-else-if="loadError"
      class="mt-6"
      color="error"
      variant="subtle"
      icon="i-lucide-alert-circle"
      title="Could not load Jira settings"
      :description="loadError"
    >
      <template #actions>
        <UButton label="Retry" color="error" variant="outline" size="sm" @click="load" />
      </template>
    </UAlert>

    <div v-else class="mt-6 overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
      <table class="min-w-full divide-y divide-slate-200">
        <caption class="sr-only">Jira configuration by helpdesk project</caption>
        <thead class="bg-slate-50">
          <tr>
            <th scope="col" class="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">Project</th>
            <th scope="col" class="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">Jira</th>
            <th scope="col" class="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">Auth</th>
            <th scope="col" class="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">Status</th>
            <th scope="col" class="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-500">Actions</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100">
          <tr v-for="item in settings" :key="item.project" class="hover:bg-slate-50">
            <td class="px-4 py-4 text-sm font-medium text-slate-900">{{ projectLabel(projects, item.project) }}</td>
            <td class="px-4 py-4 text-sm text-slate-600">
              <template v-if="item.configured">
                <p class="font-mono text-xs text-slate-800">{{ item.projectKey }}</p>
                <p class="mt-0.5 break-all text-xs text-slate-500">{{ item.baseUrl }}</p>
              </template>
              <span v-else class="text-slate-500">Not configured</span>
            </td>
            <td class="px-4 py-4 text-sm text-slate-600">
              <template v-if="item.configured">
                {{ item.authType === 'basic' ? 'Basic' : 'Bearer' }}
                <span v-if="item.authEmail" class="block text-xs text-slate-500">{{ item.authEmail }}</span>
              </template>
              <span v-else>—</span>
            </td>
            <td class="px-4 py-4">
              <UBadge
                :color="!item.configured ? 'neutral' : item.isEnabled ? 'success' : 'warning'"
                variant="subtle"
                :label="!item.configured ? 'Not configured' : item.isEnabled ? 'Enabled' : 'Disabled'"
                size="sm"
              />
            </td>
            <td class="px-4 py-4 text-right">
              <UButton
                :label="item.configured ? 'Configure' : 'Set up'"
                :icon="item.configured ? 'i-lucide-settings' : 'i-lucide-plus'"
                color="neutral"
                variant="outline"
                size="sm"
                @click="openSettings(item.project)"
              />
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <UModal
      v-model:open="modalOpen"
      :title="editingProject ? `Jira settings · ${projectLabel(projects, editingProject)}` : 'Jira settings'"
      :dismissible="!saving"
    >
      <template #body>
        <UAlert
          v-if="formError"
          class="mb-4"
          color="error"
          variant="subtle"
          icon="i-lucide-alert-circle"
          :title="formError"
          role="alert"
        />
        <UForm :schema="schema" :state="form" class="space-y-4" @submit="save">
          <UFormField label="Jira base URL" name="baseUrl" required help="For example https://your-org.atlassian.net">
            <UInput v-model="form.baseUrl" placeholder="https://your-org.atlassian.net" class="w-full" :disabled="saving" />
          </UFormField>

          <div class="grid gap-4 sm:grid-cols-2">
            <UFormField label="Jira project key" name="projectKey" required help="For example DIG or CBS.">
              <UInput v-model="form.projectKey" placeholder="DIG" class="w-full" :disabled="saving" />
            </UFormField>
            <UFormField label="Issue type" name="issueType" required help="Must exist in the Jira project.">
              <UInput v-model="form.issueType" placeholder="Task" class="w-full" :disabled="saving" />
            </UFormField>
          </div>

          <UFormField label="Authentication" name="authType" required>
            <USelect v-model="form.authType" :items="authItems" class="w-full" :disabled="saving" />
          </UFormField>

          <UFormField v-if="form.authType === 'basic'" label="Account email" name="email" required>
            <UInput v-model="form.email" type="email" autocomplete="off" class="w-full" :disabled="saving" />
          </UFormField>

          <UFormField
            :label="form.authType === 'basic' ? 'API token' : 'Personal access token'"
            name="apiToken"
            :required="!editingSettings?.configured"
            :help="
              editingSettings?.configured
                ? 'Leave blank to keep the current token. Enter a new value to replace it.'
                : 'Required for a new Jira connection.'
            "
          >
            <UInput
              v-model="form.apiToken"
              :type="showToken ? 'text' : 'password'"
              autocomplete="new-password"
              placeholder="••••••••"
              class="w-full"
              :disabled="saving"
            >
              <template #trailing>
                <UButton
                  :icon="showToken ? 'i-lucide-eye-off' : 'i-lucide-eye'"
                  color="neutral"
                  variant="link"
                  size="sm"
                  :aria-label="showToken ? 'Hide token' : 'Show token'"
                  :padded="false"
                  @click="showToken = !showToken"
                />
              </template>
            </UInput>
          </UFormField>

          <UFormField label="Enabled" name="isEnabled" help="Disabled projects cannot be selected for Jira posting.">
            <USwitch v-model="form.isEnabled" :disabled="saving" />
          </UFormField>

          <div class="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <UButton label="Cancel" color="neutral" variant="ghost" type="button" :disabled="saving" @click="modalOpen = false" />
            <UButton label="Save settings" type="submit" :loading="saving" :disabled="saving" />
          </div>
        </UForm>
      </template>
    </UModal>

    <UModal v-model:open="keyModalOpen" title="Jira encryption key" :dismissible="!savingKey">
      <template #body>
        <UAlert
          v-if="keyError"
          class="mb-4"
          color="error"
          variant="subtle"
          icon="i-lucide-alert-circle"
          :title="keyError"
          role="alert"
        />
        <p class="text-sm text-slate-600">
          Paste a 32-byte key as 64 hex characters or base64. Changing the key makes existing saved Jira
          tokens unreadable, so re-save each token afterward.
        </p>
        <UFormField label="Encryption key" class="mt-4">
          <UInput
            v-model="keyForm.key"
            :type="showKey ? 'text' : 'password'"
            autocomplete="new-password"
            placeholder="64 hex characters or base64"
            class="w-full font-mono"
            :disabled="savingKey"
          >
            <template #trailing>
              <UButton
                :icon="showKey ? 'i-lucide-eye-off' : 'i-lucide-eye'"
                color="neutral"
                variant="link"
                size="sm"
                :aria-label="showKey ? 'Hide key' : 'Show key'"
                :padded="false"
                @click="showKey = !showKey"
              />
            </template>
          </UInput>
        </UFormField>
        <div class="mt-4 flex flex-wrap items-center justify-between gap-2">
          <UButton label="Generate key" icon="i-lucide-wand-sparkles" color="neutral" variant="outline" size="sm" @click="generateKey" />
          <div class="flex gap-2">
            <UButton label="Cancel" color="neutral" variant="ghost" :disabled="savingKey" @click="keyModalOpen = false" />
            <UButton label="Save key" :loading="savingKey" :disabled="savingKey || !keyForm.key.trim()" @click="saveKey" />
          </div>
        </div>
      </template>
    </UModal>
  </div>
</template>
