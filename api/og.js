const PROJECT_ID = 'practicalexam-910a4'
const BASE_URL = 'https://hexel-studio-omega.vercel.app'
const DEFAULT_IMAGE = `${BASE_URL}/og-preview.png`

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function getField(doc, name) {
  const f = doc?.fields?.[name]
  if (!f) return ''
  if ('stringValue' in f) return f.stringValue
  if ('integerValue' in f) return String(f.integerValue)
  if ('doubleValue' in f) return String(f.doubleValue)
  return ''
}

function renderOgPage({ title, description, image, url, cardType = 'summary_large_image' }) {
  const safeTitle = escapeHtml(title)
  const safeDesc = escapeHtml(description)
  const safeImage = escapeHtml(image)
  const safeUrl = escapeHtml(url)

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>${safeTitle}</title>
    <meta name="description" content="${safeDesc}" />
    <link rel="canonical" href="${safeUrl}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Hexel Studio" />
    <meta property="og:title" content="${safeTitle}" />
    <meta property="og:description" content="${safeDesc}" />
    <meta property="og:image" content="${safeImage}" />
    <meta property="og:url" content="${safeUrl}" />
    <meta name="twitter:card" content="${escapeHtml(cardType)}" />
    <meta name="twitter:title" content="${safeTitle}" />
    <meta name="twitter:description" content="${safeDesc}" />
    <meta name="twitter:image" content="${safeImage}" />
    <meta http-equiv="refresh" content="0;url=${safeUrl}" />
  </head>
  <body>
    <p>Redirecting to <a href="${safeUrl}">${safeTitle}</a>…</p>
  </body>
</html>`
}

export default async function handler(req, res) {
  const type = String(req.query.type || '')
  const id = String(req.query.id || '').trim()

  let title = 'Hexel — Sprite & Paint Maker Studio'
  let description =
    'Create crisp pixel art sprites, frame-by-frame animations, and expressive paper drawings in your browser.'
  let image = DEFAULT_IMAGE
  let url = BASE_URL
  let cardType = 'summary_large_image'

  try {
    if (type === 'profile' && id) {
      url = `${BASE_URL}/u/${encodeURIComponent(id)}`
      const resp = await fetch(
        `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/publicProfiles/${encodeURIComponent(id)}`
      )
      if (resp.ok) {
        const doc = await resp.json()
        const name = getField(doc, 'name') || 'Creator'
        const bio = getField(doc, 'bio')
        const photoURL = getField(doc, 'photoURL')
        title = `${name} on Hexel`
        description = bio
          ? `${bio} · View pixel art, sprites & drawings by ${name} on Hexel Studio.`
          : `View pixel art, sprites & drawings by ${name} on Hexel Studio.`
        if (photoURL && /^https?:\/\//i.test(photoURL)) {
          image = photoURL
          cardType = 'summary'
        }
      }
    } else if (type === 'post' && id) {
      url = `${BASE_URL}/community?post=${encodeURIComponent(id)}`
      const resp = await fetch(
        `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/posts/${encodeURIComponent(id)}`
      )
      if (resp.ok) {
        const doc = await resp.json()
        const postTitle = getField(doc, 'title') || 'Untitled'
        const authorName = getField(doc, 'authorName') || 'Creator'
        const caption = getField(doc, 'caption')
        const width = getField(doc, 'width')
        const height = getField(doc, 'height')
        const frameCount = getField(doc, 'frameCount')
        const meta = [width && height ? `${width}×${height}` : '', frameCount ? `${frameCount}f` : '']
          .filter(Boolean)
          .join(' · ')
        title = `${postTitle} — Hexel`
        description = [
          `by ${authorName}`,
          meta,
          caption,
        ]
          .filter(Boolean)
          .join(' · ')
        image = `${BASE_URL}/api/post-image?id=${encodeURIComponent(id)}`
        cardType = 'summary_large_image'
      }
    }
  } catch {
    // Fall back to default Hexel meta tags
  }

  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600')
  res.status(200).send(renderOgPage({ title, description, image, url, cardType }))
}
