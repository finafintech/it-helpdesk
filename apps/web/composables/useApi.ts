export function useApi() {
  const config = useRuntimeConfig();
  const token = useCookie<string | null>('helpdesk_token', { maxAge: 60 * 60 * 8, sameSite: 'lax' });

  return async function api<T>(path: string, options: Record<string, unknown> = {}): Promise<T> {
    const headers = {
      ...((options.headers as Record<string, string> | undefined) ?? {}),
      ...(token.value ? { Authorization: `Bearer ${token.value}` } : {}),
    };
    try {
      return await $fetch<T>(`${config.public.apiBase}${path}`, { ...options, headers });
    } catch (error) {
      if (error instanceof Error && 'response' in error) {
        const status = (error as { response?: { status?: number } }).response?.status;
        if (status === 401) {
          token.value = null;
          if (window.location.pathname !== '/login') window.location.assign('/login');
        }
      }
      throw error;
    }
  };
}
