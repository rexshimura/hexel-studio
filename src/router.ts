export type AppRoute =
  | { name: 'landing' }
  | { name: 'projects' }
  | { name: 'community' }
  | { name: 'tokens' }
  | { name: 'profile'; uid: string }
  | { name: 'editor'; projectId: string }
  | { name: 'admin' }
  | { name: 'notfound'; path: string }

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
  if (clean === '/tokens') {
    return { name: 'tokens' }
  }
  if (clean === '/admin') {
    return { name: 'admin' }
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
    case 'tokens':
      return '/tokens'
    case 'profile':
      return `/u/${encodeURIComponent(route.uid)}`
    case 'admin':
      return '/admin'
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
