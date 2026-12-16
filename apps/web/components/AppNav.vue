<script setup lang="ts">
import type { Role } from '~/types';

const props = defineProps<{ role?: Role; light?: boolean }>();
defineEmits<{ navigate: [] }>();

const route = useRoute();

const items = computed(() => {
  const nav = [
    { label: 'Issues', to: '/', icon: 'i-lucide-ticket' },
    //{ label: 'New issue', to: '/issues/new', icon: 'i-lucide-circle-plus' },
    { label: 'Incidents', to: '/incidents', icon: 'i-lucide-triangle-alert' },
  ];
  if (props.role === 'admin') {
    nav.push({ label: 'Projects', to: '/admin/projects', icon: 'i-lucide-folder-cog' });
    nav.push({ label: 'Categories', to: '/admin/categories', icon: 'i-lucide-tags' });
    nav.push({ label: 'Jira projects', to: '/admin/jira', icon: 'i-lucide-plug' });
    nav.push({ label: 'Mail', to: '/admin/mail', icon: 'i-lucide-mail' });
    nav.push({ label: 'Users', to: '/admin/users', icon: 'i-lucide-users' });
  }
  return nav;
});

function isActive(to: string) {
  if (to === '/') return route.path === '/' || (route.path.startsWith('/issues/') && route.path !== '/issues/new');
  return route.path === to || route.path.startsWith(`${to}/`);
}
</script>

<template>
  <nav aria-label="Main navigation" class="flex flex-col gap-1">
    <template v-for="item in items" :key="item.to">
      <p v-if="item.to === '/admin/projects'" class="mt-6 px-3 pb-2 text-xs font-semibold uppercase tracking-wider" :class="light ? 'text-slate-500' : 'text-slate-400'">Settings</p>
    <NuxtLink
      :to="item.to"
      class="flex min-h-11 items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
      :class="
        isActive(item.to)
          ? (light ? 'bg-sky-50 text-sky-800 ring-1 ring-inset ring-sky-200' : 'bg-sky-500/15 text-sky-100 ring-1 ring-inset ring-sky-400/30')
          : (light ? 'text-slate-600 hover:bg-slate-100 hover:text-slate-900' : 'text-slate-300 hover:bg-white/5 hover:text-white')
      "
      :aria-current="isActive(item.to) ? 'page' : undefined"
      @click="$emit('navigate')"
    >
      <UIcon :name="item.icon" class="size-5 shrink-0" aria-hidden="true" />
      <span>{{ item.label }}</span>
    </NuxtLink>
    </template>
  </nav>
</template>
