<script setup lang="ts">
import { z } from 'zod';

definePageMeta({ layout: 'auth' });

const { login } = useAuth();
const config = useRuntimeConfig();
const showDemoAccounts = computed(() => config.public.showDemoAccounts !== false);

const schema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(1, 'Enter your password'),
});

const state = reactive({ email: '', password: '' });
const submitting = ref(false);
const errorMessage = ref('');
const showPassword = ref(false);

async function onSubmit() {
  submitting.value = true;
  errorMessage.value = '';
  try {
    await login(state.email.trim(), state.password);
    await navigateTo('/');
  } catch (error) {
    errorMessage.value = apiErrorMessage(error);
  } finally {
    submitting.value = false;
  }
}

const demoAccounts = [
  { role: 'Administrator', email: 'admin@example.com', password: 'Admin123!' },
  { role: 'Project owner', email: 'agent@example.com', password: 'Agent123!' },
  { role: 'Requester', email: 'requester@example.com', password: 'Requester123!' },
];

function useDemo(email: string, password: string) {
  state.email = email;
  state.password = password;
}
</script>

<template>
  <div class="grid min-h-dvh lg:grid-cols-2">
    <section class="hidden flex-col justify-between bg-slate-900 p-10 lg:flex xl:p-14" aria-hidden="true">
      <div class="flex items-center gap-3">
        <span class="flex size-10 items-center justify-center rounded-md bg-sky-600 text-white">
          <UIcon name="i-lucide-life-buoy" class="size-6" />
        </span>
        <div>
          <p class="text-sm font-semibold text-white">Helpdesk</p>
          <p class="text-xs text-slate-400">IT support</p>
        </div>
      </div>

      <div class="max-w-md">
        <p class="text-sm font-medium uppercase tracking-wider text-sky-400">Internal service desk</p>
        <h1 class="mt-3 text-3xl font-semibold leading-tight text-white xl:text-4xl">
          One place to report, track and resolve IT issues.
        </h1>
        <ul class="mt-8 space-y-4 text-sm text-slate-300">
          <li class="flex gap-3">
            <UIcon name="i-lucide-inbox" class="mt-0.5 size-5 shrink-0 text-sky-400" />
            <span>Submit and search every support request in one queue.</span>
          </li>
          <li class="flex gap-3">
            <UIcon name="i-lucide-workflow" class="mt-0.5 size-5 shrink-0 text-sky-400" />
            <span>Move issues through a clear, auditable status workflow.</span>
          </li>
          <li class="flex gap-3">
            <UIcon name="i-lucide-paperclip" class="mt-0.5 size-5 shrink-0 text-sky-400" />
            <span>Keep screenshots and documents attached to the record.</span>
          </li>
        </ul>
      </div>

      <p class="text-xs text-slate-500">Access is limited to authorized staff.</p>
    </section>

    <section class="flex items-center justify-center px-4 py-10 sm:px-8">
      <div class="w-full max-w-md">
        <div class="mb-8 flex items-center gap-3 lg:hidden">
          <span class="flex size-10 items-center justify-center rounded-md bg-slate-900 text-white">
            <UIcon name="i-lucide-life-buoy" class="size-5" aria-hidden="true" />
          </span>
          <div>
            <p class="text-sm font-semibold text-slate-900">Helpdesk</p>
            <p class="text-xs text-slate-500">IT support</p>
          </div>
        </div>

        <h1 class="text-2xl font-semibold tracking-tight text-slate-900">Sign in</h1>
        <p class="mt-1 text-sm text-slate-600">Use your work account to access the helpdesk.</p>

        <UAlert
          v-if="errorMessage"
          class="mt-5"
          color="error"
          variant="subtle"
          icon="i-lucide-alert-circle"
          :title="errorMessage"
          role="alert"
        />

        <UForm :schema="schema" :state="state" class="mt-6 space-y-5" @submit="onSubmit">
          <UFormField label="Email address" name="email" required>
            <UInput
              v-model="state.email"
              type="email"
              autocomplete="username"
              placeholder="name@company.com"
              size="lg"
              class="w-full"
              :disabled="submitting"
            />
          </UFormField>

          <UFormField label="Password" name="password" required>
            <UInput
              v-model="state.password"
              :type="showPassword ? 'text' : 'password'"
              autocomplete="current-password"
              placeholder="Enter your password"
              size="lg"
              class="w-full"
              :disabled="submitting"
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

          <UButton
            type="submit"
            label="Sign in"
            size="lg"
            block
            :loading="submitting"
            :disabled="submitting"
          />
        </UForm>

        <div v-if="showDemoAccounts" class="mt-8 rounded-lg border border-slate-200 bg-white p-4">
          <p class="text-xs font-semibold uppercase tracking-wider text-slate-500">Demo accounts</p>
          <ul class="mt-2 divide-y divide-slate-100">
            <li v-for="account in demoAccounts" :key="account.email" class="flex items-center justify-between gap-3 py-2">
              <div class="min-w-0">
                <p class="truncate text-sm font-medium text-slate-800">{{ account.role }}</p>
                <p class="truncate text-xs text-slate-500">{{ account.email }} · {{ account.password }}</p>
              </div>
              <UButton
                label="Use"
                color="neutral"
                variant="outline"
                size="xs"
                :aria-label="`Use ${account.role} demo account`"
                @click="useDemo(account.email, account.password)"
              />
            </li>
          </ul>
        </div>
      </div>
    </section>
  </div>
</template>
