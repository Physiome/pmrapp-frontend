import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UserFacingError } from '@/utils/userFacingError';
import { authService } from './authService';

const mocks = vi.hoisted(() => ({ sessionMode: 'bearer' as 'bearer' | 'cookie' }));

vi.mock('@/constants/auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/constants/auth')>();
  return {
    ...actual,
    get AUTH_SESSION_MODE() {
      return mocks.sessionMode;
    },
  };
});

const fetchMock = vi.fn();

const textResponse = (body: string, status = 200) =>
  new Response(body, { status, headers: { 'Content-Type': 'application/json' } });

const lastRequest = () => {
  const [url, init] = fetchMock.mock.calls.at(-1) as [string, RequestInit | undefined];
  return { url, init: init ?? {} };
};

describe('authService', () => {
  beforeEach(() => {
    mocks.sessionMode = 'bearer';
    localStorage.clear();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('login', () => {
    it('returns a token sent as a JSON string', async () => {
      fetchMock.mockResolvedValue(textResponse('"abc123"'));
      await expect(authService.login({ login: 'u', password: 'p' })).resolves.toBe('abc123');
    });

    it('returns a token sent as plain text', async () => {
      fetchMock.mockResolvedValue(textResponse('abc123'));
      await expect(authService.login({ login: 'u', password: 'p' })).resolves.toBe('abc123');
    });

    it('throws user-facing errors for failures it can explain', async () => {
      fetchMock.mockResolvedValue(textResponse('"InvalidCredentials"', 401));
      await expect(authService.login({ login: 'u', password: 'p' })).rejects.toBeInstanceOf(
        UserFacingError,
      );

      fetchMock.mockResolvedValue(textResponse('', 500));
      await expect(authService.getOAuthProviderConfig('github')).rejects.toBeInstanceOf(
        UserFacingError,
      );
      await expect(
        authService.loginWithOAuth('bad', 'https://github.com/login/oauth', 'github'),
      ).rejects.toBeInstanceOf(UserFacingError);
    });

    it('does not mark technical errors as user-facing', async () => {
      fetchMock.mockResolvedValue(textResponse('', 500));
      const error = await authService.getCurrentUser('token-1').catch((err: unknown) => err);
      expect(error).toBeInstanceOf(Error);
      expect(error).not.toBeInstanceOf(UserFacingError);
    });

    it('maps invalid credentials to a readable message', async () => {
      fetchMock.mockResolvedValue(textResponse('"InvalidCredentials"', 401));
      await expect(authService.login({ login: 'u', password: 'p' })).rejects.toThrow(
        'Incorrect username or password',
      );
    });
  });

  describe('getOAuthProviderConfig', () => {
    it('gets the provider configuration from the backend', async () => {
      const config = {
        client_id: 'Iv23example',
        target: 'https://github.com/login/oauth/authorize',
      };
      fetchMock.mockResolvedValue(textResponse(JSON.stringify(config)));

      await expect(authService.getOAuthProviderConfig('github')).resolves.toEqual(config);
      expect(lastRequest().url).toMatch(/\/api\/auth\/github$/);
    });

    it('throws when the backend fails or returns an incomplete configuration', async () => {
      fetchMock.mockResolvedValueOnce(textResponse('', 500));
      await expect(authService.getOAuthProviderConfig('github')).rejects.toThrow(
        'GitHub sign-in is not available',
      );

      fetchMock.mockResolvedValueOnce(textResponse(JSON.stringify({ target: 'x' })));
      await expect(authService.getOAuthProviderConfig('github')).rejects.toThrow(
        'GitHub sign-in is not available',
      );
    });
  });

  describe('loginWithOAuth', () => {
    it('posts the code and issuer and returns the token', async () => {
      fetchMock.mockResolvedValue(textResponse('"bearer-token"'));

      await expect(
        authService.loginWithOAuth('code-1', 'https://github.com/login/oauth', 'github'),
      ).resolves.toBe('bearer-token');

      const { url, init } = lastRequest();
      expect(url).toMatch(/\/api\/bearer\/from_oauth$/);
      expect(init.method).toBe('POST');
      expect(JSON.parse(init.body as string)).toEqual({
        code: 'code-1',
        iss: 'https://github.com/login/oauth',
      });
    });

    it('throws a provider message on failure', async () => {
      fetchMock.mockResolvedValue(textResponse('"InvalidCredentials"', 500));
      await expect(
        authService.loginWithOAuth('bad', 'https://github.com/login/oauth', 'github'),
      ).rejects.toThrow('GitHub sign-in failed');
    });
  });

  describe('getCurrentUser', () => {
    it('sends the given bearer token and returns the user', async () => {
      const user = { id: 1, name: 'user@example.com', created_ts: 1 };
      fetchMock.mockResolvedValue(textResponse(JSON.stringify(user)));

      await expect(authService.getCurrentUser('token-1')).resolves.toEqual(user);

      const { url, init } = lastRequest();
      expect(url).toMatch(/\/api\/current_user$/);
      expect(init.method).toBe('POST');
      expect((init.headers as Record<string, string>).Authorization).toBe('Bearer token-1');
      expect(init.credentials).toBeUndefined();
    });

    it('uses the stored token by default', async () => {
      localStorage.setItem('auth_token', 'stored-token');
      fetchMock.mockResolvedValue(textResponse('null'));

      await expect(authService.getCurrentUser()).resolves.toBeNull();
      expect((lastRequest().init.headers as Record<string, string>).Authorization).toBe(
        'Bearer stored-token',
      );
    });

    it('includes the session cookie in cookie mode', async () => {
      mocks.sessionMode = 'cookie';
      fetchMock.mockResolvedValue(textResponse('null'));

      await authService.getCurrentUser(null);

      const { init } = lastRequest();
      expect(init.credentials).toBe('include');
      expect((init.headers as Record<string, string>).Authorization).toBeUndefined();
    });

    it.each([401, 403])(
      'returns null when the backend rejects the token with %i',
      async (status) => {
        fetchMock.mockResolvedValue(textResponse('"Forbidden"', status));
        await expect(authService.getCurrentUser('expired-token')).resolves.toBeNull();
      },
    );

    it('passes the abort signal to the request', async () => {
      fetchMock.mockResolvedValue(textResponse('null'));
      const controller = new AbortController();

      await authService.getCurrentUser('token-1', controller.signal);

      expect(lastRequest().init.signal).toBe(controller.signal);
    });

    it('throws when the request fails', async () => {
      fetchMock.mockResolvedValue(textResponse('', 500));
      await expect(authService.getCurrentUser('token-1')).rejects.toThrow();
    });
  });

  describe('getExtLinks', () => {
    it('gets the linked accounts with the given token', async () => {
      const links = { 'https://github.com/login/oauth': ['583231'] };
      fetchMock.mockResolvedValue(textResponse(JSON.stringify(links)));

      await expect(authService.getExtLinks('token-1')).resolves.toEqual(links);

      const { url, init } = lastRequest();
      expect(url).toMatch(/\/api\/current_user\/ext_links\/map$/);
      expect(init.method).toBe('POST');
      expect((init.headers as Record<string, string>).Authorization).toBe('Bearer token-1');
    });

    it('throws when the request fails', async () => {
      fetchMock.mockResolvedValue(textResponse('"Forbidden"', 500));
      await expect(authService.getExtLinks('token-1')).rejects.toThrow();
    });
  });

  describe('unlinkExtLink', () => {
    it('posts the provider issuer and the external user ID', async () => {
      localStorage.setItem('auth_token', 'stored-token');
      fetchMock.mockResolvedValue(textResponse('{}'));

      await authService.unlinkExtLink('github', '583231');

      const { url, init } = lastRequest();
      expect(url).toMatch(/\/api\/current_user\/ext_links\/unlink$/);
      expect(init.method).toBe('POST');
      expect((init.headers as Record<string, string>)['Content-Type']).toBe('application/json');
      expect((init.headers as Record<string, string>).Authorization).toBe('Bearer stored-token');
      expect(JSON.parse(init.body as string)).toEqual({
        ext_provider: 'https://github.com/login/oauth',
        ext_user_id: '583231',
      });
    });

    it('throws a user-facing error when it fails', async () => {
      fetchMock.mockResolvedValue(textResponse('"Forbidden"', 500));
      const error = await authService.unlinkExtLink('github', '1').catch((err: unknown) => err);
      expect(error).toBeInstanceOf(UserFacingError);
      expect((error as Error).message).toBe(
        'Failed to disconnect your GitHub account. Please try again.',
      );
    });
  });

  describe('logout', () => {
    it('sends the stored token', async () => {
      localStorage.setItem('auth_token', 'stored-token');
      fetchMock.mockResolvedValue(textResponse(''));

      await authService.logout();

      const { url, init } = lastRequest();
      expect(url).toMatch(/\/api\/sign_out$/);
      expect((init.headers as Record<string, string>).Authorization).toBe('Bearer stored-token');
    });

    it('includes the session cookie in cookie mode', async () => {
      mocks.sessionMode = 'cookie';
      fetchMock.mockResolvedValue(textResponse(''));

      await authService.logout();

      expect(lastRequest().init.credentials).toBe('include');
    });
  });
});
