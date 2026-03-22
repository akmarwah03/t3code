/**
 * Remote Connection Store
 *
 * Zustand store for managing remote SSH workspace connections.
 * Tracks connection profiles, status, and handles WebSocket URL switching
 * when connecting/disconnecting from remote servers.
 */
import { create } from "zustand";
import type {
  RemoteConnectionProfile,
  RemoteConnectionStatus,
  RemoteStatusPayload,
} from "@t3tools/contracts";
import { ensureNativeApi } from "./nativeApi";
import { getWsTransport } from "./wsNativeApi";

interface RemoteStoreState {
  /** All saved connection profiles */
  profiles: RemoteConnectionProfile[];
  /** Current connection status */
  status: RemoteConnectionStatus;
  /** Currently active profile (if connected) */
  activeProfileId: string | null;
  /** Display name of the active remote host */
  activeHostName: string | null;
  /** Local tunnel port (set when connected) */
  tunnelLocalPort: number | null;
  /** Error message if connection failed */
  error: string | null;
  /** Whether the panel UI is open */
  isPanelOpen: boolean;

  // Actions
  openPanel: () => void;
  closePanel: () => void;
  togglePanel: () => void;
  loadProfiles: () => Promise<void>;
  saveProfile: (profile: RemoteConnectionProfile) => Promise<void>;
  removeProfile: (profileId: string) => Promise<void>;
  connect: (profileId: string) => Promise<void>;
  disconnect: () => Promise<void>;
  refreshStatus: () => Promise<void>;

  /** Internal: update state from a remote status push */
  _handleStatusUpdate: (payload: RemoteStatusPayload) => void;
}

export const useRemoteStore = create<RemoteStoreState>()((set, get) => ({
  profiles: [],
  status: "disconnected",
  activeProfileId: null,
  activeHostName: null,
  tunnelLocalPort: null,
  error: null,
  isPanelOpen: false,

  openPanel: () => set({ isPanelOpen: true }),
  closePanel: () => set({ isPanelOpen: false }),
  togglePanel: () => set((s) => ({ isPanelOpen: !s.isPanelOpen })),

  loadProfiles: async () => {
    try {
      const api = ensureNativeApi();
      const profiles = await api.remote.listProfiles();
      set({ profiles });
    } catch {
      // Swallow errors
    }
  },

  saveProfile: async (profile) => {
    try {
      const api = ensureNativeApi();
      await api.remote.saveProfile(profile);
      await get().loadProfiles();
    } catch {
      // Swallow errors
    }
  },

  removeProfile: async (profileId) => {
    try {
      const api = ensureNativeApi();
      await api.remote.removeProfile(profileId);
      set((s) => ({
        profiles: s.profiles.filter((p) => p.id !== profileId),
      }));
    } catch {
      // Swallow errors
    }
  },

  connect: async (profileId) => {
    try {
      set({ status: "connecting", error: null });
      const api = ensureNativeApi();
      await api.remote.connect(profileId);
      // Status will be updated via the push channel
    } catch (err) {
      set({
        status: "error",
        error: err instanceof Error ? err.message : String(err),
      });
    }
  },

  disconnect: async () => {
    try {
      const api = ensureNativeApi();
      await api.remote.disconnect();
      // Reconnect transport back to local
      const transport = getWsTransport();
      if (transport?.isRemote()) {
        transport.reconnectToLocal();
      }
      set({
        status: "disconnected",
        activeProfileId: null,
        activeHostName: null,
        tunnelLocalPort: null,
        error: null,
      });
    } catch (err) {
      set({
        status: "error",
        error: err instanceof Error ? err.message : String(err),
      });
    }
  },

  refreshStatus: async () => {
    try {
      const api = ensureNativeApi();
      const payload = await api.remote.getStatus();
      get()._handleStatusUpdate(payload);
    } catch {
      // Swallow errors
    }
  },

  _handleStatusUpdate: (payload) => {
    set({
      status: payload.status,
      activeProfileId: payload.profileId ?? null,
      activeHostName: payload.host ?? payload.profileName ?? null,
      tunnelLocalPort: payload.tunnelLocalPort ?? null,
      error: payload.error ?? null,
    });

    // When we get a "connected" status with a tunnel port, switch the WS transport
    if (payload.status === "connected" && payload.tunnelLocalPort) {
      const transport = getWsTransport();
      if (transport && !transport.isRemote()) {
        transport.reconnectToUrl(`ws://localhost:${payload.tunnelLocalPort}`);
      }
    }

    // When disconnected, switch back to local
    if (payload.status === "disconnected") {
      const transport = getWsTransport();
      if (transport?.isRemote()) {
        transport.reconnectToLocal();
      }
    }
  },
}));

/**
 * Initialize the remote store by subscribing to status push events.
 * Call this once during app bootstrap.
 */
export function initRemoteStoreSubscription(): () => void {
  try {
    const api = ensureNativeApi();
    const unsub = api.remote.onStatusChange((payload) => {
      useRemoteStore.getState()._handleStatusUpdate(payload);
    });
    // Load initial profiles
    void useRemoteStore.getState().loadProfiles();
    void useRemoteStore.getState().refreshStatus();
    return unsub;
  } catch {
    return () => {};
  }
}
