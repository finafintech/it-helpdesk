<script setup lang="ts">
import type { Incident } from '~/types';

definePageMeta({ layout: 'public' });

const route = useRoute();
const api = useApi();
const token = String(route.params.token);
const incident = ref<Incident | null>(null);
const loading = ref(true);
const loadError = ref('');

async function load() {
  loading.value = true;
  loadError.value = '';
  try {
    incident.value = await api<Incident>(`/public/incident/${token}`);
  } catch (error) {
    loadError.value = apiErrorMessage(error);
  } finally {
    loading.value = false;
  }
}

function printPage() {
  window.print();
}

onMounted(load);
</script>

<template>
  <div>
    <div class="mb-4 flex justify-end print:hidden">
      <UButton
        v-if="incident"
        label="Print / PDF"
        icon="i-lucide-printer"
        color="neutral"
        variant="outline"
        @click="printPage"
      />
    </div>

    <div v-if="loading" class="space-y-3">
      <USkeleton class="h-8 w-2/3" />
      <USkeleton class="h-64 w-full" />
      <span class="sr-only" role="status">Loading incident report</span>
    </div>

    <UAlert
      v-else-if="loadError || !incident"
      color="error"
      variant="subtle"
      icon="i-lucide-alert-circle"
      title="Could not load this incident report"
      :description="loadError"
    >
      <template #actions>
        <UButton label="Retry" color="error" variant="outline" size="sm" @click="load" />
      </template>
    </UAlert>

    <div
      v-else
      class="rounded-lg bg-white p-5 shadow-sm ring-1 ring-slate-200 sm:p-8 print:p-0 print:shadow-none print:ring-0"
      style="font-family: 'Times New Roman', 'Phetsarath OT', serif"
    >
      <table class="w-full border-collapse">
        <thead>
          <tr>
            <td><DocumentHeader /></td>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><IncidentReport :incident="incident" /></td>
          </tr>
        </tbody>
        <tfoot>
          <tr>
            <td><DocumentFooter /></td>
          </tr>
        </tfoot>
      </table>
    </div>
  </div>
</template>
