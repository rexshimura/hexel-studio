import { create } from 'zustand'
import type { CollabPresence, CollabRoomMeta } from '@/io/collabSession'

interface CollabStoreState {
  room: CollabRoomMeta | null
  others: CollabPresence[]
  modalOpen: boolean
  busy: boolean
  error: string | null
  setRoom: (room: CollabRoomMeta | null) => void
  setOthers: (others: CollabPresence[]) => void
  setModalOpen: (open: boolean) => void
  setBusy: (busy: boolean) => void
  setError: (error: string | null) => void
  reset: () => void
}

export const useCollabStore = create<CollabStoreState>((set) => ({
  room: null,
  others: [],
  modalOpen: false,
  busy: false,
  error: null,
  setRoom: (room) => set({ room }),
  setOthers: (others) => set({ others }),
  setModalOpen: (modalOpen) => set({ modalOpen, error: null }),
  setBusy: (busy) => set({ busy }),
  setError: (error) => set({ error }),
  reset: () => set({ room: null, others: [], modalOpen: false, busy: false, error: null }),
}))
