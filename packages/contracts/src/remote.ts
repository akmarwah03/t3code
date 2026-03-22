import { Schema } from "effect";
import { TrimmedNonEmptyString } from "./baseSchemas";

// ── Remote Connection Profile ─────────────────────────────────────────

export const RemoteAuthMethod = Schema.Literal("key", "password", "agent");
export type RemoteAuthMethod = typeof RemoteAuthMethod.Type;

export const RemoteConnectionProfile = Schema.Struct({
  id: TrimmedNonEmptyString,
  name: TrimmedNonEmptyString,
  host: TrimmedNonEmptyString,
  port: Schema.optional(Schema.Number),
  username: TrimmedNonEmptyString,
  authMethod: RemoteAuthMethod,
  keyPath: Schema.optional(Schema.String),
  password: Schema.optional(Schema.String),
  remoteT3Port: Schema.optional(Schema.Number),
});
export type RemoteConnectionProfile = typeof RemoteConnectionProfile.Type;

// ── Remote Connection Status ──────────────────────────────────────────

export const RemoteConnectionStatus = Schema.Literal(
  "disconnected",
  "connecting",
  "connected",
  "error",
);
export type RemoteConnectionStatus = typeof RemoteConnectionStatus.Type;

// ── Remote Status Push Payload ────────────────────────────────────────

export const RemoteStatusPayload = Schema.Struct({
  status: RemoteConnectionStatus,
  profileId: Schema.optional(Schema.String),
  profileName: Schema.optional(Schema.String),
  host: Schema.optional(Schema.String),
  error: Schema.optional(Schema.String),
  tunnelLocalPort: Schema.optional(Schema.Number),
});
export type RemoteStatusPayload = typeof RemoteStatusPayload.Type;

// ── WebSocket Method Inputs ───────────────────────────────────────────

export const RemoteConnectInput = Schema.Struct({
  profileId: TrimmedNonEmptyString,
});

export const RemoteDisconnectInput = Schema.Struct({});

export const RemoteGetStatusInput = Schema.Struct({});

export const RemoteListProfilesInput = Schema.Struct({});

export const RemoteSaveProfileInput = RemoteConnectionProfile;

export const RemoteRemoveProfileInput = Schema.Struct({
  profileId: TrimmedNonEmptyString,
});

// ── WebSocket Method Names ────────────────────────────────────────────

export const REMOTE_WS_METHODS = {
  remoteConnect: "remote.connect",
  remoteDisconnect: "remote.disconnect",
  remoteGetStatus: "remote.getStatus",
  remoteListProfiles: "remote.listProfiles",
  remoteSaveProfile: "remote.saveProfile",
  remoteRemoveProfile: "remote.removeProfile",
} as const;

// ── Push Channel ──────────────────────────────────────────────────────

export const REMOTE_WS_CHANNELS = {
  remoteStatus: "remote.status",
} as const;
