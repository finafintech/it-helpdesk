# Frontend Architecture

## Stack
Nuxt 4, Vue 3, TypeScript, Tailwind CSS 4, Nuxt UI 4, `useState` for the current user. Pinia is not needed yet.

## Implemented application structure
```
apps/web/
  app.vue                 UApp wrapper + layouts
  layouts/default.vue     sidebar + mobile slideover navigation, user menu
  layouts/auth.vue        login layout
  pages/login.vue
  pages/index.vue         issue list, filters, agent "Requester link" intake modal
  pages/issues/new.vue
  pages/issues/[id].vue   detail, activity, attachments, vendor updates, link generation
  pages/share/[token].vue   public one-link page: intake → waiting → vendor stages
  pages/intake/[token].vue  legacy redirect to /share
  pages/vendor/[token].vue  legacy redirect to /share
  pages/admin/categories.vue
  pages/admin/projects.vue  per-project Jira settings
  layouts/public.vue      public magic-link layout
  components/             AppNav, StatusBadge, PriorityBadge
  composables/useApi.ts   authenticated $fetch wrapper + 401 handling
  composables/useAuth.ts  token cookie, login/logout, current user
  middleware/auth.global.ts
  middleware/admin.ts
  types/index.ts
  utils/issue.ts          status/priority metadata, transitions, formatting, errors
```

## Rendering and API access
- The app is a client-rendered SPA (`ssr: false`) because the API is a separate origin in local development. This avoids a dual server/browser API base URL.
- `runtimeConfig.public.apiBase` is configurable with `NUXT_PUBLIC_API_BASE`.
- `useApi()` adds the bearer token from the `helpdesk_token` cookie and redirects to `/login` on `401`.
- The auth cookie is readable by client-side code (not `httpOnly`). This is acceptable for the internal MVP because the API is authoritative and tokens expire after 8 hours; an httpOnly cookie + server proxy would be the production hardening step.

## Design system
- Professional enterprise direction: navy/slate surfaces, blue accent, restrained shadows and borders.
- Nuxt UI color aliases: primary `sky`, neutral `slate`; radius token set globally.
- Inter is bundled through Nuxt Fonts.
- Components: `UButton`, `UForm`, `UFormField`, `UInput`, `USelect`, `UTextarea`, `UBadge`, `UAlert`, `UModal`, `USlideover`, `USkeleton`, `UAvatar`, `UIcon`, `UApp`.
- Lucide icon set; icons are never emojis.

## UX and accessibility
- Sidebar navigation on desktop (`lg+`), slideover on mobile; current route is marked with `aria-current`.
- Skip link, visible focus styles, labelled form fields, `role="alert"` for server errors, loading/empty/error states.
- Touch targets use `min-h-11` for navigation; forms use full-width controls on mobile.
- Tables switch to cards below `md`; verified at 390 px without horizontal overflow.
- Reduced-motion preference disables transitions.
- Toast feedback for actions; destructive or irreversible category deletion is avoided (deactivate instead).

## API integration types
Local TypeScript interfaces in `types/index.ts` mirror API payloads. Generate types from OpenAPI after OpenAPI generation is added.
