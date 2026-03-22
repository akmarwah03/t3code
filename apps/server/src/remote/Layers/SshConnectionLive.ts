/**
 * SshConnectionLive - Implementation of SshConnection using the ssh2 package.
 *
 * Supports key-based, password, and SSH agent authentication.
 * Maintains a single SSH connection at a time with keepalive.
 */
import { Effect, Layer, Ref } from "effect";
import { Client as SshClient } from "ssh2";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import type { RemoteConnectionProfile, RemoteConnectionStatus } from "@t3tools/contracts";

import {
  SshConnection,
  SshConnectionError,
  type SshConnectionShape,
  type SshExecResult,
} from "../Services/SshConnection";

function expandTilde(p: string): string {
  if (p.startsWith("~")) {
    return path.join(os.homedir(), p.slice(1));
  }
  return p;
}

function resolveAuthConfig(profile: RemoteConnectionProfile): Record<string, unknown> {
  switch (profile.authMethod) {
    case "key": {
      const keyPath = expandTilde(profile.keyPath ?? "~/.ssh/id_rsa");
      try {
        const privateKey = fs.readFileSync(keyPath, "utf-8");
        return { privateKey };
      } catch {
        // Fall through — will fail at connect
        return { privateKey: "" };
      }
    }
    case "password":
      return { password: profile.password ?? "" };
    case "agent":
      return {
        agent: process.env.SSH_AUTH_SOCK ?? undefined,
      };
    default:
      return {};
  }
}

export const SshConnectionLive = Layer.effect(
  SshConnection,
  Effect.gen(function* () {
    const clientRef = yield* Ref.make<SshClient | null>(null);
    const statusRef = yield* Ref.make<RemoteConnectionStatus>("disconnected");

    const connect: SshConnectionShape["connect"] = (profile) =>
      Effect.async<void, SshConnectionError>((resume) => {
        const client = new SshClient();
        const authConfig = resolveAuthConfig(profile);

        client.on("ready", () => {
          void Effect.runPromise(
            Ref.set(clientRef, client).pipe(
              Effect.flatMap(() => Ref.set(statusRef, "connected" as const)),
            ),
          );
          resume(Effect.void);
        });

        client.on("error", (err) => {
          void Effect.runPromise(Ref.set(statusRef, "error" as const));
          resume(
            Effect.fail(
              new SshConnectionError({
                operation: "connect",
                message: `SSH connection error: ${err.message}`,
              }),
            ),
          );
        });

        client.on("close", () => {
          void Effect.runPromise(
            Ref.set(clientRef, null).pipe(
              Effect.flatMap(() => Ref.set(statusRef, "disconnected" as const)),
            ),
          );
        });

        void Effect.runPromise(Ref.set(statusRef, "connecting" as const));

        client.connect({
          host: profile.host,
          port: profile.port ?? 22,
          username: profile.username,
          keepaliveInterval: 15_000,
          keepaliveCountMax: 3,
          readyTimeout: 30_000,
          ...authConfig,
        });
      });

    const disconnect: SshConnectionShape["disconnect"] = Effect.gen(function* () {
      const client = yield* Ref.get(clientRef);
      if (client) {
        client.end();
        yield* Ref.set(clientRef, null);
        yield* Ref.set(statusRef, "disconnected" as const);
      }
    });

    const exec: SshConnectionShape["exec"] = (command) =>
      Effect.gen(function* () {
        const client = yield* Ref.get(clientRef);
        if (!client) {
          return yield* new SshConnectionError({
            operation: "exec",
            message: "Not connected to remote host",
          });
        }

        return yield* Effect.async<SshExecResult, SshConnectionError>((resume) => {
          client.exec(command, (err, stream) => {
            if (err) {
              resume(
                Effect.fail(
                  new SshConnectionError({
                    operation: "exec",
                    message: `SSH exec error: ${err.message}`,
                  }),
                ),
              );
              return;
            }

            let stdout = "";
            let stderr = "";

            stream.on("data", (data: Buffer) => {
              stdout += data.toString();
            });

            stream.stderr.on("data", (data: Buffer) => {
              stderr += data.toString();
            });

            stream.on("close", (code: number | null) => {
              resume(
                Effect.succeed({
                  stdout: stdout.trim(),
                  stderr: stderr.trim(),
                  exitCode: code ?? 0,
                }),
              );
            });
          });
        });
      });

    const getStatus: SshConnectionShape["getStatus"] = Ref.get(statusRef);

    const getClient: SshConnectionShape["getClient"] = Ref.get(clientRef);

    return {
      connect,
      disconnect,
      exec,
      getStatus,
      getClient,
    } satisfies SshConnectionShape;
  }),
);
