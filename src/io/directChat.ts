import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore'
import { db } from '@/lib/firebase'
import type { PublicProfile } from '@/io/notificationsAndProfiles'

export interface ChatParticipantMeta {
  name: string
  photoURL: string
}

export interface DirectChat {
  id: string
  participants: [string, string]
  participantProfiles: Record<string, ChatParticipantMeta>
  lastMessage: string
  lastMessageAt: number
  lastSenderUid: string
  lastReadAt: Record<string, number>
  createdAt: number
}

export type ChatReactionKey = 'heart' | 'like' | 'haha' | 'wow' | 'angry'

export const CHAT_REACTIONS: { key: ChatReactionKey; label: string; src: string }[] = [
  { key: 'heart', label: 'Heart', src: '/reactions/heart.png' },
  { key: 'like', label: 'Like', src: '/reactions/like.png' },
  { key: 'haha', label: 'Haha', src: '/reactions/haha.png' },
  { key: 'wow', label: 'Wow', src: '/reactions/wow.png' },
  { key: 'angry', label: 'Angry', src: '/reactions/angry.png' },
]

export const CHAT_REACTION_MAP = new Map(CHAT_REACTIONS.map((r) => [r.key, r]))

export interface ChatMessage {
  id: string
  senderUid: string
  text: string
  createdAt: number
  editedAt?: number
  reactions?: Record<string, ChatReactionKey>
}

export function getChatId(uidA: string, uidB: string): string {
  return [uidA, uidB].sort().join('_')
}

export function getOtherParticipantUid(chat: DirectChat, myUid: string): string {
  return chat.participants.find((u) => u !== myUid) || chat.participants[0]
}

export function isChatUnread(chat: DirectChat, myUid: string): boolean {
  if (!chat.lastMessage || !chat.lastSenderUid) return false
  if (chat.lastSenderUid === myUid) return false
  const readAt = chat.lastReadAt[myUid] ?? 0
  return chat.lastMessageAt > readAt
}

export function subscribeToMyChats(
  myUid: string,
  onUpdate: (chats: DirectChat[]) => void
): Unsubscribe | null {
  if (!db || !myUid) return null
  const q = query(
    collection(db, 'chats'),
    where('participants', 'array-contains', myUid),
    limit(40)
  )
  return onSnapshot(
    q,
    (snap) => {
      const list: DirectChat[] = []
      snap.forEach((docSnap) => {
        const d = docSnap.data() as Partial<DirectChat>
        if (!Array.isArray(d.participants) || d.participants.length !== 2) return
        list.push({
          id: docSnap.id,
          participants: [d.participants[0], d.participants[1]],
          participantProfiles:
            d.participantProfiles && typeof d.participantProfiles === 'object'
              ? d.participantProfiles
              : {},
          lastMessage: typeof d.lastMessage === 'string' ? d.lastMessage : '',
          lastMessageAt: typeof d.lastMessageAt === 'number' ? d.lastMessageAt : 0,
          lastSenderUid: typeof d.lastSenderUid === 'string' ? d.lastSenderUid : '',
          lastReadAt:
            d.lastReadAt && typeof d.lastReadAt === 'object' ? d.lastReadAt : {},
          createdAt: typeof d.createdAt === 'number' ? d.createdAt : 0,
        })
      })
      list.sort((a, b) => b.lastMessageAt - a.lastMessageAt)
      onUpdate(list)
    },
    () => {
      // Rules may not be published yet
    }
  )
}

export function subscribeToChatMessages(
  chatId: string,
  onUpdate: (messages: ChatMessage[]) => void
): Unsubscribe | null {
  if (!db || !chatId) return null
  const q = query(
    collection(db, 'chats', chatId, 'messages'),
    orderBy('createdAt', 'asc'),
    limit(150)
  )
  return onSnapshot(
    q,
    (snap) => {
      const list: ChatMessage[] = []
      snap.forEach((docSnap) => {
        const d = docSnap.data() as Partial<ChatMessage>
        list.push({
          id: docSnap.id,
          senderUid: typeof d.senderUid === 'string' ? d.senderUid : '',
          text: typeof d.text === 'string' ? d.text : '',
          createdAt: typeof d.createdAt === 'number' ? d.createdAt : 0,
          ...(typeof d.editedAt === 'number' ? { editedAt: d.editedAt } : {}),
          ...(d.reactions && typeof d.reactions === 'object'
            ? { reactions: d.reactions as Record<string, ChatReactionKey> }
            : {}),
        })
      })
      onUpdate(list)
    },
    () => {
      // Chat may not exist yet or rules not published
      onUpdate([])
    }
  )
}

export async function sendChatMessage(params: {
  myUid: string
  myName: string
  myPhotoURL?: string | null
  peerUid: string
  peerName: string
  peerPhotoURL?: string | null
  text: string
}): Promise<void> {
  if (!db || !params.myUid || !params.peerUid || params.myUid === params.peerUid) return
  const clean = params.text.trim().slice(0, 1000)
  if (!clean) return

  const chatId = getChatId(params.myUid, params.peerUid)
  const chatRef = doc(db, 'chats', chatId)
  const existing = await getDoc(chatRef).catch(() => null)
  const now = Date.now()
  const participants = [params.myUid, params.peerUid].sort() as [string, string]
  const profiles: Record<string, ChatParticipantMeta> = {
    [params.myUid]: {
      name: (params.myName.trim() || 'Creator').slice(0, 120),
      photoURL: (params.myPhotoURL || '').slice(0, 1000),
    },
    [params.peerUid]: {
      name: (params.peerName.trim() || 'Creator').slice(0, 120),
      photoURL: (params.peerPhotoURL || '').slice(0, 1000),
    },
  }

  const batch = writeBatch(db)
  if (existing && existing.exists()) {
    const prev = existing.data() as Partial<DirectChat>
    const prevReadAt =
      prev.lastReadAt && typeof prev.lastReadAt === 'object' ? prev.lastReadAt : {}
    batch.update(chatRef, {
      participantProfiles: profiles,
      lastMessage: clean.slice(0, 500),
      lastMessageAt: now,
      lastSenderUid: params.myUid,
      lastReadAt: {
        ...prevReadAt,
        [params.myUid]: now,
      },
    })
  } else {
    batch.set(chatRef, {
      participants,
      participantProfiles: profiles,
      lastMessage: clean.slice(0, 500),
      lastMessageAt: now,
      lastSenderUid: params.myUid,
      lastReadAt: {
        [params.myUid]: now,
      },
      createdAt: now,
    })
  }

  const msgRef = doc(collection(db, 'chats', chatId, 'messages'))
  batch.set(msgRef, {
    senderUid: params.myUid,
    text: clean,
    createdAt: now,
  })

  await batch.commit()
}

export async function editChatMessage(params: {
  chatId: string
  messageId: string
  text: string
  updateLastMessage?: boolean
}): Promise<void> {
  if (!db || !params.chatId || !params.messageId) return
  const clean = params.text.trim().slice(0, 1000)
  if (!clean) return
  const now = Date.now()
  await updateDoc(doc(db, 'chats', params.chatId, 'messages', params.messageId), {
    text: clean,
    editedAt: now,
  })
  if (params.updateLastMessage) {
    await updateDoc(doc(db, 'chats', params.chatId), {
      lastMessage: clean.slice(0, 500),
    }).catch(() => {})
  }
}

export async function deleteChatMessage(params: {
  chatId: string
  messageId: string
  updateLastMessageTo?: string | null
}): Promise<void> {
  if (!db || !params.chatId || !params.messageId) return
  await deleteDoc(doc(db, 'chats', params.chatId, 'messages', params.messageId))
  if (params.updateLastMessageTo !== undefined && params.updateLastMessageTo !== null) {
    await updateDoc(doc(db, 'chats', params.chatId), {
      lastMessage: params.updateLastMessageTo.slice(0, 500),
    }).catch(() => {})
  }
}

export async function toggleChatMessageReaction(params: {
  chatId: string
  messageId: string
  myUid: string
  reaction: ChatReactionKey
  current?: ChatReactionKey
}): Promise<void> {
  if (!db || !params.chatId || !params.messageId || !params.myUid) return
  const ref = doc(db, 'chats', params.chatId, 'messages', params.messageId)
  if (params.current === params.reaction) {
    await updateDoc(ref, {
      [`reactions.${params.myUid}`]: deleteField(),
    })
  } else {
    await updateDoc(ref, {
      [`reactions.${params.myUid}`]: params.reaction,
    })
  }
}

export async function markChatRead(chatId: string, myUid: string): Promise<void> {
  if (!db || !chatId || !myUid) return
  const chatRef = doc(db, 'chats', chatId)
  await updateDoc(chatRef, {
    [`lastReadAt.${myUid}`]: Date.now(),
  }).catch(() => {})
}

export async function listDiscoverableCreators(myUid: string): Promise<PublicProfile[]> {
  if (!db) return []
  const snap = await getDocs(query(collection(db, 'publicProfiles'), limit(50))).catch(() => null)
  if (!snap) return []
  const out: PublicProfile[] = []
  snap.forEach((docSnap) => {
    const d = docSnap.data() as Partial<PublicProfile>
    const uid = d.uid || docSnap.id
    if (!uid || uid === myUid) return
    out.push({
      uid,
      name: d.name || 'Creator',
      photoURL: d.photoURL || '',
      bio: d.bio || '',
      badges: Array.isArray(d.badges) ? d.badges : [],
      border: d.border || '',
      banner: d.banner || '',
      bannerColor: d.bannerColor || '',
      background: d.background || '',
      updatedAt: typeof d.updatedAt === 'number' ? d.updatedAt : 0,
      ...(typeof d.lastSeenAt === 'number' ? { lastSeenAt: d.lastSeenAt } : {}),
    })
  })
  return out.sort((a, b) => a.name.localeCompare(b.name))
}
