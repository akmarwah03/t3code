/**
 * SshTunnel - Service interface for creating SSH port-forwarding tunnels.
 *
 * Creates a local TCP server that forwards connections through the SSH
 * connection to a remote host:port.
 *
 * @module SshTunnel
 */
import { Effect, Schema, ServiceMap } from "effect";

export class SshTunnelError extends Schema.TaggedErrorClass<SshTunnelError>()("SshTunnelError", {
  operation: Schema.String,
  message: Schema.String,
  cause: Schema.optional(Schema.Defect),
}) {}

export interface TunnelHandle {
  readonly localPort: number;
  readonly close: () => void;
}

export interface SshTunnelShape {
  /**
   * Create a local-to-remote port forwarding tunnel.
   *
   * Opens a local TCP listener on 127.0.0.1. Each incoming connection
   * is forwarded through the active SSH connection to remoteHost:remotePort.
   *
   * @param remoteHost - The host on the remote network to forward to (usually "127.0.0.1")
   * @param remotePort - The port on the remote host to forward to
   * @returns A handle with the allocated local port and a close function
   */
  readonly createTunnel: (
    remoteHost: string,
    remotePort: number,
  ) => Effect.Effect<TunnelHandle, SshTunnelError>;

  /**
   * Close all active tunnels.
   */
  readonly closeAll: Effect.Effect<void>;
}

export class SshTunnel extends ServiceMap.Service<SshTunnel, SshTunnelShape>()(
  "t3/remote/Services/SshTunnel",
) {}
