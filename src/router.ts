export type AdminTab =
  | 'dashboard'
  | 'users'
  | 'feedback'
  | 'assets'
  | 'management'
  | 'rewards'

export type AppRoute =
  | { name: 'landing' }
  | { name: 'projects' }
  | { name: 'community' }
  | { name: 'minigames' }
  | { name: 'tokens' }
  | { name: 'profile'; uid: string }
  | { name: 'editor'; projectId: string }
  | { name: 'admin'; tab: AdminTab }
  | { name: 'notfound'; path: string }

const ADMIN_TAB_PATHS: Record<AdminTab, string> = {
  dashboard: '/admin',
  users: '/admin/users',
  feedback: '/admin/reports',
  assets: '/admin/asset-create',
  management: '/admin/asset-manage',
  rewards: '/admin/rewards',
}

const PATH_TO_ADMIN_TAB: Record<string, AdminTab> = {
  '/admin': 'dashboard',
  '/admin/users': 'users',
  '/admin/reports': 'feedback',
  '/admin/asset-create': 'assets',
  '/admin/asset-manage': 'management',
  '/admin/rewards': 'rewards',
}

export function parseRoute(pathname = window.location.pathname): AppRoute {
  const clean = pathname.replace(/\/+$/, '') || '/'
  if (clean === '/') {
    return { name: 'landing' }
  }
  if (clean === '/projects') {
    return { name: 'projects' }
  }
  if (clean === '/community') {
    return { name: 'community' }
  }
  if (clean === '/minigames') {
    return { name: 'minigames' }
  }
  if (clean === '/tokens') {
    return { name: 'tokens' }
  }
  const adminTab = PATH_TO_ADMIN_TAB[clean]
  if (adminTab) {
    return { name: 'admin', tab: adminTab }
  }
  const profileMatch = clean.match(/^\/u\/([^/]+)$/)
  if (profileMatch) {
    return { name: 'profile', uid: decodeURIComponent(profileMatch[1]) }
  }
  const editorMatch = clean.match(/^\/editor\/([^/]+)$/)
  if (editorMatch) {
    return { name: 'editor', projectId: decodeURIComponent(editorMatch[1]) }
  }
  return { name: 'notfound', path: clean }
}

export function routeToPath(route: AppRoute): string {
  switch (route.name) {
    case 'landing':
      return '/'
    case 'projects':
      return '/projects'
    case 'community':
      return '/community'
    case 'minigames':
      return '/minigames'
    case 'tokens':
      return '/tokens'
    case 'profile':
      return `/u/${encodeURIComponent(route.uid)}`
    case 'admin':
      return ADMIN_TAB_PATHS[route.tab] ?? '/admin'
    case 'editor':
      return `/editor/${encodeURIComponent(route.projectId)}`
    case 'notfound':
      return route.path
  }
}

export function navigateTo(route: AppRoute, replace = false): void {
  const nextPath = routeToPath(route)
  if (window.location.pathname === nextPath) return
  if (replace) {
    window.history.replaceState(null, '', nextPath)
  } else {
    window.history.pushState(null, '', nextPath)
  }
}
