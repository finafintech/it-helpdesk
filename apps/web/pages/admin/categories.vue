<script setup lang="ts">
import { z } from 'zod';
import type { Category, Project, ProjectSummary } from '~/types';

definePageMeta({ middleware: 'admin' });

const api = useApi();
const toast = useToast();
const projects = ref<ProjectSummary[]>([]);
const owners = ref<User[]>([]);
const ownerOptions = computed(() => owners.value.map(owner => ({ label: `${owner.name} (${roleLabel(owner.role)})`, value: owner.id })));
const projectOptions = computed(() => activeProjectOptions(projects.value));
const projectGroups = computed(() => projects.value.map(project => ({
  ...project,
  categories: categories.value.filter(category => category.project === project.key),
})).filter(project => project.categories.length));

const categories = ref<Category[]>([]);
const loading = ref(true);
const loadError = ref('');
const modalOpen = ref(false);
const editingId = ref<number | null>(null);
const saving = ref(false);
const formError = ref('');
const togglingId = ref<number | null>(null);

const schema = z.object({
  name: z.string().trim().min(2, 'Use at least 2 characters').max(80, 'Keep the name under 80 characters'),
  description: z.string().trim().max(500, 'Keep the description under 500 characters'),
  project: z.string().trim().min(1, 'Choose a project').max(80),
});
const state = reactive<{ name: string; description: string; isActive: boolean; project: Project; ownerId: number | null }>({
  name: '',
  description: '',
  isActive: true,
  project: '',
  ownerId: null,
});

async function load() {
  loading.value = true;
  loadError.value = '';
  try {
    categories.value = await api<Category[]>('/categories', { query: { includeInactive: 'true' } });
    projects.value = await api<ProjectSummary[]>('/projects', { query: { includeInactive: 'true' } });
    owners.value = await api<User[]>('/users/owners');
  } catch (error) {
    loadError.value = apiErrorMessage(error);
  } finally {
    loading.value = false;
  }
}

function openNew() {
  editingId.value = null;
  state.name = '';
  state.description = '';
  state.ownerId = null;
  state.isActive = true;
  state.project = projectOptions.value[0]?.value ?? '';
  formError.value = '';
  modalOpen.value = true;
}

function openEdit(category: Category) {
  editingId.value = category.id;
  state.name = category.name;
  state.description = category.description ?? '';
  state.ownerId = category.ownerId ?? null;
  state.isActive = category.isActive;
  state.project = category.project;
  formError.value = '';
  modalOpen.value = true;
}

async function save() {
  saving.value = true;
  formError.value = '';
  try {
    const body = {
      name: state.name,
      description: state.description || null,
      ownerId: state.ownerId,
      ...(editingId.value ? { isActive: state.isActive } : { project: state.project }),
    };
    if (editingId.value) {
      await api(`/categories/${editingId.value}`, { method: 'PATCH', body });
    } else {
      await api('/categories', { method: 'POST', body });
    }
    modalOpen.value = false;
    await load();
    toast.add({
      title: editingId.value ? 'Category updated' : 'Category created',
      color: 'success',
      icon: 'i-lucide-check-circle-2',
    });
  } catch (error) {
    formError.value = apiErrorMessage(error);
  } finally {
    saving.value = false;
  }
}

async function toggleActive(category: Category) {
  togglingId.value = category.id;
  try {
    await api(`/categories/${category.id}`, { method: 'PATCH', body: { isActive: !category.isActive } });
    await load();
    toast.add({
      title: category.isActive ? 'Category deactivated' : 'Category activated',
      color: 'success',
      icon: 'i-lucide-check-circle-2',
    });
  } catch (error) {
    toast.add({ title: 'Update failed', description: apiErrorMessage(error), color: 'error', icon: 'i-lucide-alert-circle' });
  } finally {
    togglingId.value = null;
  }
}

onMounted(load);
</script>

<template>
  <div>
    <div class="page-header">
      <div>
        <p class="page-eyebrow">Settings</p>
        <h1 class="text-2xl font-semibold tracking-tight text-slate-900">Categories</h1>
        <p class="mt-1 text-sm text-slate-600">Manage the categories requesters can choose from.</p>
      </div>
      <UButton label="New category" icon="i-lucide-plus" @click="openNew" />
    </div>

    <div v-if="loading" class="mt-6 space-y-2 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <USkeleton v-for="n in 4" :key="n" class="h-12 w-full" />
      <span class="sr-only" role="status">Loading categories</span>
    </div>

    <UAlert
      v-else-if="loadError"
      class="mt-6"
      color="error"
      variant="subtle"
      icon="i-lucide-alert-circle"
      title="Could not load categories"
      :description="loadError"
    >
      <template #actions>
        <UButton label="Retry" color="error" variant="outline" size="sm" @click="load" />
      </template>
    </UAlert>

    <div v-else-if="!categories.length" class="mt-6 rounded-lg border border-dashed border-slate-300 bg-white p-10 text-center">
      <UIcon name="i-lucide-tags" class="mx-auto size-10 text-slate-400" aria-hidden="true" />
      <h2 class="mt-3 text-base font-semibold text-slate-900">No categories yet</h2>
      <p class="mt-1 text-sm text-slate-600">Add a category so requesters can classify their issues.</p>
      <UButton class="mt-4" label="New category" icon="i-lucide-plus" @click="openNew" />
    </div>

    <template v-else>
      <div class="mt-6 space-y-5">
      <section v-for="project in projectGroups" :key="project.key" class="surface-card" :aria-labelledby="`categories-${project.key}`">
        <h2 :id="`categories-${project.key}`" class="border-b border-slate-200 bg-slate-50 px-5 py-4 text-base font-semibold text-slate-900">{{ project.name }} <span class="text-sm font-normal text-slate-500">· {{ project.categories.length }}</span></h2>
      <div class="hidden overflow-x-auto md:block">
        <table class="min-w-full divide-y divide-slate-200">
          <caption class="sr-only">Issue categories</caption>
          <thead class="bg-slate-50">
            <tr>
              <th scope="col" class="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">Name</th>
              <th scope="col" class="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">Project</th>
              <th scope="col" class="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">Owner</th>
              <th scope="col" class="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">Description</th>
              <th scope="col" class="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">Status</th>
              <th scope="col" class="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-500">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr v-for="category in project.categories" :key="category.id" class="hover:bg-slate-50">
              <td class="px-4 py-3 text-sm font-medium text-slate-900">{{ category.name }}</td>
              <td class="px-4 py-3">
                <UBadge color="neutral" variant="subtle" :label="projectLabel(projects, category.project)" size="sm" />
              </td>
              <td class="px-4 py-3 text-sm text-slate-600">{{ category.ownerName || 'Unassigned' }}</td>
              <td class="px-4 py-3 text-sm text-slate-600">{{ category.description || '—' }}</td>
              <td class="px-4 py-3">
                <UBadge
                  :color="category.isActive ? 'success' : 'neutral'"
                  variant="subtle"
                  :label="category.isActive ? 'Active' : 'Inactive'"
                  size="sm"
                />
              </td>
              <td class="px-4 py-3">
                <div class="flex justify-end gap-1">
                  <UButton
                    label="Edit"
                    icon="i-lucide-pencil"
                    color="neutral"
                    variant="ghost"
                    size="sm"
                    @click="openEdit(category)"
                  />
                  <UButton
                    :label="category.isActive ? 'Deactivate' : 'Activate'"
                    :loading="togglingId === category.id"
                    :disabled="togglingId === category.id"
                    color="neutral"
                    variant="ghost"
                    size="sm"
                    @click="toggleActive(category)"
                  />
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <ul class="divide-y divide-slate-100 md:hidden">
        <li v-for="category in project.categories" :key="category.id" class="p-4">
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <p class="text-sm font-medium text-slate-900">{{ category.name }}</p>
              <p class="mt-1 text-xs text-slate-500">{{ projectLabel(projects, category.project) }}</p>
              <p class="mt-1 text-sm text-slate-600">Owner: {{ category.ownerName || 'Unassigned' }}</p>
              <p class="mt-1 text-sm text-slate-600">{{ category.description || 'No description' }}</p>
            </div>
            <UBadge
              :color="category.isActive ? 'success' : 'neutral'"
              variant="subtle"
              :label="category.isActive ? 'Active' : 'Inactive'"
              size="sm"
            />
          </div>
          <div class="mt-3 flex justify-end gap-1">
            <UButton label="Edit" icon="i-lucide-pencil" color="neutral" variant="ghost" size="sm" @click="openEdit(category)" />
            <UButton
              :label="category.isActive ? 'Deactivate' : 'Activate'"
              :loading="togglingId === category.id"
              color="neutral"
              variant="ghost"
              size="sm"
              @click="toggleActive(category)"
            />
          </div>
        </li>
      </ul>
      </section>
      </div>
    </template>

    <UModal v-model:open="modalOpen" :title="editingId ? 'Edit category' : 'New category'" :dismissible="!saving">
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
          <UFormField label="Name" name="name" required>
            <UInput v-model="state.name" placeholder="e.g. Hardware" class="w-full" :disabled="saving" />
          </UFormField>
          <UFormField
            label="Project"
            name="project"
            required
            :help="editingId ? 'A category belongs to one project and cannot be moved.' : 'Only this project can use the category.'"
          >
            <USelect
              v-model="state.project"
              :items="editingId ? [{ label: projectLabel(projects, state.project), value: state.project }] : projectOptions"
              class="w-full"
              :disabled="saving || editingId !== null"
            />
          </UFormField>
          <UFormField label="Owner" name="ownerId" help="Choose any active user responsible for this category.">
            <USelect v-model="state.ownerId" :items="ownerOptions" placeholder="Unassigned" class="w-full" :disabled="saving" />
          </UFormField>
          <UFormField label="Description" name="description" help="Optional. Shown to help requesters choose.">
            <UTextarea v-model="state.description" :rows="3" class="w-full" :disabled="saving" />
          </UFormField>
          <UFormField v-if="editingId" label="Active" name="isActive" help="Inactive categories stay on existing issues but cannot be chosen for new ones.">
            <USwitch v-model="state.isActive" :disabled="saving" />
          </UFormField>
          <div class="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <UButton label="Cancel" color="neutral" variant="ghost" type="button" :disabled="saving" @click="modalOpen = false" />
            <UButton :label="editingId ? 'Save changes' : 'Create category'" type="submit" :loading="saving" :disabled="saving" />
          </div>
        </UForm>
      </template>
    </UModal>
  </div>
</template>
