<template>
  <div class="min-h-dvh bg-slate-50 print:bg-white">
    <header class="border-b border-slate-200 bg-white print:hidden">
      <div class="mx-auto flex h-16 max-w-3xl items-center justify-between px-4 sm:px-6">
        <NuxtLink to="/" class="flex items-center gap-3">
          <span class="flex size-9 items-center justify-center rounded-md bg-slate-900 text-white">
            <UIcon name="i-lucide-life-buoy" class="size-5" aria-hidden="true" />
          </span>
          <span>
            <span class="block text-sm font-semibold text-slate-900">Helpdesk</span>
            <span class="block text-xs text-slate-500">Secure shared link</span>
          </span>
        </NuxtLink>
        <UBadge color="neutral" variant="subtle" label="No sign-in required" size="sm" />
      </div>
    </header>
    <main class="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6 lg:py-12 print:max-w-none print:p-0">
      <slot />
    </main>
    <footer class="pb-8 text-center text-xs text-slate-500 print:hidden">
      This link is personal and expires automatically. Do not forward it publicly.
    </footer>
  </div>
</template>
