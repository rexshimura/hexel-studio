export type AppRoute =
  | { name: 'landing' }
  | { name: 'projects' }
  | { name: 'editor'; projectId: string }
  | { name: 'admin' }

export function parseRoute(pathname = window.location.pathname): AppRoute {
  const clean = pathname.replace(/\/+$/, '') || '/'
  if (clean === '/projects') {
    return { name: 'projects' }
  }
  if (clean === '/admin') {
    return { name: 'admin' }
  }
  const editorMatch = clean.match(/^\/editor\/([^/]+)$/)
  if (editorMatch) {
    return { name: 'editor', projectId: decodeURIComponent(editorMatch[1]) }
  }
  return { name: 'landing' }
}

export function routeToPath(route: AppRoute): string {
  switch (route.name) {
    case 'landing':
      return '/'
    case 'projects':
      return '/projects'
    case 'admin':
      return '/admin'
    case 'editor':
      return `/editor/${encodeURIComponent(route.projectId)}`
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
