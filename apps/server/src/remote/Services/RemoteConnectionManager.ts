/**
 * RemoteConnectionManager - Service interface for managing the remote workspace lifecycle.
 *
 * Orchestrates SSH connection + tunnel creation and profile persistence.
 *
 * @module RemoteConnectionManager
 */
import { Effect, Schema, ServiceMap } from "effect";
import type {
  RemoteConnectionProfile,
  RemoteStatusPayload,
} from "@t3tools/contracts";

export class RemoteConnectionManagerError extends Schema.TaggedErrorClass<RemoteConnectionManagerError>()(
  "RemoteConnectionManagerError",
  {
    operation: Schema.String,
    message: Schema.String,
    cause: Schema.optional(Schema.Defect),
  },
) {}

export interface RemoteConnectionManagerShape {
  /**
   * Connect to a remote machine using a saved profile.
   */
  readonly connect: (
    profileId: string,
  ) => Effect.Effect<void, RemoteConnectionManagerError>;

  /**
   * Disconnect from the current remote machine.
   */
  readonly disconnect: Effect.Effect<void, RemoteConnectionManagerError>;

  /**
   * Get the current remote connection status.
   */
  readonly getStatus: Effect.Effect<RemoteStatusPayload>;

  /**
   * List all saved remote connection profiles.
   */
  readonly listProfiles: Effect.Effect<RemoteConnectionProfile[], RemoteConnectionManagerError>;

  /**
   * Save (create or update) a remote connection profile.
   */
  readonly saveProfile: (
    profile: RemoteConnectionProfile,
  ) => Effect.Effect<void, RemoteConnectionManagerError>;

  /**
   * Remove a remote connection profile.
   */
  readonly removeProfile: (
    profileId: string,
  ) => Effect.Effect<void, RemoteConnectionManagerError>;
}

export class RemoteConnectionManager extends ServiceMap.Service<
  RemoteConnectionManager,
  RemoteConnectionManagerShape
>()("t3/remote/Services/RemoteConnectionManager") {}
