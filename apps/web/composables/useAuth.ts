import type { User } from '~/types';

export function useAuth() {
  const token = useCookie<string | null>('helpdesk_token', { maxAge: 60 * 60 * 8, sameSite: 'lax' });
  const user = useState<User | null>('auth-user', () => null);
  const api = useApi();

  async function login(email: string, password: string) {
    const result = await api<{ token: string; user: User }>('/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    token.value = result.token;
    user.value = result.user;
    return result.user;
  }

  async function fetchMe() {
    if (!token.value) return null;
    try {
      user.value = await api<User>('/auth/me');
    } catch {
      token.value = null;
      user.value = null;
    }
    return user.value;
  }

  function logout() {
    token.value = null;
    user.value = null;
    return navigateTo('/login');
  }

  return { token, user, login, fetchMe, logout };
}
