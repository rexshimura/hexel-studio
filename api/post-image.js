const PROJECT_ID = 'practicalexam-910a4'

export default async function handler(req, res) {
  const id = String(req.query.id || '').trim()
  if (!id) {
    res.status(400).send('Missing post id')
    return
  }

  try {
    const resp = await fetch(
      `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/posts/${encodeURIComponent(id)}`
    )
    if (!resp.ok) {
      res.status(404).send('Post not found')
      return
    }
    const doc = await resp.json()
    const thumb = doc?.fields?.thumbnail?.stringValue || ''
    const match = /^data:image\/(png|jpeg|webp);base64,(.+)$/i.exec(thumb)
    if (!match) {
      res.status(404).send('No image found')
      return
    }
    const mime = `image/${match[1].toLowerCase()}`
    const buffer = Buffer.from(match[2], 'base64')
    res.setHeader('Content-Type', mime)
    res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400')
    res.status(200).send(buffer)
  } catch {
    res.status(500).send('Failed to load image')
  }
}
