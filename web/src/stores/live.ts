import { create } from "zustand"

import type {
  ClientEvent,
  ClientNotice,
  Sample,
  Snapshot,
} from "../lib/types.ts"

/** Five minutes of one-second samples, enough for the 5-minute chart range. */
const MAX_SAMPLES = 300
const MAX_NOTICES = 50

interface LiveState {
  connected: boolean
  snapshot: Snapshot | null
  samples: Sample[]
  notices: ClientNotice[]
  /** Notices pushed since the notification panel was last opened. */
  unread: number
  setConnected: (connected: boolean) => void
  applySnapshot: (snapshot: Snapshot) => void
  pushNotice: (notice: ClientEvent) => void
  clearNotices: () => void
  markRead: () => void
}

let nextNoticeId = 1

export const useLive = create<LiveState>((set) => ({
  connected: false,
  snapshot: null,
  samples: [],
  notices: [],
  unread: 0,
  setConnected: (connected) => set({ connected }),
  applySnapshot: (snapshot) =>
    set((state) => {
      const resources = snapshot.resources
      const sample: Sample = {
        at: Date.now(),
        connections: snapshot.connections,
        receivePerSec: snapshot.receive_per_sec,
        sendPerSec: snapshot.send_per_sec,
        ...(resources
          ? {
              processCpu: resources.process_cpu_percent,
              hostCpu: resources.host_cpu_percent,
              processMemory: resources.process_memory_bytes,
              hostMemoryUsed: resources.host_memory_used_bytes,
            }
          : {}),
      }
      const samples = [...state.samples, sample].slice(-MAX_SAMPLES)
      return { snapshot, samples }
    }),
  pushNotice: (notice) =>
    set((state) => ({
      notices: [
        { ...notice, id: nextNoticeId++, at: Date.now() },
        ...state.notices,
      ].slice(0, MAX_NOTICES),
      unread: state.unread + 1,
    })),
  clearNotices: () => set({ notices: [], unread: 0 }),
  markRead: () => set({ unread: 0 }),
}))
