<script setup lang="ts">
import { z } from 'zod';
import type { MailSettings } from '~/types';

definePageMeta({ middleware: 'admin' });

const api = useApi();
const toast = useToast();

const loading = ref(true);
const loadError = ref('');
const saving = ref(false);
const formError = ref('');
const showPassword = ref(false);
const settings = ref<MailSettings | null>(null);

const form = reactive({
  host: '',
  port: 587,
  secure: false,
  user: '',
  password: '',
  mailFrom: '',
  appUrl: '',
});

const schema = z.object({
  host: z.string().trim().min(1, 'SMTP host is required').max(255),
  port: z.coerce.number().int().min(1).max(65535),
  secure: z.boolean(),
  user: z.string().trim().max(254),
  password: z.string().max(1000),
  mailFrom: z.string().trim().min(3, 'Enter the sender address').max(254),
  appUrl: z.string().trim().url('Enter a full URL, including https://').max(500),
});

async function load() {
  loading.value = true;
  loadError.value = '';
  try {
    settings.value = await api<MailSettings>('/mail/settings');
    form.host = settings.value.host;
    form.port = settings.value.port;
    form.secure = settings.value.secure;
    form.user = settings.value.user;
    form.password = '';
    form.mailFrom = settings.value.mailFrom;
    form.appUrl = settings.value.appUrl;
  } catch (error) {
    loadError.value = apiErrorMessage(error);
  } finally {
    loading.value = false;
  }
}

async function save() {
  saving.value = true;
  formError.value = '';
  try {
    const body: Record<string, unknown> = {
      host: form.host.trim(),
      port: Number(form.port),
      secure: form.secure,
      user: form.user.trim(),
      mailFrom: form.mailFrom.trim(),
      appUrl: form.appUrl.trim(),
    };
    if (form.password.trim()) body.password = form.password.trim();

    settings.value = await api<MailSettings>('/mail/settings', { method: 'PUT', body });
    form.password = '';
    toast.add({ title: 'Mail settings saved', color: 'success', icon: 'i-lucide-check-circle-2' });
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
        <h1 class="text-2xl font-semibold tracking-tight text-slate-900">Mail</h1>
        <p class="mt-1 text-sm text-slate-600">
          SMTP settings used for ticket and incident notification emails.
        </p>
      </div>
    </div>

    <div v-if="loading" class="mt-6 space-y-2 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <USkeleton v-for="n in 4" :key="n" class="h-10 w-full" />
      <span class="sr-only" role="status">Loading mail settings</span>
    </div>

    <UAlert
      v-else-if="loadError"
      class="mt-6"
      color="error"
      variant="subtle"
      icon="i-lucide-alert-circle"
      title="Could not load mail settings"
      :description="loadError"
    >
      <template #actions>
        <UButton label="Retry" color="error" variant="outline" size="sm" @click="load" />
      </template>
    </UAlert>

    <template v-else>
      <UAlert
        v-if="settings?.source === 'environment'"
        class="mt-5"
        color="info"
        variant="subtle"
        icon="i-lucide-server"
        title="Currently using server environment variables"
        description="Saving this form overrides SMTP_HOST, SMTP_USER and the other mail environment variables."
      />

      <UAlert
        class="mt-5"
        color="info"
        variant="subtle"
        icon="i-lucide-shield-check"
        title="The SMTP password is encrypted at rest"
        description="A saved password is never returned by the API. Leave the password blank to keep the current one."
      />

      <div class="mt-5 rounded-lg border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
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
          <div class="grid gap-4 sm:grid-cols-3">
            <UFormField label="SMTP host" name="host" required help="For example smtp.gmail.com" class="sm:col-span-2">
              <UInput v-model="form.host" placeholder="smtp.example.com" class="w-full" :disabled="saving" />
            </UFormField>
            <UFormField label="Port" name="port" required help="587 usually, 465 for implicit TLS.">
              <UInput v-model.number="form.port" type="number" min="1" max="65535" class="w-full" :disabled="saving" />
            </UFormField>
          </div>

          <UFormField label="Implicit TLS" name="secure" help="Turn on for port 465. Leave off for STARTTLS on port 587.">
            <USwitch v-model="form.secure" :disabled="saving" />
          </UFormField>

          <div class="grid gap-4 sm:grid-cols-2">
            <UFormField label="SMTP username" name="user" help="Leave blank if the relay needs no login.">
              <UInput v-model="form.user" autocomplete="off" class="w-full" :disabled="saving" />
            </UFormField>
            <UFormField
              label="SMTP password"
              name="password"
              :help="settings?.hasPassword ? 'A password is saved. Leave blank to keep it.' : 'No password saved yet.'"
            >
              <UInput
                v-model="form.password"
                :type="showPassword ? 'text' : 'password'"
                autocomplete="new-password"
                placeholder="••••••••"
                class="w-full"
                :disabled="saving"
              >
                <template #trailing>
                  <UButton
                    :icon="showPassword ? 'i-lucide-eye-off' : 'i-lucide-eye'"
                    color="neutral"
                    variant="link"
                    size="sm"
                    :aria-label="showPassword ? 'Hide password' : 'Show password'"
                    :padded="false"
                    @click="showPassword = !showPassword"
                  />
                </template>
              </UInput>
            </UFormField>
          </div>

          <UFormField
            label="Sender address"
            name="mailFrom"
            required
            help="Shown in the From field, for example Helpdesk <helpdesk@example.com>."
          >
            <UInput v-model="form.mailFrom" class="w-full" :disabled="saving" />
          </UFormField>

          <UFormField label="App URL" name="appUrl" required help="Base URL used for ticket links inside emails.">
            <UInput v-model="form.appUrl" type="url" placeholder="https://helpdesk.example.com" class="w-full" :disabled="saving" />
          </UFormField>

          <div class="flex justify-end border-t border-slate-200 pt-4">
            <UButton label="Save mail settings" type="submit" :loading="saving" :disabled="saving" />
          </div>
        </UForm>
      </div>

      <p v-if="settings?.updatedAt" class="mt-3 text-xs text-slate-500">
        Last saved {{ new Date(settings.updatedAt).toLocaleString() }}.
      </p>
    </template>
  </div>
</template>
