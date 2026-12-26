import { useEffect, useMemo, useRef, useState } from 'react'
import { doc, getDoc } from 'firebase/firestore'
import {
  Check,
  MessageCircle,
  Pencil,
  Radio,
  Search,
  Send,
  Smile,
  SmilePlus,
  SquarePen,
  Trash2,
  X,
} from 'lucide-react'
import type { UserProfile } from '@/components/AuthModal'
import {
  getCollabRoomPreviewDataUrl,
  subscribeCollabRoom,
  type CollabRoomMeta,
} from '@/io/collabSession'
import { PAPER_PRESETS } from '@/types'
import { db } from '@/lib/firebase'
import { COMMUNITY_MODE_LABELS, type CommunityPostMode } from '@/io/communityPosts'
import {
  CHAT_REACTIONS,
  CHAT_REACTION_MAP,
  deleteChatMessage,
  editChatMessage,
  getChatId,
  getOtherParticipantUid,
  isChatUnread,
  listDiscoverableCreators,
  markChatRead,
  sendChatMessage,
  subscribeToChatMessages,
  subscribeToMyChats,
  toggleChatMessageReaction,
  type ChatMessage,
  type ChatReactionKey,
  type DirectChat,
} from '@/io/directChat'
import {
  getPublicProfilesMap,
  listFollowers,
  listFollowing,
  subscribeToPublicProfile,
  type PublicProfile,
} from '@/io/notificationsAndProfiles'
import { CUSTOM_EMOJIS, renderCommentWithEmojis } from '@/utils/customEmojis'
import { getBorderOverlayStyle, useBorderConfig } from '@/utils/profileCosmetics'

function extractCollabInvite(text: string): { url: string; roomId: string } | null {
  const match = text.match(/https?:\/\/[^\s"'<>]*\/editor\/[^\s"'<>]*\?[^\s"'<>]*collab=([a-zA-Z0-9_-]+)/)
  if (!match) return null
  return { url: match[0], roomId: match[1] }
}

function extractCommunityPostLink(text: string): { url: string; postId: string } | null {
  const match = text.match(/https?:\/\/[^\s"'<>]*\/community\?[^\s"'<>]*post=([a-zA-Z0-9_-]+)/)
  if (!match) return null
  return { url: match[0], postId: match[1] }
}

interface SharedPostMeta {
  id: string
  title: string
  authorName: string
  studioMode: CommunityPostMode
  paperStyle?: string
  thumbnail: string
  width: number
  height: number
  frameCount: number
}

function CommunityPostShareCard({ url, postId }: { url: string; postId: string }) {
  const [post, setPost] = useState<SharedPostMeta | null | undefined>(undefined)

  useEffect(() => {
    if (!db) {
      setPost(null)
      return
    }
    let cancelled = false
    getDoc(doc(db, 'posts', postId))
      .then((snap) => {
        if (cancelled) return
        if (!snap.exists()) {
          setPost(null)
          return
        }
        const d = snap.data() as Record<string, unknown>
        setPost({
          id: snap.id,
          title: typeof d.title === 'string' && d.title.trim() ? d.title : 'Untitled Artwork',
          authorName: typeof d.authorName === 'string' && d.authorName.trim() ? d.authorName : 'Creator',
          studioMode: (typeof d.studioMode === 'string' ? d.studioMode : 'pixel') as CommunityPostMode,
          paperStyle: typeof d.paperStyle === 'string' ? d.paperStyle : undefined,
          thumbnail: typeof d.thumbnail === 'string' ? d.thumbnail : '',
          width: Number(d.width) || 0,
          height: Number(d.height) || 0,
          frameCount: Number(d.frameCount) || 1,
        })
      })
      .catch(() => {
        if (!cancelled) setPost(null)
      })
    return () => {
      cancelled = true
    }
  }, [postId])

  const isDrawing = post?.studioMode === 'drawing' || post?.studioMode === 'animation'
  const paperColor =
    PAPER_PRESETS.find((p) => p.id === post?.paperStyle)?.color ?? '#faf6ee'

  return (
    <div className="w-56 overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-md">
      <div
        className={`relative flex h-44 w-full items-center justify-center overflow-hidden p-1.5 ${
          isDrawing ? '' : 'checkerboard'
        }`}
        style={isDrawing ? { backgroundColor: paperColor } : undefined}
      >
        {post?.thumbnail ? (
          <img
            src={post.thumbnail}
            alt={post.title}
            className="h-full w-full object-contain"
            style={{ imageRendering: isDrawing ? 'auto' : 'pixelated' }}
          />
        ) : (
          <span className="text-[10px] text-[var(--text-muted)]">
            {post === undefined ? 'Loading preview…' : 'Preview unavailable'}
          </span>
        )}
        {post && (
          <span className="absolute top-1.5 left-1.5 rounded bg-black/70 px-1.5 py-0.5 text-[9px] font-semibold leading-none text-white">
            {COMMUNITY_MODE_LABELS[post.studioMode] ?? 'Artwork'}
          </span>
        )}
      </div>

      <div className="border-t border-[var(--border)] p-2.5">
        <div className="truncate text-xs font-semibold text-[var(--text-primary)]">
          {post ? post.title : post === undefined ? 'Community Post' : 'Post unavailable'}
        </div>
        {post && (
          <div className="mt-0.5 truncate text-[10px] text-[var(--text-muted)]">
            by {post.authorName}
            {post.width > 0 && post.height > 0 ? ` · ${post.width}×${post.height}` : ''}
            {post.frameCount > 1 ? ` · ${post.frameCount}f` : ''}
          </div>
        )}
        {post !== null ? (
          <a
            href={url}
            className="mt-2 flex h-7 w-full items-center justify-center rounded-lg bg-[var(--accent)] text-[11px] font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
          >
            View Post
          </a>
        ) : (
          <span className="mt-2 flex h-7 w-full cursor-default items-center justify-center rounded-lg bg-[var(--bg-panel)] text-[11px] font-medium text-[var(--text-muted)]">
            Post Removed
          </span>
        )}
      </div>
    </div>
  )
}

function CollabInviteCard({
  url,
  roomId,
}: {
  url: string
  roomId: string
}) {
  const [room, setRoom] = useState<CollabRoomMeta | null | undefined>(undefined)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)

  useEffect(() => {
    const unsub = subscribeCollabRoom(roomId, setRoom)
    let cancelled = false
    void getCollabRoomPreviewDataUrl(roomId).then((dataUrl) => {
      if (!cancelled) setPreviewUrl(dataUrl)
    })
    return () => {
      cancelled = true
      unsub?.()
    }
  }, [roomId])

  const isLive = Boolean(room?.active)
  const isDrawing = room?.studioMode !== 'pixel'
  const paperColor =
    PAPER_PRESETS.find((p) => p.id === room?.paperStyle)?.color ?? '#faf6ee'

  return (
    <div className="w-[220px] overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] shadow-lg">
      <div
        className={`relative flex h-28 items-center justify-center overflow-hidden p-2 ${
          isDrawing ? '' : 'checkerboard'
        }`}
        style={isDrawing ? { backgroundColor: paperColor } : undefined}
      >
        {previewUrl ? (
          <img
            src={previewUrl}
            alt={room?.name || 'Live session'}
            className="max-h-full max-w-full object-contain"
            style={{ imageRendering: isDrawing ? 'auto' : 'pixelated' }}
          />
        ) : (
          <span
            className={`text-[10px] font-medium ${
              isDrawing ? 'text-black/45' : 'text-white/45'
            }`}
          >
            {room === undefined
              ? 'Loading preview…'
              : isDrawing
                ? 'Live canvas'
                : 'Live sprite'}
          </span>
        )}
        <div className="absolute top-1.5 left-1.5 flex items-center gap-1">
          <span
            className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[9px] font-semibold ${
              isLive
                ? 'bg-black/75 text-[#4ade80]'
                : 'bg-black/75 text-white/65'
            }`}
          >
            <Radio className="h-2.5 w-2.5" />
            {room === undefined ? 'Live' : isLive ? 'Live' : 'Ended'}
          </span>
          {room && (
            <span className="rounded-md bg-black/70 px-1.5 py-0.5 text-[9px] font-semibold text-white">
              {isDrawing ? 'Drawing' : 'Pixel Art'}
            </span>
          )}
        </div>
      </div>

      <div className="border-t border-[var(--border)] p-2.5">
        <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
          {room?.name || 'Live Collaboration'}
        </p>
        <p className="mt-0.5 text-[10px] tabular-nums text-[var(--text-muted)]">
          {room ? `${room.width}×${room.height} · ` : ''}
          {room === undefined ? 'Live invite' : isLive ? 'Join & draw together' : 'Session ended'}
        </p>
        {isLive || room === undefined ? (
          <a
            href={url}
            className="mt-2 flex h-7 w-full items-center justify-center rounded-lg bg-[var(--accent)] text-[11px] font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
          >
            Join Live Session
          </a>
        ) : (
          <span className="mt-2 flex h-7 w-full cursor-default items-center justify-center rounded-lg bg-[var(--bg-surface)] text-[11px] font-medium text-[var(--text-muted)]">
            Session Ended
          </span>
        )}
      </div>
    </div>
  )
}

interface PeerTarget {
  uid: string
  name: string
  photoURL: string
}

interface ChatDockProps {
  user: UserProfile
  onOpenProfile: (uid: string) => void
}

const ONLINE_THRESHOLD_MS = 2 * 60 * 1000

function isUserOnline(lastSeenAt: number | undefined, now: number): boolean {
  return typeof lastSeenAt === 'number' && lastSeenAt > 0 && now - lastSeenAt < ONLINE_THRESHOLD_MS
}

function formatPresence(lastSeenAt: number | undefined, now: number): { online: boolean; label: string } {
  if (!lastSeenAt || lastSeenAt <= 0) return { online: false, label: 'Offline' }
  const diffMs = Math.max(0, now - lastSeenAt)
  if (diffMs < ONLINE_THRESHOLD_MS) return { online: true, label: 'Active now' }
  const sec = Math.floor(diffMs / 1000)
  if (sec < 60) return { online: false, label: `Active ${sec}s ago` }
  const min = Math.floor(sec / 60)
  if (min < 60) return { online: false, label: `Active ${min}m ago` }
  const hr = Math.floor(min / 60)
  if (hr < 24) return { online: false, label: `Active ${hr}h ago` }
  const days = Math.floor(hr / 24)
  return { online: false, label: `Active ${days}d ago` }
}

function formatShortDate(ts: number): string {
  if (!ts) return ''
  const now = new Date()
  const d = new Date(ts)
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  if (sameDay) {
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  }
  return d.toLocaleDateString([], { day: 'numeric', month: 'short' })
}

function formatSeparator(ts: number): string {
  const d = new Date(ts)
  const day = d.toLocaleDateString([], { day: 'numeric', month: 'short' })
  const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })
  return `${day} | ${time}`
}

export function ChatDock({ user, onOpenProfile }: ChatDockProps) {
  const { borderMap, transforms: borderTransforms } = useBorderConfig()

  const [listOpen, setListOpen] = useState(false)
  const [chats, setChats] = useState<DirectChat[]>([])
  const [profiles, setProfiles] = useState<Record<string, PublicProfile>>({})
  const [mutualUids, setMutualUids] = useState<string[]>([])
  const [allCreators, setAllCreators] = useState<PublicProfile[]>([])
  const [search, setSearch] = useState('')
  const [composeMode, setComposeMode] = useState(false)

  const [activePeer, setActivePeer] = useState<PeerTarget | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [emojiOpen, setEmojiOpen] = useState(false)
  const [reactionPickerMsgId, setReactionPickerMsgId] = useState<string | null>(null)
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null)
  const [editDraft, setEditDraft] = useState('')
  const [savingEdit, setSavingEdit] = useState(false)
  const [failedAvatars, setFailedAvatars] = useState<Record<string, boolean>>({})
  const [nowTs, setNowTs] = useState(() => Date.now())

  // Tick relative presence labels every 15s
  useEffect(() => {
    const id = window.setInterval(() => setNowTs(Date.now()), 15_000)
    return () => window.clearInterval(id)
  }, [])

  // Live-subscribe to active peer's public profile for real-time online/last-seen status
  useEffect(() => {
    if (!activePeer?.uid) return
    const unsub = subscribeToPublicProfile(activePeer.uid, (prof) => {
      if (!prof) return
      setProfiles((prev) => ({ ...prev, [prof.uid]: prof }))
    })
    return () => unsub?.()
  }, [activePeer?.uid])

  const searchInputRef = useRef<HTMLInputElement>(null)
  const msgEndRef = useRef<HTMLDivElement>(null)
  const emojiRef = useRef<HTMLDivElement>(null)

  const activeChatId = activePeer ? getChatId(user.uid, activePeer.uid) : ''

  // Subscribe to all my chats
  useEffect(() => {
    const unsub = subscribeToMyChats(user.uid, (list) => {
      setChats(list)
      const peerUids = list.map((c) => getOtherParticipantUid(c, user.uid)).filter(Boolean)
      if (peerUids.length > 0) {
        void getPublicProfilesMap(peerUids).then((map) =>
          setProfiles((prev) => ({ ...prev, ...map }))
        )
      }
    })
    return () => unsub?.()
  }, [user.uid])

  // Load mutuals and discoverable creators when chat panel opens
  useEffect(() => {
    if (!listOpen) return
    void Promise.all([
      listFollowers(user.uid),
      listFollowing(user.uid),
      listDiscoverableCreators(user.uid),
    ]).then(async ([fwers, fwing, creators]) => {
      const fwerSet = new Set(fwers.map((x) => x.uid))
      const mutualEntries = fwing.filter((x) => fwerSet.has(x.uid))
      const mUids = mutualEntries.map((x) => x.uid)
      setMutualUids(mUids)
      setAllCreators(creators)

      const extraMap: Record<string, PublicProfile> = {}
      for (const c of creators) extraMap[c.uid] = c
      if (mUids.length > 0) {
        const fetched = await getPublicProfilesMap(mUids)
        Object.assign(extraMap, fetched)
      }
      // Fallback name/photo from follow entries if publicProfile hasn't been synced yet
      for (const entry of mutualEntries) {
        if (!extraMap[entry.uid]) {
          extraMap[entry.uid] = {
            uid: entry.uid,
            name: entry.name || 'Creator',
            photoURL: entry.photoURL || '',
            bio: '',
            badges: [],
            border: '',
            banner: '',
            bannerColor: '',
            background: '',
            updatedAt: entry.createdAt,
          }
        }
      }
      setProfiles((prev) => ({ ...prev, ...extraMap }))
    })
  }, [listOpen, user.uid])

  // Subscribe to active chat messages
  useEffect(() => {
    if (!activeChatId) {
      setMessages([])
      return
    }
    void markChatRead(activeChatId, user.uid)
    const unsub = subscribeToChatMessages(activeChatId, (list) => {
      setMessages(list)
      if (list.length > 0) {
        void markChatRead(activeChatId, user.uid)
      }
    })
    return () => unsub?.()
  }, [activeChatId, user.uid])

  // Auto-scroll messages
  useEffect(() => {
    msgEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages.length, activeChatId])

  // Close emoji popover on outside click
  useEffect(() => {
    if (!emojiOpen) return
    const onDown = (e: MouseEvent) => {
      if (emojiRef.current && !emojiRef.current.contains(e.target as Node)) {
        setEmojiOpen(false)
      }
    }
    window.addEventListener('mousedown', onDown)
    return () => window.removeEventListener('mousedown', onDown)
  }, [emojiOpen])

  const unreadCount = useMemo(
    () => chats.filter((c) => isChatUnread(c, user.uid)).length,
    [chats, user.uid]
  )

  const filteredChats = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return chats
    return chats.filter((c) => {
      const peerUid = getOtherParticipantUid(c, user.uid)
      const name = (profiles[peerUid]?.name || c.participantProfiles[peerUid]?.name || '').toLowerCase()
      return name.includes(q) || c.lastMessage.toLowerCase().includes(q)
    })
  }, [chats, profiles, search, user.uid])

  const existingPeerUids = useMemo(
    () => new Set(chats.map((c) => getOtherParticipantUid(c, user.uid))),
    [chats, user.uid]
  )

  const mutualSet = useMemo(() => new Set(mutualUids), [mutualUids])

  const filteredMutuals = useMemo(() => {
    const q = search.trim().toLowerCase()
    return mutualUids
      .map((uid) => profiles[uid])
      .filter((p): p is PublicProfile => Boolean(p))
      .filter((p) => (composeMode || q ? true : !existingPeerUids.has(p.uid)))
      .filter((p) => (!q ? true : p.name.toLowerCase().includes(q)))
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [composeMode, existingPeerUids, mutualUids, profiles, search])

  const filteredCreators = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!composeMode && !q) return []
    return allCreators
      .filter((c) => !mutualSet.has(c.uid))
      .filter((c) => (composeMode ? true : !existingPeerUids.has(c.uid)))
      .filter((c) => (!q ? true : c.name.toLowerCase().includes(q)))
  }, [allCreators, composeMode, existingPeerUids, mutualSet, search])

  const openPeerChat = (peer: PeerTarget) => {
    setActivePeer(peer)
    setComposeMode(false)
    setEmojiOpen(false)
    setReactionPickerMsgId(null)
    setEditingMsgId(null)
    const cid = getChatId(user.uid, peer.uid)
    void markChatRead(cid, user.uid)
  }

  const handleSaveEdit = async (msg: ChatMessage) => {
    if (!activeChatId) return
    const clean = editDraft.trim()
    if (!clean) return
    if (clean === msg.text) {
      setEditingMsgId(null)
      return
    }
    setSavingEdit(true)
    try {
      const isLast = messages.length > 0 && messages[messages.length - 1].id === msg.id
      await editChatMessage({
        chatId: activeChatId,
        messageId: msg.id,
        text: clean,
        updateLastMessage: isLast,
      })
      setEditingMsgId(null)
    } finally {
      setSavingEdit(false)
    }
  }

  const handleDeleteMessage = async (msg: ChatMessage) => {
    if (!activeChatId) return
    const isLast = messages.length > 0 && messages[messages.length - 1].id === msg.id
    const prevMsg = isLast && messages.length > 1 ? messages[messages.length - 2] : null
    await deleteChatMessage({
      chatId: activeChatId,
      messageId: msg.id,
      updateLastMessageTo: isLast ? (prevMsg ? prevMsg.text : '') : undefined,
    })
  }

  const handleToggleReaction = async (msg: ChatMessage, reaction: ChatReactionKey) => {
    if (!activeChatId) return
    setReactionPickerMsgId(null)
    const current = msg.reactions?.[user.uid]
    await toggleChatMessageReaction({
      chatId: activeChatId,
      messageId: msg.id,
      myUid: user.uid,
      reaction,
      current,
    })
  }

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activePeer || !draft.trim() || sending) return
    const text = draft.trim()
    setDraft('')
    setSending(true)
    setEmojiOpen(false)
    try {
      await sendChatMessage({
        myUid: user.uid,
        myName: user.name,
        myPhotoURL: user.photoURL,
        peerUid: activePeer.uid,
        peerName: activePeer.name,
        peerPhotoURL: activePeer.photoURL,
        text,
      })
    } finally {
      setSending(false)
    }
  }

  const renderAvatar = (uid: string, name: string, photoURL: string, sizeClass: string) => {
    const borderId = profiles[uid]?.border
    const border = borderId ? borderMap.get(borderId) : undefined
    const online = isUserOnline(profiles[uid]?.lastSeenAt ?? profiles[uid]?.updatedAt, nowTs)
    return (
      <span className={`relative flex shrink-0 items-center justify-center ${sizeClass}`}>
        {photoURL && !failedAvatars[uid] ? (
          <img
            src={photoURL}
            alt={name}
            referrerPolicy="no-referrer"
            onError={() => setFailedAvatars((prev) => ({ ...prev, [uid]: true }))}
            className="h-full w-full rounded-full object-cover"
          />
        ) : (
          <span className="flex h-full w-full items-center justify-center rounded-full bg-[var(--accent)] text-xs font-bold text-white">
            {name.slice(0, 1).toUpperCase()}
          </span>
        )}
        {border && (
          <img
            src={border.src}
            alt=""
            aria-hidden="true"
            draggable={false}
            style={getBorderOverlayStyle(border, borderTransforms)}
            className="pointer-events-none absolute max-w-none select-none"
          />
        )}
        {online && (
          <span
            aria-label="Online"
            className="absolute -right-0.5 -bottom-0.5 z-10 h-2.5 w-2.5 rounded-full bg-[#22c55e] ring-2 ring-[var(--bg-panel)]"
          />
        )}
      </span>
    )
  }

  const activePeerProfile = activePeer ? profiles[activePeer.uid] : undefined
  const activePeerName = activePeerProfile?.name || activePeer?.name || 'Creator'
  const activePeerPhoto = activePeerProfile?.photoURL || activePeer?.photoURL || ''
  const activePeerPresence = formatPresence(
    activePeerProfile?.lastSeenAt ?? activePeerProfile?.updatedAt,
    nowTs
  )

  return (
    <>
      {/* Mobile floating chat launcher button (bottom-right above tab bar) */}
      {!listOpen && !activePeer && (
        <button
          type="button"
          onClick={() => setListOpen(true)}
          aria-label="Open chat"
          title="Chat"
          className="fixed right-4 bottom-[5.5rem] z-40 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--accent)] text-white shadow-xl transition-transform hover:bg-[var(--accent-hover)] active:scale-95 md:hidden"
        >
          <MessageCircle className="h-5 w-5" />
          {unreadCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#ef4444] px-1 text-[10px] font-bold tabular-nums text-white ring-2 ring-[var(--bg-app)] leading-none">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </button>
      )}

      {/* Mobile backdrop when chat modal is open */}
      {(listOpen || activePeer) && (
        <div
          aria-hidden="true"
          onClick={() => {
            setActivePeer(null)
            setListOpen(false)
            setEmojiOpen(false)
          }}
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-[2px] md:hidden"
        />
      )}

      <div
        className={`pointer-events-none fixed z-50 md:right-4 md:bottom-0 md:left-auto md:top-auto md:z-40 md:flex md:flex-row md:items-end md:gap-2.5 ${
          listOpen || activePeer
            ? 'inset-x-3 top-16 bottom-[5.5rem] flex flex-col'
            : 'hidden'
        }`}
      >
        {/* Docked active conversation window (left of Chat list on desktop, full modal on mobile) */}
        {activePeer && (
          <div className="animate-modal-pop-in pointer-events-auto flex h-full w-full flex-col overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] shadow-2xl md:h-[430px] md:w-80 md:rounded-t-xl md:rounded-b-none md:border-b-0">
          {/* Conversation Header */}
          <div className="flex h-12 shrink-0 items-center justify-between border-b border-[var(--border)] px-3">
            <button
              type="button"
              onClick={() => onOpenProfile(activePeer.uid)}
              className="flex min-w-0 items-center gap-3 rounded-lg py-1 pr-2 pl-1 text-left transition-opacity hover:opacity-85"
              title={`View ${activePeerName}'s profile`}
            >
              {renderAvatar(activePeer.uid, activePeerName, activePeerPhoto, 'h-7 w-7')}
              <div className="min-w-0 leading-tight">
                <div className="truncate text-xs font-semibold text-[var(--text-primary)]">
                  {activePeerName}
                </div>
                <div
                  className={`truncate text-[10px] font-medium tabular-nums ${
                    activePeerPresence.online ? 'text-[var(--online)]' : 'text-[var(--text-muted)]'
                  }`}
                >
                  {activePeerPresence.label}
                </div>
              </div>
            </button>
            <button
              type="button"
              onClick={() => {
                setActivePeer(null)
                setEmojiOpen(false)
              }}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              aria-label="Close conversation"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto px-3 py-3">
            {/* First conversation safety intro */}
            <div className="mb-4 rounded-xl bg-[var(--bg-surface)]/80 p-3">
              <div className="flex items-center gap-2.5">
                {renderAvatar(activePeer.uid, activePeerName, activePeerPhoto, 'h-9 w-9')}
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold text-[var(--text-primary)]">
                    {activePeerName}
                  </div>
                  <div className="truncate text-[10px] text-[var(--text-muted)]">
                    @{activePeerName.replace(/\s+/g, '')}
                  </div>
                </div>
              </div>
              <p className="mt-2.5 text-[11px] font-semibold text-[var(--text-primary)]">
                {messages.length === 0
                  ? `First conversation with ${activePeerName}`
                  : `Chatting with ${activePeerName}`}
              </p>
              <p className="mt-1 text-[10px] leading-relaxed text-[var(--text-secondary)]">
                Be careful when you chat with others. Don&apos;t share personal info or passwords.
              </p>
            </div>

            <div className="space-y-2.5">
              {messages.map((m, idx) => {
                const isMine = m.senderUid === user.uid
                const prev = idx > 0 ? messages[idx - 1] : null
                const showSep = !prev || m.createdAt - prev.createdAt > 30 * 60 * 1000
                const isEditing = editingMsgId === m.id
                const pickerOpen = reactionPickerMsgId === m.id
                const reactionEntries = m.reactions ? Object.entries(m.reactions) : []
                const groupedReactions = reactionEntries.reduce<Record<string, { count: number; mine: boolean }>>(
                  (acc, [uid, key]) => {
                    if (!CHAT_REACTION_MAP.has(key)) return acc
                    if (!acc[key]) acc[key] = { count: 0, mine: false }
                    acc[key].count += 1
                    if (uid === user.uid) acc[key].mine = true
                    return acc
                  },
                  {}
                )
                const groupedKeys = Object.keys(groupedReactions) as ChatReactionKey[]

                return (
                  <div key={m.id}>
                    {showSep && m.createdAt > 0 && (
                      <div className="my-2.5 text-center text-[10px] font-medium tabular-nums text-[var(--text-muted)]">
                        {formatSeparator(m.createdAt)}
                      </div>
                    )}

                    <div
                      className={`group relative flex items-center gap-1 ${
                        isMine ? 'justify-end' : 'justify-start'
                      } ${groupedKeys.length > 0 ? 'mb-6' : ''}`}
                    >
                      {/* Hover actions (left of outgoing bubble) */}
                      {isMine && !isEditing && (
                        <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                          <button
                            type="button"
                            onClick={() => void handleDeleteMessage(m)}
                            className="flex h-6 w-6 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[#ef4444]/15 hover:text-[#ef4444]"
                            title="Delete message"
                            aria-label="Delete message"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingMsgId(m.id)
                              setEditDraft(m.text)
                              setReactionPickerMsgId(null)
                            }}
                            className="flex h-6 w-6 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                            title="Edit message"
                            aria-label="Edit message"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setReactionPickerMsgId((cur) => (cur === m.id ? null : m.id))}
                            className="flex h-6 w-6 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                            title="React"
                            aria-label="React to message"
                          >
                            <SmilePlus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}

                      {/* Message bubble or inline editor */}
                      <div className="relative max-w-[78%]">
                        {pickerOpen && (
                          <div
                            className={`animate-modal-pop-in absolute bottom-full z-50 mb-1.5 flex items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg-panel)] px-2.5 py-1.5 shadow-xl ${
                              isMine ? 'right-0' : 'left-0'
                            }`}
                          >
                            {CHAT_REACTIONS.map((r) => {
                              const picked = m.reactions?.[user.uid] === r.key
                              return (
                                <button
                                  key={r.key}
                                  type="button"
                                  onClick={() => void handleToggleReaction(m, r.key)}
                                  title={r.label}
                                  className={`flex h-10 w-10 items-center justify-center rounded-full transition-transform hover:scale-125 ${
                                    picked ? 'bg-[var(--accent)]/20 ring-1 ring-[var(--accent)]' : ''
                                  }`}
                                >
                                  <img src={r.src} alt={r.label} className="h-8 w-8 object-contain" />
                                </button>
                              )
                            })}
                          </div>
                        )}

                        {isEditing ? (
                          <div className="flex items-center gap-1 rounded-xl border border-[var(--accent)] bg-[var(--bg-surface)] p-1">
                            <input
                              autoFocus
                              type="text"
                              maxLength={1000}
                              value={editDraft}
                              onChange={(e) => setEditDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') void handleSaveEdit(m)
                                else if (e.key === 'Escape') setEditingMsgId(null)
                              }}
                              className="h-7 min-w-0 flex-1 bg-transparent px-2 text-xs text-[var(--text-primary)] outline-none"
                            />
                            <button
                              type="button"
                              disabled={savingEdit || !editDraft.trim()}
                              onClick={() => void handleSaveEdit(m)}
                              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[var(--accent)] text-white disabled:opacity-40"
                              aria-label="Save edit"
                            >
                              <Check className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingMsgId(null)}
                              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
                              aria-label="Cancel edit"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        ) : (() => {
                          const invite = extractCollabInvite(m.text)
                          if (invite) {
                            return (
                              <>
                                <CollabInviteCard url={invite.url} roomId={invite.roomId} />
                                {m.editedAt && (
                                  <div
                                    className={`mt-0.5 text-[9px] text-[var(--text-muted)] ${
                                      isMine ? 'text-right' : 'text-left'
                                    }`}
                                  >
                                    edited
                                  </div>
                                )}
                              </>
                            )
                          }
                          const postLink = extractCommunityPostLink(m.text)
                          if (postLink) {
                            return (
                              <>
                                <CommunityPostShareCard url={postLink.url} postId={postLink.postId} />
                                {m.editedAt && (
                                  <div
                                    className={`mt-0.5 text-[9px] text-[var(--text-muted)] ${
                                      isMine ? 'text-right' : 'text-left'
                                    }`}
                                  >
                                    edited
                                  </div>
                                )}
                              </>
                            )
                          }
                          return (
                            <>
                              <div
                                className={`whitespace-pre-wrap break-words rounded-2xl px-3 py-1.5 text-xs leading-relaxed ${
                                  isMine
                                    ? 'bg-[var(--accent)] text-white'
                                    : 'bg-[var(--bg-surface)] text-[var(--text-primary)]'
                                }`}
                              >
                                {renderCommentWithEmojis(m.text)}
                              </div>
                              {m.editedAt && (
                                <div
                                  className={`mt-0.5 text-[9px] text-[var(--text-muted)] ${
                                    isMine ? 'text-right' : 'text-left'
                                  }`}
                                >
                                  edited
                                </div>
                              )}
                            </>
                          )
                        })()}

                        {/* Reaction badges */}
                        {groupedKeys.length > 0 && (
                          <div
                            className={`absolute -bottom-5 flex items-center gap-1 ${
                              isMine ? 'right-1' : 'left-1'
                            }`}
                          >
                            {groupedKeys.map((key) => {
                              const def = CHAT_REACTION_MAP.get(key)
                              const info = groupedReactions[key]
                              if (!def) return null
                              return (
                                <button
                                  key={key}
                                  type="button"
                                  onClick={() => void handleToggleReaction(m, key)}
                                  title={def.label}
                                  className={`flex h-8 items-center gap-1 rounded-full border bg-[var(--bg-surface)] px-2 shadow-sm transition-transform hover:scale-110 ${
                                    info.mine ? 'border-[var(--accent)] ring-1 ring-[var(--accent)]/30' : 'border-[var(--border-strong)]'
                                  }`}
                                >
                                  <img src={def.src} alt={def.label} className="h-6 w-6 object-contain" />
                                  {info.count > 1 && (
                                    <span className="pr-0.5 text-[11px] font-semibold tabular-nums text-[var(--text-primary)]">
                                      {info.count}
                                    </span>
                                  )}
                                </button>
                              )
                            })}
                          </div>
                        )}
                      </div>

                      {/* Hover react button (right of incoming bubble) */}
                      {!isMine && !isEditing && (
                        <button
                          type="button"
                          onClick={() => setReactionPickerMsgId((cur) => (cur === m.id ? null : m.id))}
                          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] opacity-0 transition-opacity hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] group-hover:opacity-100 focus:opacity-100"
                          title="React"
                          aria-label="React to message"
                        >
                          <SmilePlus className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
              <div ref={msgEndRef} />
            </div>
          </div>

          {/* Composer */}
          <form
            onSubmit={(e) => void handleSend(e)}
            className="relative flex shrink-0 items-center gap-1.5 border-t border-[var(--border)] px-3 py-2.5"
          >
            <div ref={emojiRef} className="relative shrink-0">
              <button
                type="button"
                onClick={() => setEmojiOpen((v) => !v)}
                className={`flex h-8 w-8 items-center justify-center rounded-full border transition-colors ${
                  emojiOpen
                    ? 'border-[var(--accent)] bg-[var(--accent)]/12 text-[var(--accent)]'
                    : 'border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                }`}
                title="Custom emojis"
                aria-label="Open emoji picker"
              >
                <Smile className="h-4 w-4" />
              </button>
              {emojiOpen && (
                <div className="animate-modal-pop-in absolute bottom-full left-0 z-50 mb-2 w-56 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-2 shadow-2xl">
                  <div className="grid grid-cols-4 gap-1">
                    {CUSTOM_EMOJIS.map((em) => (
                      <button
                        key={em.code}
                        type="button"
                        onClick={() => {
                          setDraft((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}:${em.code}: `)
                          setEmojiOpen(false)
                        }}
                        title={`:${em.code}:`}
                        className="flex flex-col items-center gap-0.5 rounded-lg p-1 hover:bg-[var(--bg-hover)]"
                      >
                        <img src={em.src} alt={em.label} className="h-8 w-8 object-contain" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <input
              type="text"
              maxLength={1000}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Send a message"
              className="h-9 min-w-0 flex-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 text-xs text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
            />
            <button
              type="submit"
              disabled={!draft.trim() || sending}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-white transition-opacity hover:bg-[var(--accent-hover)] disabled:opacity-35"
              aria-label="Send message"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>
      )}

      {/* Main Chat List Panel / Collapsed Dock Bar */}
      <div
        className={`pointer-events-auto flex flex-col overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] shadow-2xl transition-[height] duration-200 md:w-72 md:rounded-t-xl md:rounded-b-none md:border-b-0 ${
          activePeer ? 'hidden md:flex' : 'flex'
        } ${listOpen ? 'h-full w-full md:h-[430px]' : 'hidden md:flex md:h-11'}`}
      >
        {/* Dock Header */}
        <div
          onClick={() => setListOpen((v) => !v)}
          className="flex h-11 shrink-0 cursor-pointer items-center justify-between px-3.5 transition-colors hover:bg-[var(--bg-hover)]/50"
        >
          <div className="flex items-center gap-2">
            <MessageCircle className="h-4 w-4 text-[var(--text-secondary)]" />
            <span className="text-xs font-semibold text-[var(--text-primary)]">Chat</span>
            {unreadCount > 0 && (
              <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-[#ef4444] px-1 text-[9px] font-bold tabular-nums text-white leading-none">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                setListOpen(true)
                setComposeMode(true)
                window.setTimeout(() => searchInputRef.current?.focus(), 60)
              }}
              className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              title="New message"
              aria-label="New message"
            >
              <SquarePen className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                setListOpen(false)
                setActivePeer(null)
              }}
              className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] md:hidden"
              aria-label="Close chat"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Expanded body */}
        {listOpen && (
          <div className="flex min-h-0 flex-1 flex-col border-t border-[var(--border)]">
            <div className="shrink-0 p-2.5">
              <div className="relative flex items-center">
                <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[var(--text-muted)]" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search mutuals or creators"
                  className="h-8 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] pr-7 pl-8 text-xs text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
                />
                {(search || composeMode) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('')
                      setComposeMode(false)
                    }}
                    className="absolute right-1.5 flex h-5 w-5 items-center justify-center rounded text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
                    aria-label="Clear search"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-1.5 pb-2">
              {!composeMode && filteredChats.length > 0 && (
                <div className="space-y-0.5">
                  {filteredChats.map((c) => {
                    const peerUid = getOtherParticipantUid(c, user.uid)
                    const peerName =
                      profiles[peerUid]?.name || c.participantProfiles[peerUid]?.name || 'Creator'
                    const peerPhoto =
                      profiles[peerUid]?.photoURL || c.participantProfiles[peerUid]?.photoURL || ''
                    const unread = isChatUnread(c, user.uid)
                    const selected = activePeer?.uid === peerUid
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => openPeerChat({ uid: peerUid, name: peerName, photoURL: peerPhoto })}
                        className={`flex w-full items-center gap-3 rounded-lg py-2 pr-2.5 pl-3 text-left transition-colors ${
                          selected
                            ? 'bg-[var(--bg-active)]'
                            : 'hover:bg-[var(--bg-hover)]/70'
                        }`}
                      >
                        {renderAvatar(peerUid, peerName, peerPhoto, 'h-9 w-9')}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`truncate text-xs ${
                                unread
                                  ? 'font-bold text-[var(--text-primary)]'
                                  : 'font-semibold text-[var(--text-primary)]'
                              }`}
                            >
                              {peerName}
                            </span>
                            <span className="shrink-0 text-[10px] tabular-nums text-[var(--text-muted)]">
                              {formatShortDate(c.lastMessageAt)}
                            </span>
                          </div>
                          <div className="mt-0.5 flex items-center justify-between gap-1.5">
                            <span
                              className={`truncate text-[11px] ${
                                unread
                                  ? 'font-medium text-[var(--text-primary)]'
                                  : 'text-[var(--text-muted)]'
                              }`}
                            >
                              {c.lastSenderUid === user.uid ? 'You: ' : ''}
                              {c.lastMessage || 'No messages yet'}
                            </span>
                            {unread && (
                              <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--accent)]" />
                            )}
                          </div>
                        </div>
                      </button>
                    )
                  })}
                </div>
              )}

              {filteredMutuals.length > 0 && (
                <div className={!composeMode && filteredChats.length > 0 ? 'mt-2 border-t border-[var(--border)] pt-2' : ''}>
                  <div className="px-2 pb-1.5 text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                    Mutuals
                  </div>
                  <div className="space-y-0.5">
                    {filteredMutuals.map((mutual) => (
                      <button
                        key={mutual.uid}
                        type="button"
                        onClick={() =>
                          openPeerChat({
                            uid: mutual.uid,
                            name: mutual.name,
                            photoURL: mutual.photoURL,
                          })
                        }
                        className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left transition-colors hover:bg-[var(--bg-hover)]/70"
                      >
                        {renderAvatar(mutual.uid, mutual.name, mutual.photoURL, 'h-8 w-8')}
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-medium text-[var(--text-primary)]">
                            {mutual.name}
                          </div>
                          <div className="text-[10px] text-[var(--text-muted)]">Mutual</div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {(composeMode || search.trim() || (filteredChats.length === 0 && filteredMutuals.length === 0)) && (
                <div
                  className={
                    (!composeMode && filteredChats.length > 0) || filteredMutuals.length > 0
                      ? 'mt-2 border-t border-[var(--border)] pt-2'
                      : ''
                  }
                >
                  <div className="px-2 pb-1.5 text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                    {composeMode ? 'Other creators' : 'Creators'}
                  </div>
                  {filteredCreators.length === 0 ? (
                    <p className="px-2 py-4 text-center text-[11px] text-[var(--text-muted)]">
                      {filteredMutuals.length === 0
                        ? 'Follow each other with creators to see mutuals here.'
                        : 'No other creators match.'}
                    </p>
                  ) : (
                    <div className="space-y-0.5">
                      {filteredCreators.map((creator) => (
                        <button
                          key={creator.uid}
                          type="button"
                          onClick={() =>
                            openPeerChat({
                              uid: creator.uid,
                              name: creator.name,
                              photoURL: creator.photoURL,
                            })
                          }
                          className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left transition-colors hover:bg-[var(--bg-hover)]/70"
                        >
                          {renderAvatar(creator.uid, creator.name, creator.photoURL, 'h-8 w-8')}
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-xs font-medium text-[var(--text-primary)]">
                              {creator.name}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
    </>
  )
}
