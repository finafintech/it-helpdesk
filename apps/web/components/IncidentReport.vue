<script setup lang="ts">
import type { ImpactArea, Incident } from '~/types';

defineProps<{ incident: Incident }>();

function reportLabel(label: string) {
  return label.replace(/\s*\([^)]*\)\s*$/, '');
}

function reportChecklist<T extends string>(labels: Record<T, { label: string }>, selected: T[]) {
  return (Object.keys(labels) as T[]).map((key) => ({
    label: reportLabel(labels[key].label),
    checked: selected.includes(key),
  }));
}

function impactRows(incident: Incident) {
  return IMPACT_AREA_OPTIONS.map((area: { value: ImpactArea; label: string }) => {
    const entry = incident.impactAssessment?.[area.value];
    return { ...area, impact: entry?.impact ?? '', scope: entry?.scope ?? '' };
  });
}

function formatDateOnly(value: string | null) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
}
</script>

<template>
  <article class="mt-8 border-t border-slate-200 pt-8 first:mt-0 first:border-t-0 first:pt-0 print:break-inside-avoid">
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
          <td class="border border-slate-400 px-2 py-1.5 align-top">{{ incident.createdByName ?? '—' }} (helpdesk)</td>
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
        <tr v-for="row in impactRows(incident)" :key="row.value">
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
</template>
