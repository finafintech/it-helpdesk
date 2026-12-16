export default defineNuxtConfig({
  compatibilityDate: '2026-11-23',
  // Client-rendered SPA: the API is a separate origin, which keeps auth and API config simple.
  ssr: false,
  devtools: { enabled: false },
  modules: ['@nuxt/ui'],
  css: ['~/assets/css/main.css'],
  runtimeConfig: {
    public: {
      apiBase: 'http://127.0.0.1:3001/api/v1',
      showDemoAccounts: process.env.NODE_ENV !== 'production',
    },
  },
  app: {
    head: {
      title: 'Helpdesk',
      htmlAttrs: { lang: 'en' },
      meta: [
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { name: 'description', content: 'Internal IT helpdesk and issue tracking' },
      ],
    },
  },
  colorMode: {
    preference: 'light',
    fallback: 'light',
  },
});
