<script setup lang="ts">
const { user, fetchMe, logout } = useAuth();
const mobileOpen = ref(false);

onMounted(() => {
  if (!user.value) fetchMe();
});
</script>

<template>
  <div class="min-h-dvh bg-slate-50 print:bg-white">
    <a
      href="#main-content"
      class="sr-only rounded-md bg-white px-4 py-2 text-sm font-medium text-slate-900 shadow focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 print:hidden"
    >
      Skip to content
    </a>

    <aside
      class="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-slate-800 bg-slate-900 px-4 py-5 lg:flex print:hidden"
    >
      <NuxtLink to="/" class="flex items-center gap-3 rounded-md px-2 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400">
        <span class="flex size-9 items-center justify-center rounded-md bg-sky-600 text-white">
          <UIcon name="i-lucide-life-buoy" class="size-5" aria-hidden="true" />
        </span>
        <span>
          <span class="block text-sm font-semibold text-white">Helpdesk</span>
          <span class="block text-xs text-slate-400">IT support</span>
        </span>
      </NuxtLink>

      <div class="mt-8 flex-1">
        <p class="px-3 pb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">Workspace</p>
        <AppNav :role="user?.role" />
      </div>

      <div class="border-t border-slate-800 pt-4">
        <div class="flex items-center gap-3 px-2">
          <UAvatar :alt="user?.name ?? 'User'" :text="user?.name?.charAt(0) ?? '?'" size="sm" class="bg-slate-700 text-white" />
          <div class="min-w-0 flex-1">
            <p class="truncate text-sm font-medium text-white">{{ user?.name ?? 'Loading…' }}</p>
            <p class="truncate text-xs text-slate-400">{{ roleLabel(user?.role) }}</p>
          </div>
          <UButton
            icon="i-lucide-log-out"
            color="neutral"
            variant="ghost"
            size="sm"
            aria-label="Sign out"
            title="Sign out"
            class="text-slate-300 hover:text-white"
            @click="logout"
          />
        </div>
      </div>
    </aside>

    <header class="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4 lg:hidden print:hidden">
      <div class="flex items-center gap-2">
        <UButton
          icon="i-lucide-menu"
          color="neutral"
          variant="ghost"
          aria-label="Open navigation"
          @click="mobileOpen = true"
        />
        <NuxtLink to="/" class="flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500">
          <span class="flex size-8 items-center justify-center rounded-md bg-slate-900 text-white">
            <UIcon name="i-lucide-life-buoy" class="size-4" aria-hidden="true" />
          </span>
          <span class="text-sm font-semibold text-slate-900">Helpdesk</span>
        </NuxtLink>
      </div>
      <UAvatar :alt="user?.name ?? 'User'" :text="user?.name?.charAt(0) ?? '?'" size="sm" class="bg-slate-200 text-slate-700" />
    </header>

    <USlideover v-model:open="mobileOpen" side="left" title="Navigation" class="lg:hidden">
      <template #body>
        <div class="flex h-full flex-col">
          <div class="flex items-center gap-3 px-1 pb-6">
            <span class="flex size-9 items-center justify-center rounded-md bg-slate-900 text-white">
              <UIcon name="i-lucide-life-buoy" class="size-5" aria-hidden="true" />
            </span>
            <div>
              <p class="text-sm font-semibold text-slate-900">Helpdesk</p>
              <p class="text-xs text-slate-500">IT support</p>
            </div>
          </div>
          <AppNav :role="user?.role" light @navigate="mobileOpen = false" />
          <div class="mt-auto border-t border-slate-200 pt-4">
            <div class="flex items-center gap-3">
              <UAvatar :alt="user?.name ?? 'User'" :text="user?.name?.charAt(0) ?? '?'" size="sm" />
              <div class="min-w-0 flex-1">
                <p class="truncate text-sm font-medium text-slate-900">{{ user?.name }}</p>
                <p class="truncate text-xs text-slate-500">{{ roleLabel(user?.role) }}</p>
              </div>
              <UButton icon="i-lucide-log-out" color="neutral" variant="ghost" aria-label="Sign out" @click="logout" />
            </div>
          </div>
        </div>
      </template>
    </USlideover>

    <main id="main-content" tabindex="-1" class="min-w-0 lg:pl-64 print:pl-0">
      <div class="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8 print:max-w-none print:p-0">
        <slot />
      </div>
    </main>
  </div>
</template>
