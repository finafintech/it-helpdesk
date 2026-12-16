export default defineNuxtRouteMiddleware(async (to) => {
  // Public magic links work without an account.
  if (to.path.startsWith('/intake/') || to.path.startsWith('/vendor/') || to.path.startsWith('/share/')) return;

  const token = useCookie<string | null>('helpdesk_token');

  if (to.path === '/login') {
    return token.value ? navigateTo('/') : undefined;
  }
  if (!token.value) return navigateTo('/login');

  const { user, fetchMe } = useAuth();
  if (!user.value) {
    await fetchMe();
    if (!user.value) return navigateTo('/login');
  }
});
