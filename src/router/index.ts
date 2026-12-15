import { createRouter, createWebHistory } from 'vue-router';
import { LOGIN_DISABLED, OAUTH_CALLBACK_PATH } from '@/constants/auth';
import { TITLE } from '@/constants/global';
import {
  createAliases,
  createRouteAliases,
  exposureAliasBases,
  exposureDetailRouteSuffixes,
  exposureFileRouteSuffixes,
  exposureFileViewLangRouteSuffixes,
  exposureFileViewRouteSuffixes,
  workspaceDetailCommitSuffixes,
  workspaceDetailRouteSuffixes,
  workspaceFileRouteSuffixes,
} from '@/router/routeAliases';
import { resolveRouteTitle } from '@/router/routeResolvers';
import { useAuthStore } from '@/stores/auth';
import { getQueryTextFromRouteQuery } from '@/utils/search';
import ExposureDetailView from '@/views/ExposureDetailView.vue';
import ExposureView from '@/views/ExposureView.vue';
import FeatureComparisonView from '@/views/FeatureComparisonView.vue';
import HomeView from '@/views/HomeView.vue';
import LoginView from '@/views/LoginView.vue';
import NotFoundView from '@/views/NotFoundView.vue';
import OAuthCallbackView from '@/views/OAuthCallbackView.vue';
import ProfileView from '@/views/ProfileView.vue';
import SearchView from '@/views/SearchView.vue';
import WorkspaceDetailView from '@/views/WorkspaceDetailView.vue';
import WorkspaceView from '@/views/WorkspaceView.vue';

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) {
      return savedPosition;
    }
    // Don't scroll when only the query changes (same route path).
    if (to.path === from.path) {
      return false;
    }
    return { top: 0 };
  },
  routes: [
    {
      path: '/',
      name: 'home',
      component: HomeView,
      meta: { title: TITLE },
    },
    {
      path: '/workspace',
      name: 'workspaces',
      component: WorkspaceView,
      meta: { title: `Workspaces – ${TITLE}` },
    },
    {
      path: '/workspace/:alias',
      name: 'workspace-detail',
      component: WorkspaceDetailView,
      alias: createRouteAliases('/workspace', [], workspaceDetailRouteSuffixes),
      meta: { title: `Workspace Detail – ${TITLE}` },
    },
    {
      path: '/workspace/:alias/file/:commitId',
      name: 'workspace-detail-alias-commit',
      component: WorkspaceDetailView,
      alias: createRouteAliases('/workspace', [], workspaceDetailCommitSuffixes),
      meta: { title: `Workspace Detail – ${TITLE}` },
    },
    {
      path: '/workspace/:alias/file/:commitId/:path(.+)',
      name: 'workspace-file-detail',
      component: WorkspaceDetailView,
      alias: createRouteAliases('/workspace', [], workspaceFileRouteSuffixes),
      meta: { title: `Workspace File – ${TITLE}` },
    },
    {
      path: '/exposure',
      name: 'exposures',
      component: ExposureView,
      alias: createAliases(exposureAliasBases, ''),
      meta: { title: `Exposures – ${TITLE}` },
    },
    {
      path: '/exposure/:alias',
      name: 'exposure-detail',
      component: ExposureDetailView,
      alias: createRouteAliases('/exposure', exposureAliasBases, exposureDetailRouteSuffixes),
      meta: { title: `Exposure Detail – ${TITLE}` },
    },
    {
      path: '/exposure/:alias/:file(.+)/:view([^./]+)/:lang([^./]+)',
      name: 'exposure-file-detail-view-lang',
      component: ExposureDetailView,
      // biome-ignore format: keep the formatting for readability
      alias: createRouteAliases(
        '/exposure',
        exposureAliasBases,
        exposureFileViewLangRouteSuffixes
      ),
      meta: { title: `Exposure File – ${TITLE}` },
    },
    {
      path: '/exposure/:alias/:file(.+)/:view([^./]+)',
      name: 'exposure-file-detail-view',
      component: ExposureDetailView,
      // biome-ignore format: keep the formatting for readability
      alias: createRouteAliases(
        '/exposure',
        exposureAliasBases,
        exposureFileViewRouteSuffixes
      ),
      meta: { title: `Exposure File – ${TITLE}` },
    },
    {
      path: '/exposure/:alias/:file(.+)',
      name: 'exposure-file-detail',
      component: ExposureDetailView,
      // biome-ignore format: keep the formatting for readability
      alias: createRouteAliases(
        '/exposure',
        exposureAliasBases,
        exposureFileRouteSuffixes
      ),
      meta: { title: `Exposure File – ${TITLE}` },
    },
    {
      path: '/search',
      name: 'search-results',
      component: SearchView,
      meta: { title: `Search Results – ${TITLE}` },
    },
    {
      path: '/feature-comparison',
      name: 'feature-comparison',
      component: FeatureComparisonView,
      meta: { title: `Feature Comparison – ${TITLE}` },
    },
    {
      path: '/login',
      name: 'login',
      component: LOGIN_DISABLED ? NotFoundView : LoginView,
      meta: LOGIN_DISABLED ? { title: `Page Not Found – ${TITLE}` } : { title: `Login – ${TITLE}` },
    },
    {
      path: `/${OAUTH_CALLBACK_PATH}`,
      name: 'oauth-callback',
      component: LOGIN_DISABLED ? NotFoundView : OAuthCallbackView,
      meta: LOGIN_DISABLED
        ? { title: `Page Not Found – ${TITLE}` }
        : { title: `Signing in – ${TITLE}` },
    },
    {
      path: '/profile',
      name: 'profile',
      component: LOGIN_DISABLED ? NotFoundView : ProfileView,
      meta: LOGIN_DISABLED
        ? { title: `Page Not Found – ${TITLE}` }
        : { title: `Profile – ${TITLE}`, requiresAuth: true },
    },
    {
      path: '/:pathMatch(.*)*',
      name: 'not-found',
      component: NotFoundView,
      meta: { title: `Page Not Found – ${TITLE}` },
    },
  ],
});

router.beforeEach(async (to) => {
  if (
    to.path === '/search' &&
    to.query.SearchableText !== undefined &&
    to.query.query === undefined
  ) {
    const legacyQuery = getQueryTextFromRouteQuery(to.query);

    if (legacyQuery) {
      const nextQuery = { ...to.query };
      delete nextQuery.SearchableText;
      nextQuery.query = legacyQuery;
      return { path: to.path, query: nextQuery, replace: true };
    }
  }

  const authStore = useAuthStore();

  // Wait for an up-to-date session check (repeated if the last one is old),
  // so that an expired session is not treated as signed in
  // and a cookie session is recognised before the page is chosen.
  if (!LOGIN_DISABLED && (to.meta.requiresAuth || to.name === 'login')) {
    await authStore.syncSessionIfStale();
  }

  if (to.meta.requiresAuth && !authStore.isAuthenticated) {
    return { name: 'login' };
  }

  if (to.name === 'login' && authStore.isAuthenticated) {
    return { name: 'profile' };
  }
});

router.beforeResolve(async (to) => {
  const resolvedTitle = await resolveRouteTitle(to);
  if (resolvedTitle) {
    to.meta.title =
      resolvedTitle === TITLE || resolvedTitle.endsWith(` – ${TITLE}`)
        ? resolvedTitle
        : `${resolvedTitle} – ${TITLE}`;
  }
});

router.afterEach((to) => {
  const title = to.meta.title as string | undefined;
  if (title) {
    document.title = title;
  }
});

export default router;
