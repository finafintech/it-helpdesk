<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    title: string;
    rows: { label: string; count: number }[];
    tone?: 'sky' | 'amber' | 'emerald' | 'violet';
  }>(),
  { tone: 'sky' },
);

const tones = {
  sky: 'bg-sky-600',
  amber: 'bg-amber-500',
  emerald: 'bg-emerald-600',
  violet: 'bg-violet-600',
};

const max = computed(() => Math.max(1, ...props.rows.map((row) => row.count)));

function width(count: number) {
  return `${Math.round((count / max.value) * 100)}%`;
}
</script>

<template>
  <section class="surface-card p-5">
    <h2 class="text-sm font-semibold text-slate-700">{{ title }}</h2>
    <p v-if="!rows.length" class="mt-3 text-sm text-slate-500">No data for these filters.</p>
    <ul v-else class="mt-4 space-y-3">
      <li v-for="row in rows" :key="row.label">
        <div class="flex items-center justify-between gap-3 text-sm">
          <span class="break-words text-slate-700">{{ row.label }}</span>
          <span class="font-semibold tabular-nums text-slate-900">{{ row.count }}</span>
        </div>
        <div
          class="mt-1 h-2 overflow-hidden rounded-full bg-slate-100"
          role="progressbar"
          :aria-label="`${title}: ${row.label}`"
          :aria-valuenow="row.count"
          aria-valuemin="0"
          :aria-valuemax="max"
        >
          <div class="h-full rounded-full" :class="tones[tone]" :style="{ width: width(row.count) }" />
        </div>
      </li>
    </ul>
  </section>
</template>
