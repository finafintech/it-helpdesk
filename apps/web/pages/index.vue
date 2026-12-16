<script setup lang="ts">
import { z } from 'zod';
import type { Category, CreatedShareLink, IssueSummary, IssueSummaryData, Paginated, ProjectSummary, User } from '~/types';

const api = useApi();
const { user } = useAuth();
const toast = useToast();

const issues = ref<IssueSummary[]>([]);
const categories = ref<Category[]>([]);
const projects = ref<ProjectSummary[]>([]);
const projectOptions = computed(() => activeProjectOptions(projects.value));
const total = ref(0);
const loading = ref(true);
const loadError = ref('');
const pageSize = 10;

const view = ref<'table' | 'summary'>('summary');
const viewOptions = [
  { label: 'Summary', value: 'summary', icon: 'i-lucide-chart-no-axes-column-increasing' },
  { label: 'Table', value: 'table', icon: 'i-lucide-table' },
];
const summary = ref<IssueSummaryData | null>(null);
const summaryLoading = ref(false);
const summaryError = ref('');
type SummaryTone = 'sky' | 'amber' | 'emerald' | 'violet';
const summaryGroups = computed<{ title: string; tone: SummaryTone; rows: { label: string; count: number }[] }[]>(() => {
  if (!summary.value) return [];
  const statusLabel = (key: string) => STATUS_META[key as keyof typeof STATUS_META]?.label ?? key;
  const priorityLabel = (key: string) => PRIORITY_META[key as keyof typeof PRIORITY_META]?.label ?? key;
  return [
    { title: 'By status', tone: 'sky', rows: summary.value.byStatus.map((row) => ({ label: statusLabel(row.key), count: row.count })) },
    { title: 'By priority', tone: 'amber', rows: summary.value.byPriority.map((row) => ({ label: priorityLabel(row.key), count: row.count })) },
    { title: 'By project', tone: 'emerald', rows: summary.value.byProject.map((row) => ({ label: row.label, count: row.count })) },
    { title: 'By category', tone: 'violet', rows: summary.value.byCategory.map((row) => ({ label: row.label, count: row.count })) },
  ];
});

const intakeOpen = ref(false);
const requesters = ref<User[]>([]);
const requestersLoading = ref(false);
const intakeCreating = ref(false);
const intakeError = ref('');
const generatedLink = ref('');
const generatedIssueId = ref<number | null>(null);

const intakeSchema = z.object({
  requesterId: z.number({ message: 'Choose a requester' }).int().positive('Choose a requester'),
  subject: z.string().trim().min(5, 'Use at least 5 characters').max(200, 'Keep the subject under 200 characters'),
  categoryId: z.number({ message: 'Choose a category' }).int().positive('Choose a category'),
  priority: z.enum(['low', 'medium', 'high', 'critical']),
  environment: z.string().trim().min(1, 'Choose an environment'),
  project: z.string().trim().min(1, 'Choose a project').max(80),
});
const intakeState = reactive<{
  requesterId?: number;
  subject: string;
  categoryId?: number;
  priority: 'low' | 'medium' | 'high' | 'critical';
  environment: string;
  project: string;
}>({
  requesterId: undefined,
  subject: '',
  categoryId: undefined,
  priority: 'medium',
  environment: 'production',
  project: '',
});
const requesterItems = computed(() =>
  requesters.value.map((requester) => ({ label: `${requester.name} (${requester.email})`, value: requester.id })),
);
const intakeCategoryItems = computed(() =>
  categories.value
    .filter((category) => category.isActive && category.project === intakeState.project)
    .map((category) => ({ label: category.name, value: category.id })),
);
const projectEnvironments = computed(
  () => projects.value.find((project) => project.key === intakeState.project)?.environments.filter(environment => environment.isActive) ?? [],
);
const intakeEnvironmentItems = computed(() =>
  projectEnvironments.value.map((environment) => ({ label: environment.name, value: environment.key })),
);

watch(
  () => intakeState.project,
  () => {
    if (!intakeCategoryItems.value.some((item) => item.value === intakeState.categoryId)) {
      intakeState.categoryId = intakeCategoryItems.value[0]?.value;
    }
    if (!intakeEnvironmentItems.value.some((item) => item.value === intakeState.environment)) {
      intakeState.environment = intakeEnvironmentItems.value[0]?.value ?? '';
    }
  },
);

const filters = reactive({
  search: '',
  status: 'all',
  priority: 'all',
  environment: 'all',
  project: 'all',
  categoryId: 'all',
  page: 1,
});
const totalPages = computed(() => Math.max(1, Math.ceil(total.value / pageSize)));
const activeFilters = computed(
  () =>
    Boolean(filters.search) ||
    filters.status !== 'all' ||
    filters.priority !== 'all' ||
    filters.environment !== 'all' ||
    filters.project !== 'all' ||
    filters.categoryId !== 'all',
);
const activeFilterCount = computed(
  () =>
    [
      Boolean(filters.search),
      filters.status !== 'all',
      filters.priority !== 'all',
      filters.environment !== 'all',
      filters.project !== 'all',
      filters.categoryId !== 'all',
    ].filter(Boolean).length,
);

const statusItems = [
  { label: 'All statuses', value: 'all' },
  ...STATUS_ORDER.map((status) => ({ label: STATUS_META[status].label, value: status })),
];
const priorityItems = [
  { label: 'All priorities', value: 'all' },
  ...(['low', 'medium', 'high', 'critical'] as const).map((priority) => ({
    label: PRIORITY_META[priority].label,
    value: priority,
  })),
];
const priorityOptions = priorityItems.slice(1);
const environmentItems = computed(() => {
  const seen = new Set<string>();
  const items = projects.value
    .filter(project => filters.project === 'all' || project.key === filters.project)
    .flatMap((project) => project.environments)
    .filter((environment) => {
      if (seen.has(environment.key)) return false;
      seen.add(environment.key);
      return true;
    })
    .map((environment) => ({ label: environment.name, value: environment.key }));
  return [{ label: 'All environments', value: 'all' }, ...items];
});
const projectItems = computed(() => [{ label: 'All projects', value: 'all' }, ...projects.value.map(project => ({ label: project.name, value: project.key }))]);
const categoryItems = computed(() => [
  { label: 'All categories', value: 'all' },
  ...categories.value
    .filter(category => filters.project === 'all' || category.project === filters.project)
    .map((category) => ({ label: category.name, value: String(category.id) })),
]);

watch(() => filters.project, () => {
  filters.environment = 'all';
  filters.categoryId = 'all';
  filters.page = 1;
}, { flush: 'sync' });

function filterQuery(): Record<string, string> {
  const query: Record<string, string> = {};
  if (filters.search) query.search = filters.search;
  if (filters.status !== 'all') query.status = filters.status;
  if (filters.priority !== 'all') query.priority = filters.priority;
  if (filters.environment !== 'all') query.environment = filters.environment;
  if (filters.project !== 'all') query.project = filters.project;
  if (filters.categoryId !== 'all') query.categoryId = filters.categoryId;
  return query;
}

async function load() {
  loading.value = true;
  if (view.value === 'summary') summaryLoading.value = true;
  loadError.value = '';
  try {
    await loadOptions();
    if (!projectItems.value.some(item => item.value === filters.project)) filters.project = 'all';
    if (!environmentItems.value.some(item => item.value === filters.environment)) filters.environment = 'all';
    if (!categoryItems.value.some(item => item.value === filters.categoryId)) filters.categoryId = 'all';
    const query = { ...filterQuery(), page: String(filters.page), pageSize: String(pageSize) };
    const result = await api<Paginated<IssueSummary>>('/issues', { query });
    issues.value = result.data;
    total.value = result.total;
  } catch (error) {
    loadError.value = apiErrorMessage(error);
  } finally {
    loading.value = false;
  }
  if (view.value === 'summary') await loadSummary();
}

async function loadSummary() {
  summaryLoading.value = true;
  summaryError.value = '';
  try {
    summary.value = await api<IssueSummaryData>('/issues/summary', { query: filterQuery() });
  } catch (error) {
    summaryError.value = apiErrorMessage(error);
  } finally {
    summaryLoading.value = false;
  }
}

async function loadOptions() {
  const [projectRows, categoryRows] = await Promise.all([
    api<ProjectSummary[]>('/projects', { query: { includeInactive: 'true' } }),
    api<Category[]>('/categories', { query: { includeInactive: 'true' } }),
  ]);
  projects.value = projectRows;
  categories.value = categoryRows;
}

function applyFilters() {
  filters.page = 1;
  load();
}

function clearFilters() {
  filters.search = '';
  filters.status = 'all';
  filters.priority = 'all';
  filters.environment = 'all';
  filters.project = 'all';
  filters.categoryId = 'all';
  filters.page = 1;
  load();
}

function goToPage(page: number) {
  if (page < 1 || page > totalPages.value) return;
  filters.page = page;
  load();
}

async function openIntake() {
  intakeOpen.value = true;
  generatedLink.value = '';
  generatedIssueId.value = null;
  intakeError.value = '';
  intakeState.requesterId = undefined;
  intakeState.subject = '';
  intakeState.priority = 'medium';
  intakeState.environment = 'production';
  intakeState.project = '';
  try {
    await loadOptions();
  } catch (error) {
    intakeError.value = apiErrorMessage(error);
    return;
  }
  intakeState.project = projectOptions.value[0]?.value ?? '';
  intakeState.environment = intakeEnvironmentItems.value[0]?.value ?? '';
  intakeState.categoryId = intakeCategoryItems.value[0]?.value;
  if (requesters.value.length) return;

  requestersLoading.value = true;
  try {
    requesters.value = await api<User[]>('/users/requesters');
  } catch (error) {
    intakeError.value = apiErrorMessage(error);
  } finally {
    requestersLoading.value = false;
  }
}

async function createIntake() {
  intakeCreating.value = true;
  intakeError.value = '';
  try {
    const link = await api<CreatedShareLink>('/issues/intake', { method: 'POST', body: intakeState });
    generatedLink.value = `${window.location.origin}${link.path}`;
    generatedIssueId.value = link.issueId ?? null;
    await load();
  } catch (error) {
    intakeError.value = apiErrorMessage(error);
  } finally {
    intakeCreating.value = false;
  }
}

async function copyIntakeLink() {
  try {
    await navigator.clipboard.writeText(generatedLink.value);
    toast.add({ title: 'Requester link copied', color: 'success', icon: 'i-lucide-copy' });
  } catch {
    toast.add({ title: 'Could not copy', description: 'Select the link and copy it manually.', color: 'error' });
  }
}

watch(view, (value) => {
  if (value === 'summary') loadSummary();
});

onMounted(load);
</script>

<template>
  <div>
    <div class="page-header">
      <div>
        <p class="page-eyebrow">Support workspace</p>
        <h1 class="text-2xl font-semibold tracking-tight text-slate-900">Issues</h1>
        <p class="mt-1 text-sm text-slate-600">
          {{ user?.role === 'requester' ? 'Requests you have submitted.' : 'Every support request in the queue.' }}
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <UToggleGroup v-model="view" :items="viewOptions" size="sm" aria-label="Display issues as" />
        <UButton label="Refresh" icon="i-lucide-refresh-cw" color="neutral" variant="outline" :loading="loading" :disabled="loading" @click="load" />
        <UButton
          v-if="user?.role !== 'requester'"
          label="Requester link"
          icon="i-lucide-link"
          color="neutral"
          variant="outline"
          @click="openIntake"
        />
        <UButton to="/issues/new" icon="i-lucide-plus" label="New issue" />
      </div>
    </div>

    <form class="surface-card mt-6 p-4 sm:p-5" @submit.prevent="applyFilters">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-3">
          <span class="flex size-9 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-100">
            <UIcon name="i-lucide-list-filter" class="size-4" aria-hidden="true" />
          </span>
          <div>
            <h2 class="text-sm font-semibold text-slate-900">Filter issues</h2>
            <p class="text-xs text-slate-500">Search and narrow the issue queue.</p>
          </div>
        </div>
        <div class="flex items-center gap-2">
          <span
            v-if="activeFilterCount"
            class="rounded-full bg-sky-50 px-2 py-0.5 text-xs font-medium text-sky-700 ring-1 ring-inset ring-sky-200"
          >
            {{ activeFilterCount }} active
          </span>
          <UButton
            v-if="activeFilters"
            label="Clear"
            color="neutral"
            variant="ghost"
            icon="i-lucide-x"
            size="sm"
            type="button"
            @click="clearFilters"
          />
        </div>
      </div>

      <div class="mt-4">
        <UFormField label="Search issues" name="search">
          <div class="flex flex-col gap-2 sm:flex-row">
            <UInput
              v-model="filters.search"
              icon="i-lucide-search"
              placeholder="Subject, description or ISS number"
              size="lg"
              class="w-full sm:flex-1"
              aria-label="Search issues"
            />
            <UButton
              label="Apply filters"
              icon="i-lucide-filter"
              type="submit"
              size="lg"
              :loading="loading"
              class="w-full sm:w-auto"
            />
          </div>
        </UFormField>
      </div>

      <div class="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <UFormField label="Status" name="status">
          <USelect v-model="filters.status" :items="statusItems" size="lg" class="w-full" aria-label="Filter by status" />
        </UFormField>
        <UFormField label="Priority" name="priority">
          <USelect v-model="filters.priority" :items="priorityItems" size="lg" class="w-full" aria-label="Filter by priority" />
        </UFormField>
        <UFormField label="Project" name="project">
          <USelect v-model="filters.project" :items="projectItems" size="lg" class="w-full" aria-label="Filter by project" />
        </UFormField>
        <UFormField label="Category" name="category">
          <USelect v-model="filters.categoryId" :items="categoryItems" size="lg" class="w-full" aria-label="Filter by category" />
        </UFormField>
        <UFormField label="Environment" name="environment">
          <USelect
            v-model="filters.environment"
            :items="environmentItems"
            size="lg"
            class="w-full"
            aria-label="Filter by environment"
          />
        </UFormField>
      </div>
    </form>

    <div v-if="view === 'table' && loading" class="mt-6 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
      <div v-for="n in 5" :key="n" class="flex items-center gap-4 border-b border-slate-100 p-4 last:border-b-0">
        <USkeleton class="h-4 w-16" />
        <USkeleton class="h-4 flex-1" />
        <USkeleton class="hidden h-4 w-24 sm:block" />
        <USkeleton class="hidden h-4 w-20 md:block" />
      </div>
      <span class="sr-only" role="status">Loading issues</span>
    </div>

    <UAlert
      v-else-if="loadError"
      class="mt-6"
      color="error"
      variant="subtle"
      icon="i-lucide-alert-circle"
      title="Could not load issues"
      :description="loadError"
    >
      <template #actions>
        <UButton label="Retry" color="error" variant="outline" size="sm" @click="load" />
      </template>
    </UAlert>

    <div v-else-if="view === 'table' && !issues.length" class="mt-6 rounded-lg border border-dashed border-slate-300 bg-white p-10 text-center">
      <UIcon name="i-lucide-inbox" class="mx-auto size-10 text-slate-400" aria-hidden="true" />
      <h2 class="mt-3 text-base font-semibold text-slate-900">
        {{ activeFilters ? 'No issues match these filters' : 'No issues yet' }}
      </h2>
      <p class="mt-1 text-sm text-slate-600">
        {{ activeFilters ? 'Try a broader search or clear the filters.' : 'Create the first request to get started.' }}
      </p>
      <UButton v-if="activeFilters" class="mt-4" label="Clear filters" color="neutral" variant="outline" @click="clearFilters" />
      <UButton v-else class="mt-4" to="/issues/new" label="New issue" icon="i-lucide-plus" />
    </div>

    <template v-else-if="view === 'table'">
      <div class="mt-6 hidden overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm md:block">
        <table class="min-w-full divide-y divide-slate-200">
          <caption class="sr-only">Support issues</caption>
          <thead class="bg-slate-50">
            <tr>
              <th scope="col" class="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">Reference</th>
              <th scope="col" class="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">Subject</th>
              <th scope="col" class="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">Project</th>
              <th scope="col" class="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">Priority</th>
              <th scope="col" class="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">Status</th>
              <th scope="col" class="hidden px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500 xl:table-cell">Updated</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr v-for="issue in issues" :key="issue.id" class="transition-colors hover:bg-slate-50">
              <td class="whitespace-nowrap px-4 py-3 text-sm">
                <NuxtLink
                  :to="`/issues/${issue.id}`"
                  class="rounded font-mono text-xs font-semibold text-sky-700 hover:text-sky-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
                >
                  {{ issue.reference }}
                </NuxtLink>
              </td>
              <td class="px-4 py-3">
                <NuxtLink
                  :to="`/issues/${issue.id}`"
                  class="line-clamp-1 rounded text-sm font-medium text-slate-900 hover:text-sky-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
                >
                  {{ issue.subject }}
                </NuxtLink>
                <p class="mt-0.5 text-xs text-slate-500">
                  {{ issue.environmentName }} ·
                  {{ issue.categoryName }} · {{ issue.requesterName }}
                </p>
              </td>
              <td class="px-4 py-3 text-sm font-medium text-slate-700">{{ issue.projectName ?? projectLabel(projects, issue.project) }}</td>
              <td class="whitespace-nowrap px-4 py-3"><PriorityBadge :priority="issue.priority" /></td>
              <td class="whitespace-nowrap px-4 py-3"><StatusBadge :status="issue.status" /></td>
              <td class="hidden whitespace-nowrap px-4 py-3 text-sm text-slate-500 xl:table-cell">
                {{ formatDate(issue.updatedAt) }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <ul class="mt-6 space-y-3 md:hidden">
        <li v-for="issue in issues" :key="issue.id">
          <NuxtLink
            :to="`/issues/${issue.id}`"
            class="block rounded-lg border border-slate-200 bg-white p-4 shadow-sm transition-colors hover:border-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
          >
            <div class="flex items-center justify-between gap-3">
              <span class="font-mono text-xs font-semibold text-sky-700">{{ issue.reference }}</span>
              <StatusBadge :status="issue.status" />
            </div>
            <p class="mt-2 text-sm font-medium text-slate-900">{{ issue.subject }}</p>
            <div class="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <PriorityBadge :priority="issue.priority" />
              <span>{{ issue.projectName ?? projectLabel(projects, issue.project) }}</span>
              <span aria-hidden="true">·</span>
              <span>{{ issue.environmentName }}</span>
              <span aria-hidden="true">·</span>
              <span>{{ issue.categoryName }}</span>
              <span aria-hidden="true">·</span>
              <span>{{ issue.assigneeName ?? 'Unassigned' }}</span>
            </div>
          </NuxtLink>
        </li>
      </ul>

      <div class="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p class="text-sm text-slate-600" role="status">
          Showing {{ (filters.page - 1) * pageSize + 1 }}–{{ Math.min(filters.page * pageSize, total) }} of {{ total }}
        </p>
        <div class="flex items-center gap-2">
          <UButton
            label="Previous"
            icon="i-lucide-chevron-left"
            color="neutral"
            variant="outline"
            size="sm"
            :disabled="filters.page <= 1"
            @click="goToPage(filters.page - 1)"
          />
          <span class="text-sm text-slate-600">Page {{ filters.page }} of {{ totalPages }}</span>
          <UButton
            label="Next"
            trailing-icon="i-lucide-chevron-right"
            color="neutral"
            variant="outline"
            size="sm"
            :disabled="filters.page >= totalPages"
            @click="goToPage(filters.page + 1)"
          />
        </div>
      </div>
    </template>

    <template v-else>
      <div v-if="summaryLoading" class="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <div v-for="n in 5" :key="n" class="surface-card p-5">
          <USkeleton class="h-4 w-24" />
          <USkeleton class="mt-4 h-24 w-full" />
        </div>
        <span class="sr-only" role="status">Loading summary</span>
      </div>

      <UAlert
        v-else-if="summaryError"
        class="mt-6"
        color="error"
        variant="subtle"
        icon="i-lucide-alert-circle"
        title="Could not load the summary"
        :description="summaryError"
      >
        <template #actions>
          <UButton label="Retry" color="error" variant="outline" size="sm" @click="loadSummary" />
        </template>
      </UAlert>

      <template v-else>
        <div class="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <div class="surface-card p-5">
            <p class="text-sm font-semibold text-slate-700">Total issues</p>
            <p class="mt-2 text-3xl font-semibold tabular-nums text-slate-900">{{ summary?.total ?? total }}</p>
            <p class="mt-1 text-xs text-slate-500">Matching the current filters</p>
          </div>
          <SummaryBars
            v-for="group in summaryGroups"
            :key="group.title"
            :title="group.title"
            :rows="group.rows"
            :tone="group.tone"
          />
        </div>
        <p class="mt-3 text-xs text-slate-500">
          Counts include every issue matching the filters, not only the current table page.
        </p>
      </template>
    </template>

    <UModal v-model:open="intakeOpen" title="Create ticket & requester link">
      <template #body>
        <div v-if="generatedLink">
          <UAlert
            color="success"
            variant="subtle"
            icon="i-lucide-check-circle-2"
            title="Ticket created — send this link to the requester"
            description="The requester can fill in the details without signing in. The link is single-use and expires in 7 days."
          />
          <div class="mt-4 flex gap-2">
            <UInput :model-value="generatedLink" readonly class="w-full" aria-label="Requester link" />
            <UButton label="Copy" icon="i-lucide-copy" @click="copyIntakeLink" />
          </div>
          <div class="mt-5 flex justify-end gap-2">
            <UButton
              v-if="generatedIssueId"
              :to="`/issues/${generatedIssueId}`"
              label="Open ticket"
              color="neutral"
              variant="outline"
            />
            <UButton label="Done" @click="intakeOpen = false" />
          </div>
        </div>

        <UForm v-else :schema="intakeSchema" :state="intakeState" class="space-y-4" @submit="createIntake">
          <UAlert
            v-if="intakeError"
            color="error"
            variant="subtle"
            icon="i-lucide-alert-circle"
            :title="intakeError"
            role="alert"
          />
          <UFormField label="Requester" name="requesterId" required>
            <USelect
              v-model="intakeState.requesterId"
              :items="requesterItems"
              :loading="requestersLoading"
              placeholder="Choose a requester"
              class="w-full"
              :disabled="intakeCreating || requestersLoading"
            />
          </UFormField>
          <UFormField label="Working subject" name="subject" required help="The requester can edit this before submitting.">
            <UInput
              v-model="intakeState.subject"
              placeholder="e.g. Laptop cannot reach shared drive"
              class="w-full"
              :disabled="intakeCreating"
            />
          </UFormField>
          <div class="grid gap-4 sm:grid-cols-2">
            <UFormField label="Project" name="project" required>
              <USelect v-model="intakeState.project" :items="projectOptions" class="w-full" :disabled="intakeCreating" />
            </UFormField>
            <UFormField label="Environment" name="environment" required>
              <USelect v-model="intakeState.environment" :items="intakeEnvironmentItems" class="w-full" :disabled="intakeCreating" />
            </UFormField>
            <UFormField label="Category" name="categoryId" required>
              <USelect v-model="intakeState.categoryId" :items="intakeCategoryItems" class="w-full" :disabled="intakeCreating" />
            </UFormField>
            <UFormField label="Priority" name="priority" required>
              <USelect v-model="intakeState.priority" :items="priorityOptions" class="w-full" :disabled="intakeCreating" />
            </UFormField>
          </div>
          <p class="text-xs text-slate-500">
            This creates a draft ticket. The requester completes the description and can adjust these details through a
            secure link. You can share a vendor link after they submit.
          </p>
          <div class="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <UButton label="Cancel" color="neutral" variant="ghost" type="button" :disabled="intakeCreating" @click="intakeOpen = false" />
            <UButton label="Create link" icon="i-lucide-link" type="submit" :loading="intakeCreating" :disabled="intakeCreating" />
          </div>
        </UForm>
      </template>
    </UModal>
  </div>
</template>
