<script setup lang="ts">
import { z } from 'zod';
import type { User, Role } from '~/types';

definePageMeta({ middleware: 'admin' });
interface ManagedUser extends User { isActive: boolean; createdAt: string }
const api = useApi();
const { user, fetchMe } = useAuth();
const toast = useToast();
const users = ref<ManagedUser[]>([]);
const loading = ref(true);
const loadError = ref('');
const modalOpen = ref(false);
const editingId = ref<number | null>(null);
const saving = ref(false);
const formError = ref('');
const togglingId = ref<number | null>(null);
const state = reactive({ name: '', email: '', role: 'requester' as Role, password: '' });
const roles = [
  { label: 'Requester', value: 'requester' },
  { label: 'Project Owner', value: 'pjowner' },
  { label: 'Administrator', value: 'admin' },
];
const schema = computed(() => z.object({
  name: z.string().trim().min(2, 'Use at least 2 characters').max(80),
  email: z.string().trim().email('Enter a valid email address').max(254),
  role: z.enum(['requester', 'pjowner', 'admin']),
  password: editingId.value ? z.string() : z.string().min(12, 'Use at least 12 characters').max(200),
}));

async function load() {
  loading.value = true;
  loadError.value = '';
  try { users.value = await api<ManagedUser[]>('/users'); }
  catch (error) { loadError.value = apiErrorMessage(error); }
  finally { loading.value = false; }
}

function openForm(account?: ManagedUser) {
  editingId.value = account?.id ?? null;
  state.name = account?.name ?? '';
  state.email = account?.email ?? '';
  state.role = account?.role ?? 'requester';
  state.password = '';
  formError.value = '';
  modalOpen.value = true;
}

async function save() {
  saving.value = true;
  formError.value = '';
  try {
    const body = { name: state.name, email: state.email, role: state.role };
    if (editingId.value) await api(`/users/${editingId.value}`, { method: 'PATCH', body });
    else await api('/users', { method: 'POST', body: { ...body, password: state.password } });
    state.password = '';
    modalOpen.value = false;
    if (editingId.value === user.value?.id) await fetchMe();
    await load();
    toast.add({ title: editingId.value ? 'User updated' : 'User created', color: 'success' });
  } catch (error) { formError.value = apiErrorMessage(error); }
  finally { saving.value = false; }
}

async function toggleActive(account: ManagedUser) {
  togglingId.value = account.id;
  try {
    await api(`/users/${account.id}`, { method: 'PATCH', body: { isActive: !account.isActive } });
    await load();
    toast.add({ title: account.isActive ? 'User deactivated' : 'User activated', color: 'success' });
  } catch (error) { toast.add({ title: 'Update failed', description: apiErrorMessage(error), color: 'error' }); }
  finally { togglingId.value = null; }
}

watch(modalOpen, open => { if (!open) state.password = ''; });
onMounted(load);
</script>

<template>
  <div>
    <div class="page-header">
      <div>
        <p class="page-eyebrow">Settings</p>
        <h1 class="text-2xl font-semibold tracking-tight text-slate-900">Users</h1>
        <p class="mt-1 text-sm text-slate-600">Manage accounts and access. Deactivation blocks sign-in and preserves ticket history.</p>
      </div>
      <UButton label="New user" icon="i-lucide-user-plus" @click="openForm()" />
    </div>
    <div v-if="loading" class="surface-card mt-6 space-y-3 p-5">
      <USkeleton v-for="n in 4" :key="n" class="h-12 w-full" />
      <span class="sr-only" role="status">Loading users</span>
    </div>
    <UAlert v-else-if="loadError" class="mt-6" color="error" title="Could not load users" :description="loadError">
      <template #actions><UButton label="Retry" color="error" variant="outline" @click="load" /></template>
    </UAlert>
    <div v-else class="surface-card mt-6">
      <p v-if="!users.length" class="p-8 text-center text-sm text-slate-600">No users found. Create an account to get started.</p>
      <ul v-else class="divide-y divide-slate-100" aria-label="User accounts">
        <li v-for="account in users" :key="account.id" class="flex flex-wrap items-center gap-4 p-5">
          <UAvatar :alt="account.name" :text="account.name.charAt(0)" />
          <div class="min-w-0 flex-1 basis-40">
            <p class="break-words font-medium text-slate-900">{{ account.name }} <span v-if="account.id === user?.id" class="text-xs text-slate-500">(you)</span></p>
            <p class="break-all text-sm text-slate-600">{{ account.email }}</p>
          </div>
          <span class="text-sm text-slate-600">{{ roleLabel(account.role) }}</span>
          <UBadge :label="account.isActive ? 'Active' : 'Inactive'" :color="account.isActive ? 'success' : 'neutral'" variant="subtle" />
          <div class="flex gap-2">
            <UButton label="Edit" :aria-label="`Edit ${account.name}`" color="neutral" variant="outline" @click="openForm(account)" />
            <UButton :label="account.isActive ? 'Deactivate' : 'Activate'" :aria-label="`${account.isActive ? 'Deactivate' : 'Activate'} ${account.name}`" color="neutral" variant="ghost" :loading="togglingId === account.id" :disabled="account.id === user?.id || togglingId !== null" @click="toggleActive(account)" />
          </div>
        </li>
      </ul>
    </div>
    <UModal v-model:open="modalOpen" :title="editingId ? 'Edit user' : 'New user'" :dismissible="!saving" :close="!saving">
      <template #body>
        <UAlert v-if="formError" class="mb-4" color="error" :title="formError" role="alert" />
        <UForm :schema="schema" :state="state" class="space-y-4" @submit="save">
          <UFormField label="Full name" name="name" required><UInput v-model="state.name" class="w-full" :disabled="saving" /></UFormField>
          <UFormField label="Email address" name="email" required><UInput v-model="state.email" type="email" class="w-full" :disabled="saving" /></UFormField>
          <UFormField label="Role" name="role" required help="Requesters manage their own requests. Agents handle support tickets. Administrators also manage settings and users.">
            <USelect v-model="state.role" :items="roles" class="w-full" :disabled="saving || editingId === user?.id" />
          </UFormField>
          <UFormField v-if="!editingId" label="Password" name="password" required help="Use at least 12 characters. Share the credentials securely with the user.">
            <UInput v-model="state.password" type="password" autocomplete="new-password" class="w-full" :disabled="saving" />
          </UFormField>
          <div class="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <UButton label="Cancel" color="neutral" variant="ghost" :disabled="saving" @click="modalOpen = false" />
            <UButton :label="editingId ? 'Save changes' : 'Create user'" type="submit" :loading="saving" :disabled="saving" />
          </div>
        </UForm>
      </template>
    </UModal>
  </div>
</template>
