/**
 * RemoteConnectionManagerLive - Implementation of RemoteConnectionManager.
 *
 * Orchestrates the full remote connection lifecycle:
 * 1. Load profile from in-memory store
 * 2. Establish SSH connection
 * 3. Create SSH tunnel to the remote T3 Code server
 * 4. Track status and provide it to the frontend
 *
 * Profiles are stored in a JSON file at ~/.t3/userdata/remote-profiles.json
 * to avoid needing SQLite schema changes for the initial implementation.
 */
import { Effect, Layer, Ref } from "effect";
import * as fs from "node:fs";
import * as path from "node:path";
import * as os from "node:os";
import type { RemoteConnectionProfile, RemoteStatusPayload } from "@t3tools/contracts";

import { SshConnection, SshConnectionError } from "../Services/SshConnection";
import { SshTunnel, SshTunnelError } from "../Services/SshTunnel";
import {
  RemoteConnectionManager,
  RemoteConnectionManagerError,
  type RemoteConnectionManagerShape,
} from "../Services/RemoteConnectionManager";

const PROFILES_DIR = path.join(os.homedir(), ".t3", "userdata");
const PROFILES_FILE = path.join(PROFILES_DIR, "remote-profiles.json");

function loadProfilesFromDisk(): RemoteConnectionProfile[] {
  try {
    const data = fs.readFileSync(PROFILES_FILE, "utf-8");
    return JSON.parse(data) as RemoteConnectionProfile[];
  } catch {
    return [];
  }
}

function saveProfilesToDisk(profiles: RemoteConnectionProfile[]): void {
  try {
    fs.mkdirSync(PROFILES_DIR, { recursive: true });
    fs.writeFileSync(PROFILES_FILE, JSON.stringify(profiles, null, 2), "utf-8");
  } catch {
    // Swallow write errors silently
  }
}

export const RemoteConnectionManagerLive = Layer.effect(
  RemoteConnectionManager,
  Effect.gen(function* () {
    const sshConnection = yield* SshConnection;
    const sshTunnel = yield* SshTunnel;

    const profilesRef = yield* Ref.make<RemoteConnectionProfile[]>(loadProfilesFromDisk());
    const activeProfileRef = yield* Ref.make<RemoteConnectionProfile | null>(null);
    const tunnelPortRef = yield* Ref.make<number | null>(null);
    const errorRef = yield* Ref.make<string | null>(null);

    const connect: RemoteConnectionManagerShape["connect"] = (profileId) =>
      Effect.gen(function* () {
        const profiles = yield* Ref.get(profilesRef);
        const profile = profiles.find((p) => p.id === profileId);
        if (!profile) {
          return yield* new RemoteConnectionManagerError({
            operation: "connect",
            message: `Profile not found: ${profileId}`,
          });
        }

        // Disconnect existing connection if any
        const currentProfile = yield* Ref.get(activeProfileRef);
        if (currentProfile) {
          yield* sshTunnel.closeAll;
          yield* sshConnection.disconnect.pipe(Effect.catchAll(() => Effect.void));
          yield* Ref.set(activeProfileRef, null);
          yield* Ref.set(tunnelPortRef, null);
        }

        yield* Ref.set(errorRef, null);

        // Connect via SSH
        yield* sshConnection.connect(profile).pipe(
          Effect.mapError(
            (err) =>
              new RemoteConnectionManagerError({
                operation: "connect",
                message: err instanceof SshConnectionError ? err.message : String(err),
              }),
          ),
        );

        // Create tunnel to the remote T3 Code server
        const remotePort = profile.remoteT3Port ?? 3773;
        const tunnel = yield* sshTunnel.createTunnel("127.0.0.1", remotePort).pipe(
          Effect.mapError(
            (err) =>
              new RemoteConnectionManagerError({
                operation: "createTunnel",
                message: err instanceof SshTunnelError ? err.message : String(err),
              }),
          ),
        );

        yield* Ref.set(activeProfileRef, profile);
        yield* Ref.set(tunnelPortRef, tunnel.localPort);
      }).pipe(
        Effect.catchAll((err) =>
          Effect.gen(function* () {
            yield* Ref.set(
              errorRef,
              err instanceof RemoteConnectionManagerError ? err.message : String(err),
            );
            // Clean up on failure
            yield* sshTunnel.closeAll.pipe(Effect.catchAll(() => Effect.void));
            yield* sshConnection.disconnect.pipe(Effect.catchAll(() => Effect.void));
            yield* Ref.set(activeProfileRef, null);
            yield* Ref.set(tunnelPortRef, null);
            return yield* err;
          }),
        ),
      );

    const disconnect: RemoteConnectionManagerShape["disconnect"] = Effect.gen(function* () {
      yield* sshTunnel.closeAll.pipe(Effect.catchAll(() => Effect.void));
      yield* sshConnection.disconnect.pipe(
        Effect.mapError(
          (err) =>
            new RemoteConnectionManagerError({
              operation: "disconnect",
              message: err instanceof SshConnectionError ? err.message : String(err),
            }),
        ),
      );
      yield* Ref.set(activeProfileRef, null);
      yield* Ref.set(tunnelPortRef, null);
      yield* Ref.set(errorRef, null);
    });

    const getStatus: RemoteConnectionManagerShape["getStatus"] = Effect.gen(function* () {
      const status = yield* sshConnection.getStatus;
      const activeProfile = yield* Ref.get(activeProfileRef);
      const tunnelPort = yield* Ref.get(tunnelPortRef);
      const error = yield* Ref.get(errorRef);

      const payload: RemoteStatusPayload = {
        status,
        ...(activeProfile ? { profileId: activeProfile.id } : {}),
        ...(activeProfile ? { profileName: activeProfile.name } : {}),
        ...(activeProfile ? { host: activeProfile.host } : {}),
        ...(error ? { error } : {}),
        ...(tunnelPort ? { tunnelLocalPort: tunnelPort } : {}),
      };
      return payload;
    });

    const listProfiles: RemoteConnectionManagerShape["listProfiles"] = Effect.gen(function* () {
      return yield* Ref.get(profilesRef);
    });

    const saveProfile: RemoteConnectionManagerShape["saveProfile"] = (profile) =>
      Effect.gen(function* () {
        yield* Ref.update(profilesRef, (profiles) => {
          const idx = profiles.findIndex((p) => p.id === profile.id);
          if (idx >= 0) {
            const updated = [...profiles];
            updated[idx] = profile;
            return updated;
          }
          return [...profiles, profile];
        });
        const profiles = yield* Ref.get(profilesRef);
        saveProfilesToDisk(profiles);
      });

    const removeProfile: RemoteConnectionManagerShape["removeProfile"] = (profileId) =>
      Effect.gen(function* () {
        // If removing the active profile, disconnect first
        const activeProfile = yield* Ref.get(activeProfileRef);
        if (activeProfile?.id === profileId) {
          yield* disconnect.pipe(Effect.catchAll(() => Effect.void));
        }

        yield* Ref.update(profilesRef, (profiles) => profiles.filter((p) => p.id !== profileId));
        const profiles = yield* Ref.get(profilesRef);
        saveProfilesToDisk(profiles);
      });

    return {
      connect,
      disconnect,
      getStatus,
      listProfiles,
      saveProfile,
      removeProfile,
    } satisfies RemoteConnectionManagerShape;
  }),
);
