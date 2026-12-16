<script setup lang="ts">
import { z } from 'zod';
import type {
  CreatedShareLink,
  CustomerEffect,
  ImpactArea,
  ImpactLevel,
  Incident,
  IncidentType,
  ProjectSummary,
  RelatedTeam,
  ReportStatus,
  ReputationImpact,
  SystemEffect,
} from '~/types';

const api = useApi();
const { user } = useAuth();
const toast = useToast();

const canManage = computed(() => user.value?.role === 'pjowner' || user.value?.role === 'admin');
const projects = ref<ProjectSummary[]>([]);
const incidents = ref<Incident[]>([]);
const loading = ref(true);
const loadError = ref('');
const filterProject = ref('all');
const view = ref<'list' | 'summary' | 'document'>('summary');
const viewOptions = [
  { label: 'Summary', value: 'summary', icon: 'i-lucide-chart-no-axes-column-increasing' },
  { label: 'List', value: 'list', icon: 'i-lucide-list' },
];
const modalOpen = ref(false);
const editingId = ref<number | null>(null);
const saving = ref(false);
const exportingId = ref<number | null>(null);
const formError = ref('');
const selectedIncidentId = ref<number | null>(null);
const documentIncidents = computed(() =>
  selectedIncidentId.value === null
    ? incidents.value
    : incidents.value.filter((incident) => incident.id === selectedIncidentId.value),
);
const selectedIncident = computed(
  () => incidents.value.find((incident) => incident.id === selectedIncidentId.value) ?? null,
);
const sharingId = ref<number | null>(null);
const shareOpen = ref(false);
const shareUrl = ref('');

const impactFieldSchema = z.object({
  impact: z.string().max(2000, 'Keep impact under 2,000 characters'),
  scope: z.string().max(500, 'Keep scope under 500 characters'),
});

const schema = z
  .object({
    project: z.string().min(1, 'Choose a project'),
    title: z.string().trim().min(3, 'Use at least 3 characters').max(200, 'Keep the title under 200 characters'),
    startedAt: z.string().min(1, 'Choose a start time'),
    endedAt: z.string().optional(),
    systemEffect: z.enum(['none', 'degraded', 'partial_outage', 'full_outage']),
    customerEffect: z.enum(['none', 'minor', 'major', 'critical']),
    reportStatus: z.enum(['draft', 'investigating', 'closed']),
    incidentTypes: z.array(
      z.enum([
        'operations',
        'customer',
        'system',
        'security',
        'compliance',
        'accident',
        'external',
        'internal',
        'other',
      ]),
    ),
    impactLevel: z.enum(['low', 'medium', 'high', 'highest']),
    reputationImpacts: z.array(
      z.enum(['customer', 'media', 'partners', 'departments', 'shareholders', 'employees', 'management', 'none']),
    ),
    hasCost: z.boolean(),
    costAmount: z.union([z.string(), z.number()]).optional(),
    notes: z.string().max(2000, 'Keep notes under 2,000 characters').optional(),
    preventionNotes: z.string().max(2000, 'Keep notes under 2,000 characters').optional(),
    relatedTeams: z.array(z.enum(['finance', 'manager', 'accounting', 'it'])),
    acknowledgements: z.array(z.string().max(200)).max(4),
    impactAssessment: z.object({
      customer: impactFieldSchema,
      operations: impactFieldSchema,
      finance: impactFieldSchema,
      system: impactFieldSchema,
      network: impactFieldSchema,
      compliance: impactFieldSchema,
    }),
  })
  .superRefine((value, ctx) => {
    if (value.endedAt && new Date(value.endedAt) < new Date(value.startedAt)) {
      ctx.addIssue({ code: 'custom', path: ['endedAt'], message: 'End time must be after start time' });
    }
    if (value.hasCost) {
      const amount = Number(value.costAmount);
      if (!value.costAmount || Number.isNaN(amount) || amount < 0) {
        ctx.addIssue({ code: 'custom', path: ['costAmount'], message: 'Enter a loss amount of 0 or more' });
      }
    }
  });

const state = reactive<{
  project: string;
  title: string;
  startedAt: string;
  endedAt: string;
  systemEffect: SystemEffect;
  customerEffect: CustomerEffect;
  reportStatus: ReportStatus;
  incidentTypes: IncidentType[];
  impactLevel: ImpactLevel;
  reputationImpacts: ReputationImpact[];
  hasCost: boolean;
  costAmount: string | number;
  notes: string;
  preventionNotes: string;
  impactAssessment: Record<ImpactArea, { impact: string; scope: string }>;
  relatedTeams: RelatedTeam[];
  acknowledgements: string[];
}>({
  project: '',
  title: '',
  startedAt: '',
  endedAt: '',
  systemEffect: 'none',
  customerEffect: 'none',
  reportStatus: 'investigating',
  incidentTypes: [],
  impactLevel: 'low',
  reputationImpacts: [],
  hasCost: false,
  costAmount: '',
  notes: '',
  preventionNotes: '',
  impactAssessment: emptyImpactAssessment(),
  relatedTeams: [],
  acknowledgements: ['', '', '', ''],
});

const projectOptions = computed(() => activeProjectOptions(projects.value));
const filterOptions = computed(() => [{ label: 'All projects', value: 'all' }, ...projectOptions.value]);
const costOptions = [
  { label: 'No loss', value: 'no' },
  { label: 'Yes, there is a loss', value: 'yes' },
];
const costChoice = computed({
  get: () => (state.hasCost ? 'yes' : 'no'),
  set: (value: string) => {
    state.hasCost = value === 'yes';
  },
});

type SummaryTone = 'sky' | 'amber' | 'emerald' | 'violet';
const incidentSummary = computed(() => {
  const rows = incidents.value;
  const systemRows = SYSTEM_EFFECT_OPTIONS.map((option) => ({
    label: option.label,
    count: rows.filter((incident) => incident.systemEffect === option.value).length,
  })).filter((row) => row.count > 0);
  const customerRows = CUSTOMER_EFFECT_OPTIONS.map((option) => ({
    label: option.label,
    count: rows.filter((incident) => incident.customerEffect === option.value).length,
  })).filter((row) => row.count > 0);
  const byProject = new Map<string, number>();
  for (const incident of rows) {
    byProject.set(incident.projectName, (byProject.get(incident.projectName) ?? 0) + 1);
  }
  const projectRows = [...byProject.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count);

  return {
    total: rows.length,
    totalLoss: rows.reduce(
      (sum, incident) => sum + (incident.hasCost && incident.costAmount !== null ? incident.costAmount : 0),
      0,
    ),
    groups: [
      {
        title: 'Ongoing vs resolved',
        tone: 'sky' as SummaryTone,
        rows: [
          { label: 'Ongoing', count: rows.filter((incident) => !incident.endedAt).length },
          { label: 'Resolved', count: rows.filter((incident) => incident.endedAt).length },
        ].filter((row) => row.count > 0),
      },
      { title: 'Effect to system', tone: 'amber' as SummaryTone, rows: systemRows },
      { title: 'Effect to customer', tone: 'violet' as SummaryTone, rows: customerRows },
      { title: 'By project', tone: 'emerald' as SummaryTone, rows: projectRows },
    ],
  };
});

async function load() {
  loading.value = true;
  loadError.value = '';
  try {
    const projectResult = await api<ProjectSummary[]>('/projects');
    projects.value = projectResult;
    incidents.value = await api<Incident[]>('/incidents', {
      query: filterProject.value === 'all' ? {} : { project: filterProject.value },
    });
  } catch (error) {
    loadError.value = apiErrorMessage(error);
  } finally {
    loading.value = false;
  }
}

async function loadIncidents() {
  loadError.value = '';
  try {
    incidents.value = await api<Incident[]>('/incidents', {
      query: filterProject.value === 'all' ? {} : { project: filterProject.value },
    });
  } catch (error) {
    loadError.value = apiErrorMessage(error);
  }
}

function openNew() {
  editingId.value = null;
  state.project = projectOptions.value[0]?.value ?? '';
  state.title = '';
  state.startedAt = toDateTimeLocal(new Date().toISOString());
  state.endedAt = '';
  state.systemEffect = 'none';
  state.customerEffect = 'none';
  state.reportStatus = 'investigating';
  state.incidentTypes = [];
  state.impactLevel = 'low';
  state.reputationImpacts = [];
  state.hasCost = false;
  state.costAmount = '';
  state.notes = '';
  state.preventionNotes = '';
  state.impactAssessment = emptyImpactAssessment();
  state.relatedTeams = [];
  state.acknowledgements = ['', '', '', ''];
  formError.value = '';
  modalOpen.value = true;
}

function openEdit(incident: Incident) {
  editingId.value = incident.id;
  state.project = incident.project;
  state.title = incident.title;
  state.startedAt = toDateTimeLocal(incident.startedAt);
  state.endedAt = toDateTimeLocal(incident.endedAt);
  state.systemEffect = incident.systemEffect;
  state.customerEffect = incident.customerEffect;
  state.reportStatus = incident.reportStatus ?? 'investigating';
  state.incidentTypes = [...(incident.incidentTypes ?? [])];
  state.impactLevel = incident.impactLevel ?? 'low';
  state.reputationImpacts = [...(incident.reputationImpacts ?? [])];
  state.hasCost = incident.hasCost;
  state.costAmount = incident.costAmount === null ? '' : String(incident.costAmount);
  state.notes = incident.notes ?? '';
  state.preventionNotes = incident.preventionNotes ?? '';
  state.impactAssessment = emptyImpactAssessment();
  for (const area of IMPACT_AREA_OPTIONS) {
    const entry = incident.impactAssessment?.[area.value];
    state.impactAssessment[area.value] = { impact: entry?.impact ?? '', scope: entry?.scope ?? '' };
  }
  state.relatedTeams = [...incident.relatedTeams];
  state.acknowledgements = Array.from({ length: 4 }, (_, index) => incident.acknowledgements?.[index] ?? '');
  formError.value = '';
  modalOpen.value = true;
}

async function save() {
  saving.value = true;
  formError.value = '';
  try {
    const payload = {
      project: state.project,
      title: state.title,
      startedAt: new Date(state.startedAt).toISOString(),
      endedAt: state.endedAt ? new Date(state.endedAt).toISOString() : null,
      systemEffect: state.systemEffect,
      customerEffect: state.customerEffect,
      reportStatus: state.reportStatus,
      incidentTypes: state.incidentTypes,
      impactLevel: state.impactLevel,
      reputationImpacts: state.reputationImpacts,
      hasCost: state.hasCost,
      costAmount: state.hasCost ? Number(state.costAmount) : null,
      notes: state.notes.trim() || null,
      preventionNotes: state.preventionNotes.trim() || null,
      relatedTeams: state.relatedTeams,
      acknowledgements: state.acknowledgements,
      impactAssessment: state.impactAssessment,
    };
    if (editingId.value) {
      await api(`/incidents/${editingId.value}`, { method: 'PATCH', body: payload });
    } else {
      await api('/incidents', { method: 'POST', body: payload });
    }
    modalOpen.value = false;
    await loadIncidents();
    toast.add({
      title: editingId.value ? 'Incident updated' : 'Incident recorded',
      color: 'success',
      icon: 'i-lucide-check-circle-2',
    });
  } catch (error) {
    formError.value = apiErrorMessage(error);
  } finally {
    saving.value = false;
  }
}

function incidentImpactRows(incident: Incident) {
  return IMPACT_AREA_OPTIONS.map((area) => {
    const entry = incident.impactAssessment?.[area.value];
    return { ...area, impact: entry?.impact ?? '', scope: entry?.scope ?? '' };
  }).filter((row) => row.impact || row.scope);
}

function incidentImpactTableRows(incident: Incident) {
  return IMPACT_AREA_OPTIONS.map((area) => {
    const entry = incident.impactAssessment?.[area.value];
    return { ...area, impact: entry?.impact ?? '', scope: entry?.scope ?? '' };
  });
}

function reportLabel(label: string) {
  return label.replace(/\s*\([^)]*\)\s*$/, '');
}

function reportChecklist<T extends string>(labels: Record<T, { label: string }>, selected: T[]) {
  return (Object.keys(labels) as T[]).map((key) => ({
    label: reportLabel(labels[key].label),
    checked: selected.includes(key),
  }));
}

function formatDateOnly(value: string | null) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
}

watch(filterProject, loadIncidents);

watch(view, (value) => {
  if (value !== 'document') selectedIncidentId.value = null;
});

function toggleTeam(team: RelatedTeam, checked: boolean | 'indeterminate') {
  if (checked !== true) {
    state.relatedTeams = state.relatedTeams.filter((value) => value !== team);
    return;
  }
  if (!state.relatedTeams.includes(team)) state.relatedTeams.push(team);
}

function toggleEntry<T extends string>(list: T[], entry: T, checked: boolean | 'indeterminate'): T[] {
  if (checked !== true) return list.filter((value) => value !== entry);
  return list.includes(entry) ? list : [...list, entry];
}

async function exportIncident(incident: Incident) {
  exportingId.value = incident.id;
  try {
    const token = useCookie<string | null>('helpdesk_token');
    const config = useRuntimeConfig();
    const blob = await $fetch<Blob>(`${config.public.apiBase}/incidents/${incident.id}/document`, {
      responseType: 'blob',
      headers: token.value ? { Authorization: `Bearer ${token.value}` } : {},
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${incident.reference} Incident Report.docx`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (error) {
    toast.add({
      title: 'Export failed',
      description: apiErrorMessage(error),
      color: 'error',
      icon: 'i-lucide-alert-circle',
    });
  } finally {
    exportingId.value = null;
  }
}

async function shareIncident(incident: Incident) {
  sharingId.value = incident.id;
  try {
    const result = await api<CreatedShareLink>(`/incidents/${incident.id}/share-link`, { method: 'POST' });
    shareUrl.value = `${window.location.origin}${result.path}`;
    shareOpen.value = true;
  } catch (error) {
    toast.add({
      title: 'Could not create link',
      description: apiErrorMessage(error),
      color: 'error',
      icon: 'i-lucide-alert-circle',
    });
  } finally {
    sharingId.value = null;
  }
}

async function copyShareUrl() {
  try {
    await navigator.clipboard.writeText(shareUrl.value);
    toast.add({ title: 'Link copied', color: 'success', icon: 'i-lucide-copy' });
  } catch {
    toast.add({ title: 'Could not copy', description: 'Select the link and copy it manually.', color: 'error' });
  }
}

function openDocument(incident: Incident) {
  selectedIncidentId.value = incident.id;
  view.value = 'document';
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function backToList() {
  selectedIncidentId.value = null;
  view.value = 'list';
}

function printDocument() {
  window.print();
}

onMounted(load);
</script>

<template>
  <div>
    <div class="page-header print:hidden">
      <div>
        <p class="page-eyebrow">Operations</p>
        <h1 class="text-2xl font-semibold tracking-tight text-slate-900">Incidents</h1>
        <p class="mt-1 text-sm text-slate-600">
          Record outages per project: duration, impact on the system and customers, and any loss cost.
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <UButton
          v-if="view === 'document' && selectedIncidentId"
          label="Back to list"
          icon="i-lucide-arrow-left"
          color="neutral"
          variant="ghost"
          size="lg"
          @click="backToList"
        />
        <UButton
          v-if="view === 'document' && selectedIncident && canManage"
          label="Share"
          icon="i-lucide-share-2"
          color="neutral"
          variant="outline"
          size="lg"
          :loading="sharingId === selectedIncident.id"
          @click="shareIncident(selectedIncident)"
        />
        <UToggleGroup
          v-if="view !== 'document'"
          v-model="view"
          :items="viewOptions"
          size="sm"
          aria-label="Display incidents as"
        />
        <UButton v-if="canManage" label="Record incident" icon="i-lucide-triangle-alert" size="lg" @click="openNew" />
      </div>
    </div>

    <div class="mt-6 flex flex-wrap items-end gap-3 print:hidden">
      <UFormField label="Project" class="w-full sm:w-64">
        <USelect v-model="filterProject" :items="filterOptions" class="w-full" />
      </UFormField>
    </div>

    <div v-if="view === 'list' && loading" class="mt-4 space-y-2 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <USkeleton v-for="n in 3" :key="n" class="h-16 w-full" />
      <span class="sr-only" role="status">Loading incidents</span>
    </div>

    <UAlert
      v-else-if="loadError"
      class="mt-4"
      color="error"
      variant="subtle"
      icon="i-lucide-alert-circle"
      title="Could not load incidents"
      :description="loadError"
    >
      <template #actions>
        <UButton label="Retry" color="error" variant="outline" size="sm" @click="load" />
      </template>
    </UAlert>

    <div v-else-if="view === 'list' && !incidents.length" class="surface-card mt-4 px-6 py-12 text-center">
      <UIcon name="i-lucide-shield-check" class="size-10 text-emerald-600" aria-hidden="true" />
      <h2 class="mt-3 text-lg font-semibold">No incidents recorded</h2>
      <p class="mt-2 text-sm text-slate-600">
        {{ filterProject === 'all' ? 'Nothing has been logged yet.' : 'This project has no incidents yet.' }}
      </p>
      <UButton v-if="canManage" class="mt-5" label="Record incident" icon="i-lucide-plus" @click="openNew" />
    </div>

    <section v-else-if="view === 'list'" class="surface-card mt-4" aria-label="Incident records">
      <ul class="divide-y divide-slate-100">
        <li
          v-for="incident in incidents"
          :key="incident.id"
          class="cursor-pointer p-5 transition-colors hover:bg-slate-50 focus-within:bg-slate-50"
          @click="openDocument(incident)"
        >
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <span class="font-mono text-xs font-semibold text-sky-700">{{ incident.reference }}</span>
                <UBadge :label="incident.projectName" color="info" variant="subtle" size="sm" />
                <UBadge
                  :label="incident.endedAt ? 'Resolved' : 'Ongoing'"
                  :color="incident.endedAt ? 'success' : 'warning'"
                  variant="subtle"
                  size="sm"
                />
              </div>
              <h2 class="mt-2 break-words text-base font-semibold text-slate-900">{{ incident.title }}</h2>
              <p class="mt-1 text-sm text-slate-600">
                {{ formatDate(incident.startedAt) }} → {{ incident.endedAt ? formatDate(incident.endedAt) : 'Ongoing' }}
                <span class="text-slate-400">·</span>
                {{ formatIncidentDuration(incident.startedAt, incident.endedAt) }}
              </p>
            </div>
            <div class="flex flex-wrap items-center gap-1">
              <UButton
                label="View"
                icon="i-lucide-file-text"
                color="primary"
                variant="subtle"
                size="sm"
                @click.stop="openDocument(incident)"
              />
              <UButton
                v-if="canManage"
                label="Share"
                icon="i-lucide-share-2"
                color="neutral"
                variant="ghost"
                size="sm"
                :loading="sharingId === incident.id"
                @click.stop="shareIncident(incident)"
              />
              <UButton
                label="Export"
                icon="i-lucide-download"
                color="neutral"
                variant="ghost"
                size="sm"
                :loading="exportingId === incident.id"
                :disabled="exportingId === incident.id"
                @click.stop="exportIncident(incident)"
              />
              <UButton
                v-if="canManage"
                label="Edit"
                icon="i-lucide-pencil"
                color="neutral"
                variant="ghost"
                size="sm"
                @click.stop="openEdit(incident)"
              />
            </div>
          </div>

          <div class="mt-4 grid gap-3 sm:grid-cols-3">
            <div>
              <p class="text-xs font-medium uppercase tracking-wide text-slate-500">Effect to system</p>
              <UBadge
                class="mt-1"
                :label="SYSTEM_EFFECT_META[incident.systemEffect].label"
                :color="SYSTEM_EFFECT_META[incident.systemEffect].color"
                variant="subtle"
                size="sm"
              />
            </div>
            <div>
              <p class="text-xs font-medium uppercase tracking-wide text-slate-500">Effect to customer</p>
              <UBadge
                class="mt-1"
                :label="CUSTOMER_EFFECT_META[incident.customerEffect].label"
                :color="CUSTOMER_EFFECT_META[incident.customerEffect].color"
                variant="subtle"
                size="sm"
              />
            </div>
            <div>
              <p class="text-xs font-medium uppercase tracking-wide text-slate-500">Loss cost</p>
              <p class="mt-1 text-sm text-slate-900">
                {{ incident.hasCost && incident.costAmount !== null ? formatAmount(incident.costAmount) : 'No loss' }}
              </p>
            </div>
          </div>

          <div v-if="incident.relatedTeams.length" class="mt-3 flex flex-wrap items-center gap-2">
            <span class="text-xs font-medium uppercase tracking-wide text-slate-500">Related teams</span>
            <UBadge
              v-for="team in incident.relatedTeams"
              :key="team"
              :label="RELATED_TEAM_META[team].label"
              color="neutral"
              variant="subtle"
              size="sm"
            />
          </div>

          <div v-if="incidentImpactRows(incident).length" class="mt-4 border-t border-slate-100 pt-3">
            <p class="text-xs font-medium uppercase tracking-wide text-slate-500">ການປະເມີນຜົນກະທົບ</p>
            <div class="mt-2 grid gap-3 sm:grid-cols-2">
              <div v-for="row in incidentImpactRows(incident)" :key="row.value" class="rounded-md bg-slate-50 p-3">
                <p class="text-sm font-semibold text-slate-800">
                  {{ row.label }}
                  <span class="text-xs font-normal text-slate-500">{{ row.english }}</span>
                </p>
                <p v-if="row.impact" class="mt-1 whitespace-pre-line break-words text-sm text-slate-700">{{ row.impact }}</p>
                <p v-if="row.scope" class="mt-1 break-words text-xs text-slate-500">
                  ຂອບເຂດ ຫຼື ມູນຄ່າ: {{ row.scope }}
                </p>
              </div>
            </div>
          </div>

          <div
            v-if="incident.notes || incident.preventionNotes"
            class="mt-4 grid gap-4 border-t border-slate-100 pt-3 sm:grid-cols-2"
          >
            <div v-if="incident.notes">
              <p class="text-xs font-medium uppercase tracking-wide text-slate-500">How to control the situation</p>
              <p class="mt-1 whitespace-pre-line break-words text-sm text-slate-600">{{ incident.notes }}</p>
            </div>
            <div v-if="incident.preventionNotes">
              <p class="text-xs font-medium uppercase tracking-wide text-slate-500">How to prevent the incident</p>
              <p class="mt-1 whitespace-pre-line break-words text-sm text-slate-600">{{ incident.preventionNotes }}</p>
            </div>
          </div>
        </li>
      </ul>
    </section>

    <template v-else-if="view === 'summary'">
      <div class="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <div class="surface-card p-5">
          <p class="text-sm font-semibold text-slate-700">Total incidents</p>
          <p class="mt-2 text-3xl font-semibold tabular-nums text-slate-900">{{ incidentSummary.total }}</p>
          <p class="mt-1 text-xs text-slate-500">Matching the current project filter</p>
        </div>
        <div class="surface-card p-5">
          <p class="text-sm font-semibold text-slate-700">Total loss cost</p>
          <p class="mt-2 text-3xl font-semibold tabular-nums text-slate-900">
            {{ incidentSummary.totalLoss ? formatAmount(incidentSummary.totalLoss) : 'No loss' }}
          </p>
          <p class="mt-1 text-xs text-slate-500">Sum of recorded loss amounts</p>
        </div>
        <SummaryBars
          v-for="group in incidentSummary.groups"
          :key="group.title"
          :title="group.title"
          :rows="group.rows"
          :tone="group.tone"
        />
      </div>
      <p v-if="!incidents.length" class="mt-4 text-sm text-slate-500">No incidents recorded for this filter.</p>
      <p class="mt-3 text-xs text-slate-500">Graphs include every incident matching the project filter.</p>
    </template>

    <template v-else>
      <div class="incident-font mx-auto mt-4 w-full max-w-[210mm] bg-white p-6 shadow-sm ring-1 ring-slate-200 sm:p-10 print:mt-0 print:max-w-none print:p-0 print:shadow-none print:ring-0">
        <div class="mb-4 flex justify-end print:hidden">
          <UButton
            label="Print / PDF"
            icon="i-lucide-printer"
            color="neutral"
            variant="outline"
            size="sm"
            @click="printDocument"
          />
        </div>
        <table class="w-full border-collapse">
          <thead>
            <tr>
              <td><DocumentHeader /></td>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>

        <p v-if="!documentIncidents.length" class="mt-8 text-sm text-slate-500">No incidents recorded for this filter.</p>

        <article
          v-for="incident in documentIncidents"
          :key="incident.id"
          class="mt-8 border-t border-slate-200 pt-8 first:mt-0 first:border-t-0 first:pt-0 print:break-inside-avoid"
        >
          <header class="text-center">
            <h2 class="text-lg font-semibold text-slate-900">ບົດລາຍງານດ້ານເຫດການ</h2>
            <p class="text-sm text-slate-700">Incident Report</p>
          </header>

          <table class="mt-5 w-full border-collapse text-sm text-slate-900">
            <tbody>
              <tr>
                <th class="w-2/5 border border-slate-400 bg-slate-50 px-2 py-1.5 text-left align-top font-medium">ເລກອ້າງອີງເຫດການ</th>
                <td class="border border-slate-400 px-2 py-1.5 align-top">{{ incident.reference }}</td>
              </tr>
              <tr>
                <th class="border border-slate-400 bg-slate-50 px-2 py-1.5 text-left align-top font-medium">ຊື່ເຫດການ</th>
                <td class="border border-slate-400 px-2 py-1.5 align-top">{{ incident.title }}</td>
              </tr>
              <tr>
                <th class="border border-slate-400 bg-slate-50 px-2 py-1.5 text-left align-top font-medium">ສະຖານະບົດລາຍງານ</th>
                <td class="border border-slate-400 px-2 py-1.5 align-top">
                  <span class="flex flex-wrap gap-x-4 gap-y-1">
                    <span v-for="item in reportChecklist(REPORT_STATUS_META, [incident.reportStatus])" :key="item.label">
                      {{ item.checked ? '☑' : '☐' }} {{ item.label }}
                    </span>
                  </span>
                </td>
              </tr>
              <tr>
                <th class="border border-slate-400 bg-slate-50 px-2 py-1.5 text-left align-top font-medium">ວັນທີລາຍງານ</th>
                <td class="border border-slate-400 px-2 py-1.5 align-top">{{ formatDate(incident.createdAt) }}</td>
              </tr>
              <tr>
                <th class="border border-slate-400 bg-slate-50 px-2 py-1.5 text-left align-top font-medium">ຈັດທຳໂດຍ</th>
                <td class="border border-slate-400 px-2 py-1.5 align-top">{{ incident.createdByName ?? '—' }}</td>
              </tr>
              <tr>
                <th class="border border-slate-400 bg-slate-50 px-2 py-1.5 text-left align-top font-medium">ຜູ້ຮັບຜິດຊອບເຫດການ</th>
                <td class="border border-slate-400 px-2 py-1.5 align-top">{{ incident.createdByName ?? '—' }}</td>
              </tr>
              <tr>
                <th class="border border-slate-400 bg-slate-50 px-2 py-1.5 text-left align-top font-medium">ປະເພດເຫດການ</th>
                <td class="border border-slate-400 px-2 py-1.5 align-top">
                  <span class="flex flex-wrap gap-x-4 gap-y-1">
                    <span v-for="item in reportChecklist(INCIDENT_TYPE_META, incident.incidentTypes)" :key="item.label">
                      {{ item.checked ? '☑' : '☐' }} {{ item.label }}
                    </span>
                  </span>
                </td>
              </tr>
              <tr>
                <th class="border border-slate-400 bg-slate-50 px-2 py-1.5 text-left align-top font-medium">ລະດັບຜົນກະທົບ</th>
                <td class="border border-slate-400 px-2 py-1.5 align-top">
                  <span class="flex flex-wrap gap-x-4 gap-y-1">
                    <span v-for="item in reportChecklist(IMPACT_LEVEL_META, [incident.impactLevel])" :key="item.label">
                      {{ item.checked ? '☑' : '☐' }} {{ item.label }}
                    </span>
                  </span>
                </td>
              </tr>
              <tr>
                <th class="border border-slate-400 bg-slate-50 px-2 py-1.5 text-left align-top font-medium">ຜົນກະທົບຕໍ່ພາບລັກ</th>
                <td class="border border-slate-400 px-2 py-1.5 align-top">
                  <span class="flex flex-wrap gap-x-4 gap-y-1">
                    <span v-for="item in reportChecklist(REPUTATION_IMPACT_META, incident.reputationImpacts)" :key="item.label">
                      {{ item.checked ? '☑' : '☐' }} {{ item.label }}
                    </span>
                  </span>
                </td>
              </tr>
            </tbody>
          </table>

          <h3 class="mt-5 text-sm font-semibold text-slate-900">1. ລາຍລະອຽດເຫດການ</h3>
          <table class="mt-2 w-full border-collapse text-sm text-slate-900">
            <tbody>
              <tr>
                <th class="w-2/5 border border-slate-400 bg-slate-50 px-2 py-1.5 text-left align-top font-medium">ວັນທີ ແລະ ເວລາເກີດເຫດ</th>
                <td class="border border-slate-400 px-2 py-1.5 align-top">{{ formatDate(incident.startedAt) }}</td>
              </tr>
              <tr>
                <th class="border border-slate-400 bg-slate-50 px-2 py-1.5 text-left align-top font-medium">ວັນທີ ແລະ ເວລາສິ້ນສຸດ</th>
                <td class="border border-slate-400 px-2 py-1.5 align-top">{{ incident.endedAt ? formatDate(incident.endedAt) : '—' }}</td>
              </tr>
              <tr>
                <th class="border border-slate-400 bg-slate-50 px-2 py-1.5 text-left align-top font-medium">ສະຖານທີ່ ຫຼື ຊ່ອງທາງ</th>
                <td class="border border-slate-400 px-2 py-1.5 align-top">{{ incident.projectName }}</td>
              </tr>
              <tr>
                <th class="border border-slate-400 bg-slate-50 px-2 py-1.5 text-left align-top font-medium">ກວດພົບໂດຍ</th>
                <td class="border border-slate-400 px-2 py-1.5 align-top">{{ incident.createdByName ?? '—' }}</td>
              </tr>
              <tr>
                <th class="border border-slate-400 bg-slate-50 px-2 py-1.5 text-left align-top font-medium">ວັນທີກວດພົບເຫັນ</th>
                <td class="border border-slate-400 px-2 py-1.5 align-top">{{ formatDateOnly(incident.startedAt) }}</td>
              </tr>
              <tr>
                <th class="border border-slate-400 bg-slate-50 px-2 py-1.5 text-left align-top font-medium">ຜູ້ໃຫ້ບໍລິການ ຫຼື ຄູ່ຮ່ວມທີ່ກ່ຽວຂ້ອງ</th>
                <td class="border border-slate-400 px-2 py-1.5 align-top">
                  {{ incident.relatedTeams.map((team) => RELATED_TEAM_META[team].label).join(', ') || '—' }}
                </td>
              </tr>
              <tr>
                <th class="border border-slate-400 bg-slate-50 px-2 py-1.5 text-left align-top font-medium">ປະເພດຜົນກະທົບ</th>
                <td class="border border-slate-400 px-2 py-1.5 align-top">
                  <span class="flex flex-wrap gap-x-4 gap-y-1">
                    <span>ລະບົບ: {{ SYSTEM_EFFECT_META[incident.systemEffect].label }}</span>
                    <span>ລູກຄ້າ: {{ CUSTOMER_EFFECT_META[incident.customerEffect].label }}</span>
                  </span>
                </td>
              </tr>
              <tr>
                <th class="border border-slate-400 bg-slate-50 px-2 py-1.5 text-left align-top font-medium">ຂໍ້ມູນເຫດການ</th>
                <td class="whitespace-pre-line border border-slate-400 px-2 py-1.5 align-top">{{ incident.notes || '—' }}</td>
              </tr>
              <tr>
                <th class="border border-slate-400 bg-slate-50 px-2 py-1.5 text-left align-top font-medium">ຄວາມກ່ຽວຂ້ອງດ້ານກົດລະບຽບ</th>
                <td class="whitespace-pre-line border border-slate-400 px-2 py-1.5 align-top">
                  {{ incident.impactAssessment?.compliance?.impact || incident.impactAssessment?.compliance?.scope || '—' }}
                </td>
              </tr>
            </tbody>
          </table>

          <h3 class="mt-5 text-sm font-semibold text-slate-900">2. ການປະເມີນຜົນກະທົບ</h3>
          <table class="mt-2 w-full border-collapse text-sm text-slate-900">
            <thead>
              <tr>
                <th class="w-1/4 border border-slate-400 bg-slate-50 px-2 py-1.5 text-left align-top font-medium">ດ້ານທີ່ກະທົບ</th>
                <th class="border border-slate-400 bg-slate-50 px-2 py-1.5 text-left align-top font-medium">ຜົນກະທົບທີ່ພົບ</th>
                <th class="w-1/3 border border-slate-400 bg-slate-50 px-2 py-1.5 text-left align-top font-medium">ຂອບເຂດ ຫຼື ມູນຄ່າ</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in incidentImpactTableRows(incident)" :key="row.value">
                <td class="border border-slate-400 px-2 py-1.5 align-top font-medium">{{ row.label }}</td>
                <td class="whitespace-pre-line border border-slate-400 px-2 py-1.5 align-top">{{ row.impact || '—' }}</td>
                <td class="whitespace-pre-line border border-slate-400 px-2 py-1.5 align-top">{{ row.scope || 'N/A' }}</td>
              </tr>
            </tbody>
          </table>

          <h3 class="mt-5 text-sm font-semibold text-slate-900">3. ການຄວບຄຸມເຫດການ</h3>
          <table class="mt-2 w-full border-collapse text-sm text-slate-900">
            <tbody>
              <tr>
                <th class="w-2/5 border border-slate-400 bg-slate-50 px-2 py-1.5 text-left align-top font-medium">ການແກ້ໄຂບັນຫາ</th>
                <td class="whitespace-pre-line border border-slate-400 px-2 py-1.5 align-top">{{ incident.notes || '—' }}</td>
              </tr>
              <tr>
                <th class="border border-slate-400 bg-slate-50 px-2 py-1.5 text-left align-top font-medium">ວິທີປ້ອງກັນບໍ່ໃຫ້ເກີດຂື້ນອີກ</th>
                <td class="whitespace-pre-line border border-slate-400 px-2 py-1.5 align-top">{{ incident.preventionNotes || '—' }}</td>
              </tr>
            </tbody>
          </table>
          <table class="mt-5 w-full border-collapse text-sm text-slate-900">
      <tbody>
        <tr>
          <th class="w-1/4 border border-slate-400 bg-slate-50 px-2 py-1.5 text-left align-top font-medium">ຈັດທຳໂດຍ</th>
          <td class="h-16 border border-slate-400 px-2 py-1.5 align-top"></td>
          <td class="h-16 border border-slate-400 px-2 py-1.5 align-top w-1/4"></td>
        </tr>
        <template v-for="line in 4" :key="line">
          <tr>
            <th class="border border-slate-400 bg-slate-50 px-2 py-1.5 text-left align-top font-medium">ຮັບຮູ້ໂດຍ</th>
            <td class="min-h-16 whitespace-pre-line border border-slate-400 px-2 py-1.5 align-top">{{ incident.acknowledgements?.[line - 1] || '' }}</td>
            <td class="min-h-16 whitespace-pre-line border border-slate-400 px-2 py-1.5 align-top"></td>
          </tr>
          <tr>
            <th class="border border-slate-400 bg-slate-50 px-2 py-1.5 text-left align-top font-medium">ຄໍາຄິດເຫັນ</th>
            <td class="h-16 border border-slate-400 px-2 py-1.5 align-top"></td>
            <td class="h-16 border border-slate-400 px-2 py-1.5 align-top"></td>
          </tr>
        </template>
      </tbody>
    </table>
        </article>

              </td>
            </tr>
          </tbody>
          <tfoot>
            <tr>
              <td><DocumentFooter /></td>
            </tr>
          </tfoot>
        </table>
      </div>
    </template>

    <UModal
      v-model:open="modalOpen"
      :title="editingId ? 'Edit incident' : 'Record incident'"
      :dismissible="false"
      :close="!saving"
      :ui="{ content: 'max-w-5xl' }"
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
        <UForm :schema="schema" :state="state" class="space-y-4" @submit="save">
          <UFormField label="Title" name="title" required>
            <UInput v-model="state.title" placeholder="What happened?" class="w-full" :disabled="saving" />
          </UFormField>

          <div class="grid gap-4 sm:grid-cols-2">
            <UFormField label="Project" name="project" required>
              <USelect v-model="state.project" :items="projectOptions" class="w-full" :disabled="saving" />
            </UFormField>
            <UFormField label="Start time" name="startedAt" required>
              <UInput v-model="state.startedAt" type="datetime-local" class="w-full" :disabled="saving" />
            </UFormField>
          </div>

          <UFormField label="End time" name="endedAt" help="Leave blank while the incident is ongoing.">
            <UInput v-model="state.endedAt" type="datetime-local" class="w-full" :disabled="saving" />
          </UFormField>

          <div class="grid gap-4 sm:grid-cols-2">
            <UFormField label="Report status" name="reportStatus" required>
              <USelect v-model="state.reportStatus" :items="REPORT_STATUS_OPTIONS" class="w-full" :disabled="saving" />
            </UFormField>
            <UFormField label="Impact level" name="impactLevel" required>
              <USelect v-model="state.impactLevel" :items="IMPACT_LEVEL_OPTIONS" class="w-full" :disabled="saving" />
            </UFormField>
          </div>

          <UFormField label="Incident type" name="incidentTypes" help="Choose every type that applies.">
            <div class="flex flex-wrap gap-x-5 gap-y-2 pt-1">
              <UCheckbox
                v-for="type in INCIDENT_TYPE_OPTIONS"
                :key="type.value"
                :label="type.label"
                :model-value="state.incidentTypes.includes(type.value)"
                :disabled="saving"
                @update:model-value="(checked) => (state.incidentTypes = toggleEntry(state.incidentTypes, type.value, checked))"
              />
            </div>
          </UFormField>

          <div class="grid gap-4 sm:grid-cols-2">
            <UFormField label="Effect to system" name="systemEffect" required>
              <USelect v-model="state.systemEffect" :items="SYSTEM_EFFECT_OPTIONS" class="w-full" :disabled="saving" />
            </UFormField>
            <UFormField label="Effect to customer" name="customerEffect" required>
              <USelect v-model="state.customerEffect" :items="CUSTOMER_EFFECT_OPTIONS" class="w-full" :disabled="saving" />
            </UFormField>
          </div>

          <div class="grid gap-4 sm:grid-cols-2">
            <UFormField label="Any loss cost?" name="hasCost" required>
              <USelect v-model="costChoice" :items="costOptions" class="w-full" :disabled="saving" />
            </UFormField>
            <UFormField v-if="state.hasCost" label="Loss amount" name="costAmount" required>
              <UInput v-model="state.costAmount" type="number" min="0" step="0.01" placeholder="0.00" class="w-full" :disabled="saving" />
            </UFormField>
          </div>

          <UFormField label="Related teams" name="relatedTeams" help="Teams involved in or affected by this incident.">
            <div class="flex flex-wrap gap-x-5 gap-y-2 pt-1">
              <UCheckbox
                v-for="team in RELATED_TEAM_OPTIONS"
                :key="team.value"
                :label="team.label"
                :model-value="state.relatedTeams.includes(team.value)"
                :disabled="saving"
                @update:model-value="(checked) => toggleTeam(team.value, checked)"
              />
            </div>
          </UFormField>

          <UFormField label="Reputation impact" name="reputationImpacts" help="Who could be affected reputation-wise. Choose every group that applies.">
            <div class="flex flex-wrap gap-x-5 gap-y-2 pt-1">
              <UCheckbox
                v-for="impact in REPUTATION_IMPACT_OPTIONS"
                :key="impact.value"
                :label="impact.label"
                :model-value="state.reputationImpacts.includes(impact.value)"
                :disabled="saving"
                @update:model-value="(checked) => (state.reputationImpacts = toggleEntry(state.reputationImpacts, impact.value, checked))"
              />
            </div>
          </UFormField>

          <div class="rounded-md border border-slate-200 p-4">
            <p class="text-sm font-semibold text-slate-800">ຮັບຮູ້ໂດຍ</p>
            <p class="mt-0.5 text-xs text-slate-500">Acknowledgements</p>
            <div class="mt-3 grid gap-3 sm:grid-cols-2">
              <UFormField
                v-for="(_, index) in state.acknowledgements"
                :key="index"
                :label="`ຮັບຮູ້ໂດຍ ${index + 1}`"
                :name="`acknowledgements.${index}`"
              >
                <UTextarea
                  v-model="state.acknowledgements[index]"
                  :rows="2"
                  class="w-full"
                  :disabled="saving"
                  placeholder="Name and title"
                />
              </UFormField>
            </div>
          </div>

          <UFormField label="How to control the situation" name="notes" help="What was done to stop the incident and restore service.">
            <UTextarea v-model="state.notes" :rows="4" class="w-full" :disabled="saving" />
          </UFormField>

          <UFormField label="How to prevent the incident" name="preventionNotes" help="What should be changed to stop this happening again.">
            <UTextarea v-model="state.preventionNotes" :rows="4" class="w-full" :disabled="saving" />
          </UFormField>

          <div class="rounded-md border border-slate-200 p-4">
            <p class="text-sm font-semibold text-slate-800">ການປະເມີນຜົນກະທົບ</p>
            <p class="mt-0.5 text-xs text-slate-500">Impact assessment</p>
            <div class="mt-4 space-y-4">
              <div v-for="area in IMPACT_AREA_OPTIONS" :key="area.value">
                <p class="text-sm font-medium text-slate-700">
                  {{ area.label }}
                  <span class="text-xs font-normal text-slate-500">{{ area.english }}</span>
                </p>
                <div class="mt-2 grid gap-3 sm:grid-cols-2">
                  <UFormField label="ຜົນກະທົບທີ່ພົບ" :name="`impactAssessment.${area.value}.impact`">
                    <UTextarea
                      v-model="state.impactAssessment[area.value].impact"
                      :rows="2"
                      class="w-full"
                      :disabled="saving"
                    />
                  </UFormField>
                  <UFormField label="ຂອບເຂດ ຫຼື ມູນຄ່າ" :name="`impactAssessment.${area.value}.scope`">
                    <UTextarea
                      v-model="state.impactAssessment[area.value].scope"
                      :rows="2"
                      class="w-full"
                      :disabled="saving"
                    />
                  </UFormField>
                </div>
              </div>
            </div>
          </div>

          <div class="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <UButton label="Cancel" color="neutral" variant="ghost" type="button" :disabled="saving" @click="modalOpen = false" />
            <UButton :label="editingId ? 'Save changes' : 'Record incident'" type="submit" :loading="saving" :disabled="saving" />
          </div>
        </UForm>
      </template>
    </UModal>

    <UModal v-model:open="shareOpen" title="Incident share link">
      <template #body>
        <UAlert
          color="success"
          variant="subtle"
          icon="i-lucide-link"
          title="Read-only link ready"
          description="Anyone with this link can view this incident report without signing in. It expires in 30 days."
        />
        <div class="mt-4 flex gap-2">
          <UInput :model-value="shareUrl" readonly class="w-full" aria-label="Incident share link" />
          <UButton label="Copy" icon="i-lucide-copy" @click="copyShareUrl" />
        </div>
        <div class="mt-5 flex justify-end">
          <UButton label="Done" @click="shareOpen = false" />
        </div>
      </template>
    </UModal>
  </div>
</template>
