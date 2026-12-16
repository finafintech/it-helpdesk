<script setup lang="ts">
import { z } from 'zod';
import type { EnvironmentOption, ProjectSummary } from '~/types';

definePageMeta({ middleware: 'admin' });

const api = useApi();
const toast = useToast();

const projects = ref<ProjectSummary[]>([]);
const loading = ref(true);
const loadError = ref('');
const modalOpen = ref(false);
const editingId = ref<number | null>(null);
const formProject = ref('');
const creatingProject = ref(false);
const togglingProject = ref<string | null>(null);
const saving = ref(false);
const formError = ref('');
const togglingId = ref<number | null>(null);

const schema = z.object({
  name: z.string().trim().min(2, 'Use at least 2 characters').max(80, 'Keep the name under 80 characters'),
});
const state = reactive({ name: '', isActive: true });

async function load() {
  loading.value = true;
  loadError.value = '';
  try {
    projects.value = await api<ProjectSummary[]>('/projects', { query: { includeInactive: 'true' } });
  } catch (error) {
    loadError.value = apiErrorMessage(error);
  } finally {
    loading.value = false;
  }
}

function openNew(project?: string) {
  creatingProject.value = project === undefined;
  editingId.value = null;
  formProject.value = project ?? '';
  state.name = '';
  state.isActive = true;
  formError.value = '';
  modalOpen.value = true;
}

function openEdit(project: string, environment: EnvironmentOption) {
  creatingProject.value = false;
  editingId.value = environment.id;
  formProject.value = project;
  state.name = environment.name;
  state.isActive = environment.isActive;
  formError.value = '';
  modalOpen.value = true;
}

async function save() {
  saving.value = true;
  formError.value = '';
  try {
    if (creatingProject.value) {
      await api('/projects', { method: 'POST', body: { name: state.name } });
    } else if (editingId.value) {
      await api(`/projects/environments/${editingId.value}`, {
        method: 'PATCH',
        body: { name: state.name, isActive: state.isActive },
      });
    } else {
      await api(`/projects/${formProject.value}/environments`, {
        method: 'POST',
        body: { name: state.name },
      });
    }
    modalOpen.value = false;
    await load();
    toast.add({
      title: creatingProject.value ? 'Project created' : editingId.value ? 'Environment updated' : 'Environment created',
      color: 'success',
      icon: 'i-lucide-check-circle-2',
    });
  } catch (error) {
    formError.value = apiErrorMessage(error);
  } finally {
    saving.value = false;
  }
}

async function toggleActive(environment: EnvironmentOption) {
  togglingId.value = environment.id;
  try {
    await api(`/projects/environments/${environment.id}`, {
      method: 'PATCH',
      body: { isActive: !environment.isActive },
    });
    await load();
    toast.add({
      title: environment.isActive ? 'Environment deactivated' : 'Environment activated',
      color: 'success',
      icon: 'i-lucide-check-circle-2',
    });
  } catch (error) {
    toast.add({ title: 'Update failed', description: apiErrorMessage(error), color: 'error', icon: 'i-lucide-alert-circle' });
  } finally {
    togglingId.value = null;
  }
}

async function toggleProject(project: ProjectSummary) {
  togglingProject.value = project.key;
  try {
    await api(`/projects/${encodeURIComponent(project.key)}`, {
      method: 'PATCH',
      body: { isActive: !project.isActive },
    });
    await load();
    toast.add({ title: project.isActive ? 'Project deactivated' : 'Project activated', color: 'success', icon: 'i-lucide-check-circle-2' });
  } catch (error) {
    toast.add({ title: 'Update failed', description: apiErrorMessage(error), color: 'error', icon: 'i-lucide-alert-circle' });
  } finally {
    togglingProject.value = null;
  }
}

onMounted(load);
</script>

<template>
  <div>
    <div class="page-header">
      <div>
        <p class="page-eyebrow">Settings</p>
        <h1 class="text-2xl font-semibold tracking-tight text-slate-900">Projects</h1>
        <p class="mt-1 text-sm text-slate-600">
          Manage projects and their environments. Create a project here, then add its environments below.
        </p>
      </div>
      <UButton label="New project" icon="i-lucide-folder-plus" size="lg" @click="openNew()" />
    </div>

    <div v-if="loading" class="mt-6 space-y-2 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <USkeleton v-for="n in 4" :key="n" class="h-12 w-full" />
      <span class="sr-only" role="status">Loading projects</span>
    </div>

    <UAlert
      v-else-if="loadError"
      class="mt-6"
      color="error"
      variant="subtle"
      icon="i-lucide-alert-circle"
      title="Could not load projects"
      :description="loadError"
    >
      <template #actions>
        <UButton label="Retry" color="error" variant="outline" size="sm" @click="load" />
      </template>
    </UAlert>

    <div v-else class="mt-6 space-y-4">
      <div v-if="!projects.length" class="surface-card px-6 py-12 text-center">
        <UIcon name="i-lucide-folder-plus" class="size-10 text-sky-700" aria-hidden="true" />
        <h2 class="mt-3 text-lg font-semibold">Create your first project</h2>
        <p class="mt-2 text-sm text-slate-600">Projects group related work. Each project can have its own environments.</p>
        <UButton class="mt-5" label="New project" icon="i-lucide-plus" @click="openNew()" />
      </div>
      <section
        v-for="project in projects"
        :key="project.key"
        class="surface-card"
        :aria-labelledby="`project-${project.key}-heading`"
      >
        <div class="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 bg-slate-50/70 p-5">
          <div>
            <div class="flex flex-wrap items-center gap-2">
              <UIcon name="i-lucide-folder" class="size-5 shrink-0 text-sky-700" aria-hidden="true" />
              <h2 :id="`project-${project.key}-heading`" class="break-words text-lg font-semibold text-slate-900">{{ project.name }}</h2>
              <UBadge :color="project.isActive ? 'success' : 'neutral'" variant="subtle" :label="project.isActive ? 'Active' : 'Inactive'" size="sm" />
            </div>
            <p class="mt-0.5 text-xs text-slate-500">{{ project.environments.length }} environment{{ project.environments.length === 1 ? '' : 's' }}</p>
            <p v-if="!project.isActive" class="mt-1 text-sm text-slate-600">Inactive. Existing issues and environments are preserved.</p>
          </div>
          <div class="flex flex-wrap gap-2">
            <UButton
              :label="project.isActive ? 'Deactivate project' : 'Activate project'"
              :loading="togglingProject === project.key"
              :disabled="togglingProject !== null"
              color="neutral"
              variant="outline"
              size="sm"
              @click="toggleProject(project)"
            />
            <UButton label="New environment" icon="i-lucide-plus" color="neutral" variant="outline" size="sm" :disabled="!project.isActive || togglingProject !== null" @click="openNew(project.key)" />
          </div>
        </div>

        <p v-if="!project.environments.length" class="p-4 text-sm text-slate-500">
          {{ project.isActive ? 'No environments yet. Use New environment to add one to this project.' : 'Activate this project before adding environments.' }}
        </p>
        <ul v-else class="divide-y divide-slate-100" :aria-label="`${project.name} environments`">
          <li
            v-for="environment in project.environments"
            :key="environment.id"
            class="flex flex-wrap items-center gap-3 px-5 py-4"
          >
            <div class="min-w-0 flex-1">
              <p class="break-words text-sm font-medium text-slate-900">{{ environment.name }}</p>
              <p class="mt-0.5 break-all font-mono text-xs text-slate-500">{{ environment.key }}</p>
            </div>
            <UBadge
              :color="environment.isActive ? 'success' : 'neutral'"
              variant="subtle"
              :label="environment.isActive ? 'Active' : 'Inactive'"
              size="sm"
            />
            <div class="flex gap-1">
              <UButton label="Edit" icon="i-lucide-pencil" color="neutral" variant="ghost" size="sm" @click="openEdit(project.key, environment)" />
              <UButton
                :label="environment.isActive ? 'Deactivate' : 'Activate'"
                :loading="togglingId === environment.id"
                :disabled="togglingId === environment.id"
                color="neutral"
                variant="ghost"
                size="sm"
                @click="toggleActive(environment)"
              />
            </div>
          </li>
        </ul>
      </section>
    </div>

    <UModal v-model:open="modalOpen" :title="creatingProject ? 'New project' : editingId ? 'Edit environment' : 'New environment'" :dismissible="!saving" :close="!saving">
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
        <UForm :schema="schema" :state="state" class="space-y-4" @submit="save">
          <UFormField v-if="!creatingProject" label="Project" name="project">
            <UInput :model-value="projects.find((project) => project.key === formProject)?.name ?? formProject" disabled class="w-full" />
          </UFormField>
          <UFormField
            :label="creatingProject ? 'Project name' : 'Environment name'"
            name="name"
            required
            help="The internal key is generated once and never changes."
          >
            <UInput v-model="state.name" :placeholder="creatingProject ? 'e.g. Customer Portal' : 'e.g. Staging'" class="w-full" :disabled="saving" />
          </UFormField>
          <UFormField v-if="editingId" label="Active" name="isActive" help="Inactive environments stay on existing issues but cannot be selected for new ones.">
            <USwitch v-model="state.isActive" :disabled="saving" />
          </UFormField>
          <div class="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <UButton label="Cancel" color="neutral" variant="ghost" type="button" :disabled="saving" @click="modalOpen = false" />
            <UButton :label="creatingProject ? 'Create project' : editingId ? 'Save changes' : 'Create environment'" type="submit" :loading="saving" :disabled="saving" />
          </div>
        </UForm>
      </template>
    </UModal>
  </div>
</template>
