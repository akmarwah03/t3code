/**
 * SshConnection - Service interface for managing SSH connections.
 *
 * Provides connect/disconnect/exec/status operations over an SSH tunnel
 * to a remote machine.
 *
 * @module SshConnection
 */
import { Effect, Schema, ServiceMap } from "effect";
import type { RemoteConnectionProfile, RemoteConnectionStatus } from "@t3tools/contracts";

export class SshConnectionError extends Schema.TaggedErrorClass<SshConnectionError>()(
  "SshConnectionError",
  {
    operation: Schema.String,
    message: Schema.String,
    cause: Schema.optional(Schema.Defect),
  },
) {}

export interface SshExecResult {
  readonly stdout: string;
  readonly stderr: string;
  readonly exitCode: number;
}

export interface SshConnectionShape {
  /**
   * Establish an SSH connection to a remote machine.
   */
  readonly connect: (
    profile: RemoteConnectionProfile,
  ) => Effect.Effect<void, SshConnectionError>;

  /**
   * Disconnect the current SSH session.
   */
  readonly disconnect: Effect.Effect<void, SshConnectionError>;

  /**
   * Execute a command on the remote machine.
   */
  readonly exec: (command: string) => Effect.Effect<SshExecResult, SshConnectionError>;

  /**
   * Get the current connection status.
   */
  readonly getStatus: Effect.Effect<RemoteConnectionStatus>;

  /**
   * Get the underlying ssh2 client for port forwarding.
   * Returns null if not connected.
   */
  readonly getClient: Effect.Effect<import("ssh2").Client | null>;
}

export class SshConnection extends ServiceMap.Service<SshConnection, SshConnectionShape>()(
  "t3/remote/Services/SshConnection",
) {}
