import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { githubService } from './githubService';

const fetchMock = vi.fn();

describe('githubService', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('gets the username and display name by numeric user ID', async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({ login: 'octocat', name: 'The Octocat', avatar_url: 'https://x' }),
      ),
    );

    await expect(githubService.getUser('583231')).resolves.toEqual({
      login: 'octocat',
      name: 'The Octocat',
    });
    expect(fetchMock.mock.calls[0]?.[0]).toBe('https://api.github.com/user/583231');
  });

  it('returns a null display name when none is set', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ login: 'octocat', name: '' })));
    await expect(githubService.getUser('583231')).resolves.toEqual({
      login: 'octocat',
      name: null,
    });
  });

  it('encodes the ID in the URL', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ login: 'x', name: null })));
    await githubService.getUser('1/../2');
    expect(fetchMock.mock.calls[0]?.[0]).toBe('https://api.github.com/user/1%2F..%2F2');
  });

  it('throws when GitHub responds with an error (e.g. rate limited)', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 403 }));
    await expect(githubService.getUser('583231')).rejects.toThrow();
  });
});
