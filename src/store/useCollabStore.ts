import { create } from 'zustand'
import type { CollabPresence, CollabRoomMeta } from '@/io/collabSession'

interface CollabStoreState {
  room: CollabRoomMeta | null
  others: CollabPresence[]
  modalOpen: boolean
  busy: boolean
  error: string | null
  endedNotice: 'ended' | 'expired' | 'idle-closed' | null
  leaveConfirmOpen: boolean
  pendingLeaveAction: (() => void) | null
  setRoom: (room: CollabRoomMeta | null) => void
  setOthers: (others: CollabPresence[]) => void
  setModalOpen: (open: boolean) => void
  setBusy: (busy: boolean) => void
  setError: (error: string | null) => void
  setEndedNotice: (notice: 'ended' | 'expired' | 'idle-closed' | null) => void
  requestLeaveConfirm: (action: () => void) => void
  cancelLeaveConfirm: () => void
  reset: () => void
}

export const useCollabStore = create<CollabStoreState>((set) => ({
  room: null,
  others: [],
  modalOpen: false,
  busy: false,
  error: null,
  endedNotice: null,
  leaveConfirmOpen: false,
  pendingLeaveAction: null,
  setRoom: (room) => set({ room }),
  setOthers: (others) => set({ others }),
  setModalOpen: (modalOpen) => set({ modalOpen, error: null }),
  setBusy: (busy) => set({ busy }),
  setError: (error) => set({ error }),
  setEndedNotice: (endedNotice) => set({ endedNotice }),
  requestLeaveConfirm: (action) => set({ leaveConfirmOpen: true, pendingLeaveAction: action }),
  cancelLeaveConfirm: () => set({ leaveConfirmOpen: false, pendingLeaveAction: null }),
  reset: () =>
    set({
      room: null,
      others: [],
      modalOpen: false,
      busy: false,
      error: null,
      leaveConfirmOpen: false,
      pendingLeaveAction: null,
    }),
}))
