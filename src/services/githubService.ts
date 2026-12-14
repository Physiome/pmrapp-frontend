import { GITHUB_API_USER_BASE_URL } from '@/constants/auth';
import type { GitHubUser } from '@/types/auth';

export const githubService = {
  /**
   * Gets a GitHub user's public profile by numeric user ID, from GitHub's public API (no token).
   */
  async getUser(id: string): Promise<GitHubUser> {
    const response = await fetch(`${GITHUB_API_USER_BASE_URL}${encodeURIComponent(id)}`, {
      headers: { Accept: 'application/vnd.github+json' },
    });

    if (!response.ok) {
      throw new Error(`Failed to get the GitHub user: ${response.status}`);
    }

    const { login, name } = (await response.json()) as GitHubUser;
    return { login, name: name || null };
  },
};
