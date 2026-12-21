import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Check,
  CornerDownRight,
  Heart,
  Loader2,
  Pencil,
  Send,
  Smile,
  Trash2,
  Undo2,
  X,
} from 'lucide-react'
import type { UserProfile } from '@/components/AuthModal'
import {
  addPostComment,
  deletePostComment,
  listPostComments,
  loadLikedCommentIds,
  toggleCommentLike,
  updatePostCommentText,
  type PostComment,
} from '@/io/communityPosts'
import { getPublicProfilesMap, type PublicProfile } from '@/io/notificationsAndProfiles'
import { CUSTOM_EMOJIS, renderCommentWithEmojis } from '@/utils/customEmojis'
import { getBorderOverlayStyle, useBorderConfig } from '@/utils/profileCosmetics'

const ADMIN_EMAIL = 'mortpauljpm03@gmail.com'

function formatRelativeTime(timestamp: number): string {
  const diffSec = Math.floor((Date.now() - timestamp) / 1000)
  if (diffSec < 60) return 'now'
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin}m`
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24) return `${diffHr}h`
  const diffDays = Math.floor(diffHr / 24)
  if (diffDays < 30) return `${diffDays}d`
  return new Date(timestamp).toLocaleDateString()
}

interface PostCommentsProps {
  postId: string
  postTitle?: string
  postAuthorUid: string
  user: UserProfile | null
  onRequestSignIn: () => void
  onOpenProfile?: (uid: string) => void
  onClose?: () => void
}

export function PostComments({
  postId,
  postTitle,
  postAuthorUid,
  user,
  onRequestSignIn,
  onOpenProfile,
  onClose,
}: PostCommentsProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const emojiPickerRef = useRef<HTMLDivElement>(null)
  const pendingDeleteTimerRef = useRef<number | null>(null)
  const [comments, setComments] = useState<PostComment[]>([])
  const [authorProfiles, setAuthorProfiles] = useState<Record<string, PublicProfile>>({})
  const [likedIds, setLikedIds] = useState<Set<string>>(new Set())
  const { borderMap, transforms: borderTransforms } = useBorderConfig()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [text, setText] = useState('')
  const [emojiOpen, setEmojiOpen] = useState(false)
  const [replyTo, setReplyTo] = useState<PostComment | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editDraft, setEditDraft] = useState('')
  const [savingEdit, setSavingEdit] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState<PostComment | null>(null)
  const [undoToast, setUndoToast] = useState<{
    id: number
    comment: PostComment
    removed: PostComment[]
  } | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [failedAvatars, setFailedAvatars] = useState<Record<string, boolean>>({})

  useEffect(() => {
    return () => {
      if (pendingDeleteTimerRef.current !== null) {
        window.clearTimeout(pendingDeleteTimerRef.current)
      }
    }
  }, [])

  const isSignedIn = Boolean(user && user.provider === 'google')
  const isAdmin = Boolean(isSignedIn && user?.email.toLowerCase() === ADMIN_EMAIL)

  const loadComments = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const list = await listPostComments(postId)
      setComments(list)
      const uids = user?.uid
        ? [...list.map((c) => c.authorUid), user.uid]
        : list.map((c) => c.authorUid)
      if (uids.length > 0) {
        void getPublicProfilesMap(uids).then(setAuthorProfiles)
      }
      if (user?.uid && list.length > 0) {
        const liked = await loadLikedCommentIds(
          postId,
          list.map((c) => c.id),
          user.uid
        )
        setLikedIds(liked)
      } else {
        setLikedIds(new Set())
      }
    } catch (err) {
      const code = (err as { code?: string })?.code
      if (code === 'permission-denied') {
        setError('Publish the updated firestore.rules to enable comments.')
      } else {
        setError('Could not load comments.')
      }
    } finally {
      setLoading(false)
    }
  }, [postId, user?.uid])

  useEffect(() => {
    void loadComments()
  }, [loadComments])

  const { topLevel, repliesByParent } = useMemo(() => {
    const top: PostComment[] = []
    const byParent: Record<string, PostComment[]> = {}
    for (const c of comments) {
      if (!c.parentId) {
        top.push(c)
      } else {
        if (!byParent[c.parentId]) byParent[c.parentId] = []
        byParent[c.parentId].push(c)
      }
    }
    return { topLevel: top, repliesByParent: byParent }
  }, [comments])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!isSignedIn) {
      onRequestSignIn()
      return
    }
    const clean = text.trim()
    if (!clean || submitting) return
    setSubmitting(true)
    setError(null)
    try {
      // Attach nested replies to the root parent comment so threads stay clean (1 indent level)
      const rootParentId = replyTo ? replyTo.parentId || replyTo.id : ''
      const created = await addPostComment({
        postId,
        text: clean,
        parentId: rootParentId,
        postTitle,
        postAuthorUid,
        replyToAuthorUid: replyTo?.authorUid,
      })
      setComments((prev) => [...prev, created])
      setText('')
      setReplyTo(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not post comment.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleLike = async (comment: PostComment) => {
    if (!isSignedIn) {
      onRequestSignIn()
      return
    }
    const wasLiked = likedIds.has(comment.id)
    const delta = wasLiked ? -1 : 1
    setLikedIds((prev) => {
      const next = new Set(prev)
      if (wasLiked) next.delete(comment.id)
      else next.add(comment.id)
      return next
    })
    setComments((prev) =>
      prev.map((c) =>
        c.id === comment.id ? { ...c, likeCount: Math.max(0, c.likeCount + delta) } : c
      )
    )
    try {
      await toggleCommentLike(postId, comment.id, wasLiked, {
        commentAuthorUid: comment.authorUid,
        postTitle,
        commentPreview: comment.text,
      })
    } catch {
      setLikedIds((prev) => {
        const next = new Set(prev)
        if (wasLiked) next.add(comment.id)
        else next.delete(comment.id)
        return next
      })
      setComments((prev) =>
        prev.map((c) =>
          c.id === comment.id ? { ...c, likeCount: Math.max(0, c.likeCount - delta) } : c
        )
      )
    }
  }

  const handleConfirmDelete = () => {
    if (!confirmDelete) return
    const target = confirmDelete
    setConfirmDelete(null)

    // Flush any previous pending delete immediately before queuing the new one
    if (pendingDeleteTimerRef.current !== null && undoToast) {
      window.clearTimeout(pendingDeleteTimerRef.current)
      pendingDeleteTimerRef.current = null
      for (const rem of undoToast.removed) {
        void deletePostComment(postId, rem.id).catch(() => {})
      }
    }

    const removed = comments.filter((c) => c.id === target.id || c.parentId === target.id)
    setComments((prev) => prev.filter((c) => c.id !== target.id && c.parentId !== target.id))

    const toastId = Date.now()
    setUndoToast({ id: toastId, comment: target, removed })
    pendingDeleteTimerRef.current = window.setTimeout(() => {
      for (const rem of removed) {
        void deletePostComment(postId, rem.id).catch(() => {})
      }
      setUndoToast((curr) => (curr?.id === toastId ? null : curr))
      pendingDeleteTimerRef.current = null
    }, 5000)
  }

  const handleUndoDelete = () => {
    if (!undoToast) return
    if (pendingDeleteTimerRef.current !== null) {
      window.clearTimeout(pendingDeleteTimerRef.current)
      pendingDeleteTimerRef.current = null
    }
    const restore = undoToast.removed
    setUndoToast(null)
    setComments((prev) =>
      [...prev, ...restore].sort((a, b) => a.createdAt - b.createdAt)
    )
  }

  const dismissUndoToast = () => {
    if (!undoToast) return
    if (pendingDeleteTimerRef.current !== null) {
      window.clearTimeout(pendingDeleteTimerRef.current)
      pendingDeleteTimerRef.current = null
    }
    const toDelete = undoToast.removed
    setUndoToast(null)
    for (const rem of toDelete) {
      void deletePostComment(postId, rem.id).catch(() => {})
    }
  }

  const handleSaveEdit = async (comment: PostComment) => {
    const clean = editDraft.trim()
    if (!clean) return
    if (clean === comment.text) {
      setEditingId(null)
      return
    }
    setSavingEdit(true)
    setError(null)
    try {
      const updatedAt = await updatePostCommentText(postId, comment.id, clean)
      setComments((prev) =>
        prev.map((c) => (c.id === comment.id ? { ...c, text: clean, updatedAt } : c))
      )
      setEditingId(null)
    } catch (err) {
      const code = (err as { code?: string })?.code
      setError(
        code === 'permission-denied'
          ? 'Publish the updated firestore.rules to edit comments.'
          : 'Could not update comment.'
      )
    } finally {
      setSavingEdit(false)
    }
  }

  const renderComment = (c: PostComment, isReply = false) => {
    const liked = likedIds.has(c.id)
    const isEditing = editingId === c.id
    const authorProf = authorProfiles[c.authorUid]
    const authorPhoto = authorProf?.photoURL || c.authorPhotoURL
    const authorName = authorProf?.name || c.authorName
    const authorBorder = authorProf?.border ? borderMap.get(authorProf.border) : undefined
    const canEdit = Boolean(isSignedIn && c.authorUid === user?.uid)
    const canDelete = Boolean(
      isSignedIn && (c.authorUid === user?.uid || postAuthorUid === user?.uid || isAdmin)
    )

    return (
      <div key={c.id} className={isReply ? 'ml-7 mt-2.5 border-l border-[var(--border)] pl-3' : ''}>
        <div className={`group flex items-start ${authorBorder ? 'gap-3' : 'gap-2'}`}>
          <button
            type="button"
            onClick={() => onOpenProfile?.(c.authorUid)}
            className={`relative shrink-0 ${authorBorder ? 'mx-1 mt-1.5 h-6 w-6' : 'mt-0.5 h-6 w-6'}`}
            title={`View ${authorName}'s profile`}
          >
            {authorPhoto && !failedAvatars[c.id] ? (
              <img
                src={authorPhoto}
                alt={authorName}
                referrerPolicy="no-referrer"
                onError={() => setFailedAvatars((prev) => ({ ...prev, [c.id]: true }))}
                className="h-6 w-6 rounded-full object-cover"
              />
            ) : (
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--accent)] text-[10px] font-bold text-white">
                {authorName.slice(0, 1).toUpperCase()}
              </span>
            )}
            {authorBorder && (
              <img
                src={authorBorder.src}
                alt=""
                aria-hidden="true"
                draggable={false}
                style={getBorderOverlayStyle(authorBorder, borderTransforms)}
                className="pointer-events-none absolute max-w-none select-none"
              />
            )}
          </button>
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-2">
              <div className="flex items-baseline gap-1.5 truncate">
                <button
                  type="button"
                  onClick={() => onOpenProfile?.(c.authorUid)}
                  className="truncate text-[11px] font-semibold text-[var(--text-primary)] hover:underline"
                >
                  {authorName}
                </button>
                <span className="text-[10px] tabular-nums text-[var(--text-muted)]">
                  {formatRelativeTime(c.createdAt)}
                  {c.updatedAt ? ' · edited' : ''}
                </span>
              </div>
              {!isEditing && (canEdit || canDelete) && (
                <div className="flex shrink-0 items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(c.id)
                        setEditDraft(c.text)
                      }}
                      className="text-[var(--text-muted)] hover:text-[var(--accent)]"
                      title="Edit comment"
                      aria-label="Edit comment"
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                  )}
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(c)}
                      className="text-[var(--text-muted)] hover:text-[#ef4444]"
                      title="Delete comment"
                      aria-label="Delete comment"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              )}
            </div>

            {isEditing ? (
              <div className="mt-1 flex items-center gap-1">
                <input
                  autoFocus
                  type="text"
                  maxLength={1000}
                  value={editDraft}
                  onChange={(e) => setEditDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleSaveEdit(c)
                    else if (e.key === 'Escape') setEditingId(null)
                  }}
                  className="h-7 min-w-0 flex-1 rounded-md border border-[var(--accent)] bg-[var(--bg-surface)] px-2 text-xs text-[var(--text-primary)] outline-none"
                />
                <button
                  type="button"
                  disabled={savingEdit || !editDraft.trim()}
                  onClick={() => void handleSaveEdit(c)}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] disabled:opacity-40"
                  title="Save edit"
                  aria-label="Save edit"
                >
                  <Check className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => setEditingId(null)}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  title="Cancel edit"
                  aria-label="Cancel edit"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ) : (
              <div className="mt-0.5 whitespace-pre-wrap break-words text-xs leading-relaxed text-[var(--text-secondary)]">
                {renderCommentWithEmojis(c.text)}
              </div>
            )}
            <div className="mt-1 flex items-center gap-3 text-[10px] text-[var(--text-muted)]">
              <button
                type="button"
                onClick={() => void handleLike(c)}
                className={`inline-flex items-center gap-1 font-medium transition-colors ${
                  liked ? 'text-[#ff4d6d]' : 'hover:text-[#ff4d6d]'
                }`}
              >
                <Heart className={`h-3 w-3 ${liked ? 'fill-current' : ''}`} />
                <span className="tabular-nums">{c.likeCount > 0 ? c.likeCount : 'Like'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!isSignedIn) {
                    onRequestSignIn()
                    return
                  }
                  setReplyTo(c)
                  inputRef.current?.focus()
                }}
                className="inline-flex items-center gap-1 font-medium hover:text-[var(--text-primary)]"
              >
                <CornerDownRight className="h-3 w-3" />
                Reply
              </button>
            </div>
          </div>
        </div>

        {!isReply && repliesByParent[c.id]?.map((reply) => renderComment(reply, true))}
      </div>
    )
  }

  useEffect(() => {
    if (!emojiOpen) return
    const onPointerDown = (e: MouseEvent) => {
      if (emojiPickerRef.current && !emojiPickerRef.current.contains(e.target as Node)) {
        setEmojiOpen(false)
      }
    }
    window.addEventListener('mousedown', onPointerDown)
    return () => window.removeEventListener('mousedown', onPointerDown)
  }, [emojiOpen])

  const emojiQueryMatch = /(?:^|\s):([a-z]*)$/i.exec(text)
  const autocompleteMatches = useMemo(() => {
    if (!emojiQueryMatch) return []
    const q = emojiQueryMatch[1].toLowerCase()
    return CUSTOM_EMOJIS.filter((e) => e.code.startsWith(q))
  }, [emojiQueryMatch])

  const insertEmoji = (code: string, replacePartial = false) => {
    setText((prev) => {
      if (replacePartial) {
        const replaced = prev.replace(/:([a-z]*)$/i, `:${code}: `)
        return replaced
      }
      const needsSpace = prev.length > 0 && !prev.endsWith(' ')
      return `${prev}${needsSpace ? ' ' : ''}:${code}: `
    })
    setEmojiOpen(false)
    window.setTimeout(() => inputRef.current?.focus(), 0)
  }

  return (
    <div className="flex h-full min-h-[280px] flex-col border-t border-[var(--border)] bg-[var(--bg-panel)] md:border-t-0 md:border-l">
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-[var(--border)] px-4">
        <span className="text-xs font-semibold text-[var(--text-primary)]">
          Comments{' '}
          <span className="ml-1 text-[11px] font-normal tabular-nums text-[var(--text-muted)]">
            {comments.length}
          </span>
        </span>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="hidden h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] md:flex"
            aria-label="Close preview"
            title="Close (Esc)"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Scrollable thread */}
      <div className="flex-1 space-y-3.5 overflow-y-auto px-4 py-3 md:max-h-[360px]">
        {loading ? (
          <div className="flex items-center justify-center py-8 text-[var(--text-muted)]">
            <Loader2 className="h-4 w-4 animate-spin" />
          </div>
        ) : topLevel.length === 0 ? (
          <p className="py-8 text-center text-xs text-[var(--text-muted)]">
            No comments yet. Be the first to say something!
          </p>
        ) : (
          topLevel.map((c) => renderComment(c))
        )}
      </div>

      {error && (
        <p className="border-t border-[#ef4444]/25 bg-[#ef4444]/10 px-4 py-1.5 text-[11px] text-[#ef4444]">
          {error}
        </p>
      )}

      {/* Composer */}
      <div className="relative border-t border-[var(--border)] p-3">
        {/* Live :code autocomplete */}
        {isSignedIn && autocompleteMatches.length > 0 && !emojiOpen && (
          <div className="animate-modal-pop-in absolute right-3 bottom-full left-3 z-20 mb-1.5 overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-1 shadow-2xl">
            <div className="flex flex-wrap gap-1">
              {autocompleteMatches.map((em) => (
                <button
                  key={em.code}
                  type="button"
                  onClick={() => insertEmoji(em.code, true)}
                  className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
                >
                  <img src={em.src} alt={em.label} className="h-6 w-6 object-contain" />
                  <span>:{em.code}:</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {replyTo && (
          <div className="mb-1.5 flex items-center justify-between rounded-md bg-[var(--bg-surface)] px-2.5 py-1 text-[10px] text-[var(--text-secondary)]">
            <span className="truncate">
              Replying to <span className="font-semibold text-[var(--text-primary)]">{replyTo.authorName}</span>
            </span>
            <button
              type="button"
              onClick={() => setReplyTo(null)}
              className="ml-2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              aria-label="Cancel reply"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        )}

        {isSignedIn ? (
          <form onSubmit={(e) => void handleSubmit(e)} className="flex items-center gap-1.5">
            <div ref={emojiPickerRef} className="relative shrink-0">
              <button
                type="button"
                onClick={() => setEmojiOpen((v) => !v)}
                className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
                  emojiOpen
                    ? 'border-[var(--accent)] bg-[var(--accent)]/12 text-[var(--accent)]'
                    : 'border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                }`}
                title="Custom emojis (:love:, :haha:, :wow:…)"
                aria-label="Open emoji picker"
                aria-expanded={emojiOpen}
              >
                <Smile className="h-4 w-4" />
              </button>

              {emojiOpen && (
                <div className="animate-modal-pop-in absolute bottom-full left-0 z-30 mb-2 w-60 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-2.5 shadow-2xl">
                  <div className="mb-1.5 flex items-center justify-between px-0.5">
                    <span className="text-[10px] font-semibold tracking-wider text-[var(--text-secondary)] uppercase">
                      Hexel Emojis
                    </span>
                    <span className="text-[9px] text-[var(--text-muted)]">Type :code:</span>
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {CUSTOM_EMOJIS.map((em) => (
                      <button
                        key={em.code}
                        type="button"
                        onClick={() => insertEmoji(em.code)}
                        title={`:${em.code}:`}
                        className="group flex flex-col items-center gap-0.5 rounded-lg p-1.5 transition-colors hover:bg-[var(--bg-hover)]"
                      >
                        <img
                          src={em.src}
                          alt={em.label}
                          className="h-9 w-9 object-contain transition-transform group-hover:scale-110"
                        />
                        <span className="text-[9px] font-medium text-[var(--text-muted)] group-hover:text-[var(--text-primary)]">
                          {em.code}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <input
              ref={inputRef}
              type="text"
              maxLength={1000}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={replyTo ? `Reply to ${replyTo.authorName}…` : 'Add a comment or :love:…'}
              className="h-9 min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-3 text-xs text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
            />
            <button
              type="submit"
              disabled={!text.trim() || submitting}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--accent)] text-white transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-40"
              aria-label="Post comment"
            >
              {submitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
            </button>
          </form>
        ) : (
          <button
            type="button"
            onClick={onRequestSignIn}
            className="h-9 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
          >
            Sign in with Google to comment
          </button>
        )}
      </div>

      {/* Delete comment confirmation popup */}
      {confirmDelete && (
        <div
          className="animate-modal-backdrop-in fixed inset-0 z-[60] flex items-center justify-center bg-black/65 p-4"
          onClick={() => setConfirmDelete(null)}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-comment-title"
            className="animate-modal-pop-in w-full max-w-xs rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3
              id="delete-comment-title"
              className="text-sm font-semibold text-[var(--text-primary)]"
            >
              Delete comment?
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              This comment will be removed. You can undo right after deleting.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="h-8 rounded-lg border border-[var(--border)] px-3 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="flex h-8 items-center gap-1.5 rounded-lg bg-[#ef4444] px-3.5 text-xs font-semibold text-white hover:bg-[#dc2626]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Undo delete comment toast with countdown fuse */}
      {undoToast && (
        <div
          key={undoToast.id}
          role="status"
          className="fixed bottom-5 left-1/2 z-[70] w-[min(92vw,340px)] -translate-x-1/2 overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] shadow-2xl"
        >
          <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
            <span className="truncate text-xs text-[var(--text-primary)]">
              Comment deleted
            </span>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={handleUndoDelete}
                className="flex h-7 items-center gap-1 rounded-md bg-[var(--accent)] px-2.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)]"
              >
                <Undo2 className="h-3 w-3" />
                Undo
              </button>
              <button
                type="button"
                onClick={dismissUndoToast}
                className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                aria-label="Dismiss notification"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          <div className="h-1 w-full bg-[var(--bg-surface)]">
            <div className="animate-fuse h-full w-full bg-[var(--accent)]" />
          </div>
        </div>
      )}
    </div>
  )
}
