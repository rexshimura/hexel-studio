import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  updateDoc,
  where,
  writeBatch,
  increment,
} from 'firebase/firestore'
import { auth, db } from '@/lib/firebase'
import { createNotification } from '@/io/notificationsAndProfiles'
import { getRawProjectFromLibrary } from '@/io/projectPersistence'
import { PAPER_PRESETS, type PaperStyle, type ProjectSummary } from '@/types'

export type CommunityPostMode = 'pixel' | 'sprite' | 'drawing' | 'animation'

export const COMMUNITY_MODE_LABELS: Record<CommunityPostMode, string> = {
  pixel: 'Pixel Art',
  sprite: 'Pixel Sprite',
  drawing: 'Drawing',
  animation: 'Animation',
}

export interface CommunityPost {
  id: string
  projectId: string
  authorUid: string
  authorName: string
  authorPhotoURL: string
  title: string
  caption: string
  studioMode: CommunityPostMode
  paperStyle: PaperStyle
  width: number
  height: number
  frameCount: number
  thumbnail: string
  frameThumbnails?: string[]
  fps?: number
  likeCount: number
  createdAt: number
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

export async function extractProjectFramesForPublish(projectId: string): Promise<{
  frameThumbnails: string[]
  fps: number
}> {
  const data = await getRawProjectFromLibrary(projectId).catch(() => null)
  if (!data || !Array.isArray(data.frames) || data.frames.length === 0) {
    return { frameThumbnails: [], fps: 8 }
  }

  const maxFrames = Math.min(data.frames.length, 24)
  const isDrawing = data.studioMode === 'drawing'
  const maxDim = isDrawing ? 800 : 480
  const scale = Math.min(1, maxDim / data.width, maxDim / data.height)
  const w = Math.max(1, Math.round(data.width * scale))
  const h = Math.max(1, Math.round(data.height * scale))
  const paperColor = PAPER_PRESETS.find((p) => p.id === data.paperStyle)?.color ?? '#faf6ee'

  const out: string[] = []
  let approxTotalBytes = 0
  for (let i = 0; i < maxFrames; i++) {
    const frame = data.frames[i]
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')!
    if (isDrawing) {
      ctx.fillStyle = paperColor
      ctx.fillRect(0, 0, w, h)
    }
    ctx.imageSmoothingEnabled = isDrawing

    // Layers are stored top-to-bottom (index 0 is topmost), so composite bottom-to-top
    for (let li = frame.layers.length - 1; li >= 0; li--) {
      const layer = frame.layers[li]
      if (!layer.visible) continue
      const png = data.layerPngs[layer.id]
      if (!png) continue
      const img = await loadImage(png)
      if (!img) continue
      ctx.save()
      ctx.globalAlpha = typeof layer.opacity === 'number' ? layer.opacity : 1
      ctx.globalCompositeOperation = (layer.blendMode || 'source-over') as GlobalCompositeOperation
      ctx.drawImage(img, 0, 0, w, h)
      ctx.restore()
    }

    const url = canvas.toDataURL('image/png')
    // Stay safely under Firestore's 1 MiB document limit while keeping full quality
    if (approxTotalBytes + url.length > 860_000) break
    approxTotalBytes += url.length
    out.push(url)
  }

  return {
    frameThumbnails: out,
    fps: typeof data.fps === 'number' ? Math.max(1, Math.min(30, Math.round(data.fps))) : 8,
  }
}

export async function publishProjectPost(params: {
  project: ProjectSummary
  title: string
  caption: string
  mode?: CommunityPostMode
  frameThumbnails?: string[]
  fps?: number
  thumbnailOverride?: string
  paperStyleOverride?: PaperStyle
  widthOverride?: number
  heightOverride?: number
}): Promise<string> {
  const fbUser = auth?.currentUser
  if (!db || !fbUser) {
    throw new Error('Please sign in with Google to publish.')
  }
  const thumb = params.thumbnailOverride || params.project.thumbnail || ''
  if (!thumb.startsWith('data:image/png;base64,')) {
    throw new Error('This project does not have a preview image yet. Open and save it once first.')
  }

  const chosenMode: CommunityPostMode =
    params.mode ?? (params.project.studioMode === 'drawing' ? 'drawing' : 'pixel')

  const payload: Record<string, unknown> = {
    projectId: params.project.id.slice(0, 128),
    authorUid: fbUser.uid,
    authorName: (fbUser.displayName || fbUser.email || 'Creator').slice(0, 120),
    authorPhotoURL: (fbUser.photoURL || '').slice(0, 1000),
    title: (params.title.trim() || params.project.name || 'Untitled').slice(0, 120),
    caption: params.caption.trim().slice(0, 280),
    studioMode: chosenMode,
    paperStyle: params.paperStyleOverride || params.project.paperStyle || 'warm',
    width: Math.max(8, Math.min(1280, Math.round(params.widthOverride ?? params.project.width))),
    height: Math.max(8, Math.min(1280, Math.round(params.heightOverride ?? params.project.height))),
    frameCount: Math.max(1, Math.min(500, Math.round(params.project.frameCount))),
    thumbnail: thumb,
    likeCount: 0,
    createdAt: Date.now(),
  }

  if (params.frameThumbnails && params.frameThumbnails.length > 1) {
    payload.frameThumbnails = params.frameThumbnails
    payload.fps = Math.max(1, Math.min(30, Math.round(params.fps ?? 7)))
  }

  const docRef = await addDoc(collection(db, 'posts'), payload)
  return docRef.id
}

export async function listCommunityPosts(): Promise<CommunityPost[]> {
  if (!db) return []
  const q = query(collection(db, 'posts'), orderBy('createdAt', 'desc'))
  const snap = await getDocs(q)
  const list: CommunityPost[] = []
  snap.forEach((docSnap) => {
    const d = docSnap.data() as Partial<CommunityPost>
    if (!d.thumbnail) return
    list.push({
      id: docSnap.id,
      projectId: d.projectId || '',
      authorUid: d.authorUid || '',
      authorName: d.authorName || 'Creator',
      authorPhotoURL: d.authorPhotoURL || '',
      title: d.title || 'Untitled',
      caption: d.caption || '',
      studioMode:
        d.studioMode === 'sprite' ||
        d.studioMode === 'drawing' ||
        d.studioMode === 'animation'
          ? d.studioMode
          : 'pixel',
      paperStyle: d.paperStyle || 'warm',
      width: typeof d.width === 'number' ? d.width : 64,
      height: typeof d.height === 'number' ? d.height : 64,
      frameCount: typeof d.frameCount === 'number' ? d.frameCount : 1,
      thumbnail: d.thumbnail,
      frameThumbnails: Array.isArray(d.frameThumbnails) ? d.frameThumbnails : undefined,
      fps: typeof d.fps === 'number' ? d.fps : undefined,
      likeCount: typeof d.likeCount === 'number' ? Math.max(0, d.likeCount) : 0,
      createdAt: typeof d.createdAt === 'number' ? d.createdAt : 0,
    })
  })
  return list
}

export async function loadLikedPostIds(
  postIds: string[],
  uid: string
): Promise<Set<string>> {
  const liked = new Set<string>()
  if (!db || !uid || postIds.length === 0) return liked
  await Promise.all(
    postIds.map(async (postId) => {
      try {
        const snap = await getDoc(doc(db!, 'posts', postId, 'likes', uid))
        if (snap.exists()) liked.add(postId)
      } catch {
        // Ignore individual check errors
      }
    })
  )
  return liked
}

export async function listUserCommunityPosts(authorUid: string): Promise<CommunityPost[]> {
  if (!db || !authorUid) return []
  const q = query(collection(db, 'posts'), where('authorUid', '==', authorUid))
  const snap = await getDocs(q)
  const list: CommunityPost[] = []
  snap.forEach((docSnap) => {
    const d = docSnap.data() as Partial<CommunityPost>
    if (!d.thumbnail) return
    list.push({
      id: docSnap.id,
      projectId: d.projectId || '',
      authorUid: d.authorUid || '',
      authorName: d.authorName || 'Creator',
      authorPhotoURL: d.authorPhotoURL || '',
      title: d.title || 'Untitled',
      caption: d.caption || '',
      studioMode:
        d.studioMode === 'sprite' ||
        d.studioMode === 'drawing' ||
        d.studioMode === 'animation'
          ? d.studioMode
          : 'pixel',
      paperStyle: d.paperStyle || 'warm',
      width: typeof d.width === 'number' ? d.width : 64,
      height: typeof d.height === 'number' ? d.height : 64,
      frameCount: typeof d.frameCount === 'number' ? d.frameCount : 1,
      thumbnail: d.thumbnail,
      frameThumbnails: Array.isArray(d.frameThumbnails) ? d.frameThumbnails : undefined,
      fps: typeof d.fps === 'number' ? d.fps : undefined,
      likeCount: typeof d.likeCount === 'number' ? Math.max(0, d.likeCount) : 0,
      createdAt: typeof d.createdAt === 'number' ? d.createdAt : 0,
    })
  })
  return list.sort((a, b) => b.createdAt - a.createdAt)
}

export async function toggleCommunityPostLike(
  post: CommunityPost | string,
  currentlyLiked: boolean
): Promise<void> {
  const fbUser = auth?.currentUser
  if (!db || !fbUser) {
    throw new Error('Sign in with Google to heart posts.')
  }
  const postId = typeof post === 'string' ? post : post.id
  const batch = writeBatch(db)
  const postRef = doc(db, 'posts', postId)
  const likeRef = doc(db, 'posts', postId, 'likes', fbUser.uid)

  if (currentlyLiked) {
    batch.delete(likeRef)
    batch.update(postRef, { likeCount: increment(-1) })
  } else {
    batch.set(likeRef, { uid: fbUser.uid, createdAt: Date.now() })
    batch.update(postRef, { likeCount: increment(1) })
  }

  await batch.commit()

  if (!currentlyLiked && typeof post !== 'string' && post.authorUid && post.authorUid !== fbUser.uid) {
    void createNotification({
      recipientUid: post.authorUid,
      type: 'post_like',
      postId: post.id,
      postTitle: post.title,
    })
  }
}

export async function updateCommunityPost(
  postId: string,
  updates: { title: string; caption: string }
): Promise<void> {
  if (!db) throw new Error('Firestore is not configured.')
  const title = updates.title.trim().slice(0, 120)
  if (!title) throw new Error('Title cannot be empty.')
  const caption = updates.caption.trim().slice(0, 280)
  await updateDoc(doc(db, 'posts', postId), { title, caption })
}

export async function deleteCommunityPost(postId: string): Promise<void> {
  if (!db) return
  await deleteDoc(doc(db, 'posts', postId))
}

export interface PostComment {
  id: string
  authorUid: string
  authorName: string
  authorPhotoURL: string
  text: string
  parentId: string
  likeCount: number
  createdAt: number
  updatedAt?: number
}

export async function listPostComments(postId: string): Promise<PostComment[]> {
  if (!db) return []
  const q = query(collection(db, 'posts', postId, 'comments'), orderBy('createdAt', 'asc'))
  const snap = await getDocs(q)
  const items: PostComment[] = []
  snap.forEach((docSnap) => {
    const d = docSnap.data() as Partial<PostComment>
    if (!d.text) return
    items.push({
      id: docSnap.id,
      authorUid: d.authorUid || '',
      authorName: d.authorName || 'Creator',
      authorPhotoURL: d.authorPhotoURL || '',
      text: d.text,
      parentId: d.parentId || '',
      likeCount: typeof d.likeCount === 'number' ? Math.max(0, d.likeCount) : 0,
      createdAt: typeof d.createdAt === 'number' ? d.createdAt : 0,
    })
  })
  return items
}

export async function addPostComment(params: {
  postId: string
  text: string
  parentId?: string
  postTitle?: string
  postAuthorUid?: string
  replyToAuthorUid?: string
}): Promise<PostComment> {
  const fbUser = auth?.currentUser
  if (!db || !fbUser) {
    throw new Error('Sign in with Google to comment.')
  }
  const cleanText = params.text.trim().slice(0, 1000)
  if (!cleanText) {
    throw new Error('Comment cannot be empty.')
  }

  const payload = {
    authorUid: fbUser.uid,
    authorName: (fbUser.displayName || fbUser.email || 'Creator').slice(0, 120),
    authorPhotoURL: (fbUser.photoURL || '').slice(0, 1000),
    text: cleanText,
    parentId: (params.parentId || '').slice(0, 128),
    likeCount: 0,
    createdAt: Date.now(),
  }

  const docRef = await addDoc(collection(db, 'posts', params.postId, 'comments'), payload)

  if (params.replyToAuthorUid && params.replyToAuthorUid !== fbUser.uid) {
    void createNotification({
      recipientUid: params.replyToAuthorUid,
      type: 'comment_reply',
      postId: params.postId,
      postTitle: params.postTitle || 'Untitled',
      commentPreview: cleanText,
    })
  }
  if (
    params.postAuthorUid &&
    params.postAuthorUid !== fbUser.uid &&
    params.postAuthorUid !== params.replyToAuthorUid
  ) {
    void createNotification({
      recipientUid: params.postAuthorUid,
      type: 'post_comment',
      postId: params.postId,
      postTitle: params.postTitle || 'Untitled',
      commentPreview: cleanText,
    })
  }

  return { id: docRef.id, ...payload }
}

export async function loadLikedCommentIds(
  postId: string,
  commentIds: string[],
  uid: string
): Promise<Set<string>> {
  const liked = new Set<string>()
  if (!db || !uid || commentIds.length === 0) return liked
  await Promise.all(
    commentIds.map(async (commentId) => {
      try {
        const snap = await getDoc(doc(db!, 'posts', postId, 'comments', commentId, 'likes', uid))
        if (snap.exists()) liked.add(commentId)
      } catch {
        // Ignore individual errors
      }
    })
  )
  return liked
}

export async function toggleCommentLike(
  postId: string,
  commentId: string,
  currentlyLiked: boolean,
  meta?: { commentAuthorUid?: string; postTitle?: string; commentPreview?: string }
): Promise<void> {
  const fbUser = auth?.currentUser
  if (!db || !fbUser) {
    throw new Error('Sign in with Google to react.')
  }
  const batch = writeBatch(db)
  const commentRef = doc(db, 'posts', postId, 'comments', commentId)
  const likeRef = doc(db, 'posts', postId, 'comments', commentId, 'likes', fbUser.uid)

  if (currentlyLiked) {
    batch.delete(likeRef)
    batch.update(commentRef, { likeCount: increment(-1) })
  } else {
    batch.set(likeRef, { uid: fbUser.uid, createdAt: Date.now() })
    batch.update(commentRef, { likeCount: increment(1) })
  }

  await batch.commit()

  if (!currentlyLiked && meta?.commentAuthorUid && meta.commentAuthorUid !== fbUser.uid) {
    void createNotification({
      recipientUid: meta.commentAuthorUid,
      type: 'comment_like',
      postId,
      postTitle: meta.postTitle || 'Untitled',
      commentPreview: meta.commentPreview || '',
    })
  }
}

export async function deletePostComment(postId: string, commentId: string): Promise<void> {
  if (!db) return
  await deleteDoc(doc(db, 'posts', postId, 'comments', commentId))
}

export async function updatePostCommentText(
  postId: string,
  commentId: string,
  text: string
): Promise<number> {
  if (!db) throw new Error('Database is not initialized.')
  const cleanText = text.trim().slice(0, 1000)
  if (!cleanText) throw new Error('Comment cannot be empty.')
  const updatedAt = Date.now()
  const batch = writeBatch(db)
  batch.update(doc(db, 'posts', postId, 'comments', commentId), {
    text: cleanText,
    updatedAt,
  })
  await batch.commit()
  return updatedAt
}
