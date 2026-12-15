import { authService } from './authService';
import { exposureService } from './exposureService';
import { githubService } from './githubService';
import { mathFormatOptionsStorageService } from './mathFormatOptionsStorageService';
import { searchService } from './searchService';
import { workspaceService } from './workspaceService';

// Service selection.
export const getWorkspaceService = () => workspaceService;
export const getExposureService = () => exposureService;
export const getAuthService = () => authService;
export const getGitHubService = () => githubService;
export const getSearchService = () => searchService;
export const getMathFormatOptionsStorageService = () => mathFormatOptionsStorageService;
