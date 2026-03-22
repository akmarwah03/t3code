/**
 * SshTunnelLive - Implementation of SshTunnel using net.createServer and ssh2 forwardOut.
 *
 * Creates local TCP servers that pipe connections through the SSH channel
 * to remote endpoints.
 */
import * as net from "node:net";
import { Effect, Layer, Ref } from "effect";

import { SshConnection } from "../Services/SshConnection";
import { SshTunnel, SshTunnelError, type SshTunnelShape, type TunnelHandle } from "../Services/SshTunnel";

export const SshTunnelLive = Layer.effect(
  SshTunnel,
  Effect.gen(function* () {
    const sshConnection = yield* SshConnection;
    const activeTunnels = yield* Ref.make<TunnelHandle[]>([]);

    const createTunnel: SshTunnelShape["createTunnel"] = (remoteHost, remotePort) =>
      Effect.gen(function* () {
        const client = yield* sshConnection.getClient;
        if (!client) {
          return yield* new SshTunnelError({
            operation: "createTunnel",
            message: "SSH client is not connected",
          });
        }

        return yield* Effect.async<TunnelHandle, SshTunnelError>((resume) => {
          const server = net.createServer((localSocket) => {
            client.forwardOut(
              "127.0.0.1",
              localSocket.localPort ?? 0,
              remoteHost,
              remotePort,
              (err, stream) => {
                if (err) {
                  localSocket.destroy();
                  return;
                }
                localSocket.pipe(stream);
                stream.pipe(localSocket);

                localSocket.on("error", () => stream.destroy());
                stream.on("error", () => localSocket.destroy());
                localSocket.on("close", () => stream.destroy());
                stream.on("close", () => localSocket.destroy());
              },
            );
          });

          // Bind to 127.0.0.1 with port 0 to get a random available port
          server.listen(0, "127.0.0.1", () => {
            const address = server.address();
            if (!address || typeof address === "string") {
              server.close();
              resume(
                Effect.fail(
                  new SshTunnelError({
                    operation: "createTunnel",
                    message: "Failed to determine tunnel local port",
                  }),
                ),
              );
              return;
            }

            const handle: TunnelHandle = {
              localPort: address.port,
              close: () => {
                server.close();
                // Remove from active tunnels
                void Effect.runPromise(
                  Ref.update(activeTunnels, (tunnels) =>
                    tunnels.filter((t) => t !== handle),
                  ),
                );
              },
            };

            void Effect.runPromise(
              Ref.update(activeTunnels, (tunnels) => [...tunnels, handle]),
            );

            resume(Effect.succeed(handle));
          });

          server.on("error", (err) => {
            resume(
              Effect.fail(
                new SshTunnelError({
                  operation: "createTunnel",
                  message: `Tunnel server error: ${err.message}`,
                }),
              ),
            );
          });
        });
      });

    const closeAll: SshTunnelShape["closeAll"] = Effect.gen(function* () {
      const tunnels = yield* Ref.get(activeTunnels);
      for (const tunnel of tunnels) {
        tunnel.close();
      }
      yield* Ref.set(activeTunnels, []);
    });

    return {
      createTunnel,
      closeAll,
    } satisfies SshTunnelShape;
  }),
);
