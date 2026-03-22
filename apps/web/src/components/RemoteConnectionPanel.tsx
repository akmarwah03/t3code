/**
 * RemoteConnectionPanel
 *
 * UI panel for managing remote SSH workspace connections.
 * Shows connection profiles, allows CRUD operations, and displays connection status.
 */
import { useCallback, useEffect, useState } from "react";
import {
  MonitorIcon,
  PlusIcon,
  PlugIcon,
  UnplugIcon,
  TrashIcon,
  EditIcon,
  XIcon,
  Loader2Icon,
  CheckCircle2Icon,
  AlertCircleIcon,
  ServerIcon,
} from "lucide-react";
import type { RemoteConnectionProfile, RemoteAuthMethod } from "@t3tools/contracts";
import { initRemoteStoreSubscription, useRemoteStore } from "../remoteStore";
import { Button } from "./ui/button";

// Generate a simple unique ID for new profiles
function generateProfileId(): string {
  return `remote-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

interface ProfileFormState {
  name: string;
  host: string;
  port: string;
  username: string;
  authMethod: RemoteAuthMethod;
  keyPath: string;
  password: string;
  remoteT3Port: string;
}

const DEFAULT_FORM: ProfileFormState = {
  name: "",
  host: "",
  port: "22",
  username: "",
  authMethod: "key",
  keyPath: "~/.ssh/id_rsa",
  password: "",
  remoteT3Port: "3773",
};

function StatusBadge({ status }: { status: string }) {
  switch (status) {
    case "connected":
      return (
        <span className="inline-flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400">
          <CheckCircle2Icon className="size-3" />
          Connected
        </span>
      );
    case "connecting":
      return (
        <span className="inline-flex items-center gap-1 text-xs text-amber-600 dark:text-amber-400">
          <Loader2Icon className="size-3 animate-spin" />
          Connecting...
        </span>
      );
    case "error":
      return (
        <span className="inline-flex items-center gap-1 text-xs text-red-600 dark:text-red-400">
          <AlertCircleIcon className="size-3" />
          Error
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
          <UnplugIcon className="size-3" />
          Disconnected
        </span>
      );
  }
}

function ProfileForm({
  initialValues,
  onSubmit,
  onCancel,
}: {
  initialValues?: ProfileFormState;
  onSubmit: (profile: RemoteConnectionProfile) => void;
  onCancel: () => void;
}) {
  const [form, setForm] = useState<ProfileFormState>(initialValues ?? DEFAULT_FORM);

  const handleSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const profile: RemoteConnectionProfile = {
        id: generateProfileId(),
        name: form.name || `${form.username}@${form.host}`,
        host: form.host,
        port: parseInt(form.port, 10) || 22,
        username: form.username,
        authMethod: form.authMethod,
        ...(form.authMethod === "key" ? { keyPath: form.keyPath } : {}),
        ...(form.authMethod === "password" ? { password: form.password } : {}),
        remoteT3Port: parseInt(form.remoteT3Port, 10) || 3773,
      };
      onSubmit(profile);
    },
    [form, onSubmit],
  );

  const inputClassName =
    "w-full rounded-md border border-border bg-background px-2.5 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring";
  const labelClassName = "block text-xs font-medium text-muted-foreground mb-1";

  return (
    <form onSubmit={handleSubmit} className="space-y-3 p-3">
      <div>
        <label className={labelClassName}>Name (optional)</label>
        <input
          className={inputClassName}
          placeholder="My Server"
          value={form.name}
          onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
        />
      </div>
      <div className="grid grid-cols-3 gap-2">
        <div className="col-span-2">
          <label className={labelClassName}>Host</label>
          <input
            className={inputClassName}
            placeholder="192.168.1.100"
            value={form.host}
            onChange={(e) => setForm((f) => ({ ...f, host: e.target.value }))}
            required
          />
        </div>
        <div>
          <label className={labelClassName}>SSH Port</label>
          <input
            className={inputClassName}
            placeholder="22"
            type="number"
            value={form.port}
            onChange={(e) => setForm((f) => ({ ...f, port: e.target.value }))}
          />
        </div>
      </div>
      <div>
        <label className={labelClassName}>Username</label>
        <input
          className={inputClassName}
          placeholder="root"
          value={form.username}
          onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))}
          required
        />
      </div>
      <div>
        <label className={labelClassName}>Auth Method</label>
        <select
          className={inputClassName}
          value={form.authMethod}
          onChange={(e) =>
            setForm((f) => ({ ...f, authMethod: e.target.value as RemoteAuthMethod }))
          }
        >
          <option value="key">SSH Key</option>
          <option value="agent">SSH Agent</option>
          <option value="password">Password</option>
        </select>
      </div>
      {form.authMethod === "key" && (
        <div>
          <label className={labelClassName}>Key Path</label>
          <input
            className={inputClassName}
            placeholder="~/.ssh/id_rsa"
            value={form.keyPath}
            onChange={(e) => setForm((f) => ({ ...f, keyPath: e.target.value }))}
          />
        </div>
      )}
      {form.authMethod === "password" && (
        <div>
          <label className={labelClassName}>Password</label>
          <input
            className={inputClassName}
            type="password"
            placeholder="Password"
            value={form.password}
            onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
          />
        </div>
      )}
      <div>
        <label className={labelClassName}>Remote T3 Code Port</label>
        <input
          className={inputClassName}
          placeholder="3773"
          type="number"
          value={form.remoteT3Port}
          onChange={(e) => setForm((f) => ({ ...f, remoteT3Port: e.target.value }))}
        />
      </div>
      <div className="flex items-center gap-2 pt-1">
        <Button type="submit" className="flex-1 text-xs">
          Save
        </Button>
        <Button type="button" variant="outline" className="text-xs" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

export default function RemoteConnectionPanel() {
  const {
    profiles,
    status,
    activeProfileId,
    activeHostName,
    error,
    isPanelOpen,
    closePanel,
    loadProfiles,
    saveProfile,
    removeProfile,
    connect,
    disconnect,
  } = useRemoteStore();

  const [showForm, setShowForm] = useState(false);
  const [editingProfile, setEditingProfile] = useState<RemoteConnectionProfile | null>(null);

  // Initialize subscription on mount
  useEffect(() => {
    const unsub = initRemoteStoreSubscription();
    return unsub;
  }, []);

  // Load profiles when panel opens
  useEffect(() => {
    if (isPanelOpen) {
      void loadProfiles();
    }
  }, [isPanelOpen, loadProfiles]);

  const handleSaveProfile = useCallback(
    async (profile: RemoteConnectionProfile) => {
      await saveProfile(profile);
      setShowForm(false);
      setEditingProfile(null);
    },
    [saveProfile],
  );

  const handleEdit = useCallback((profile: RemoteConnectionProfile) => {
    setEditingProfile(profile);
    setShowForm(true);
  }, []);

  if (!isPanelOpen) return null;

  return (
    <div className="absolute inset-0 z-40 flex flex-col bg-background">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-border px-3 py-2">
        <div className="flex items-center gap-2">
          <ServerIcon className="size-4 text-muted-foreground" />
          <span className="text-sm font-medium">Remote SSH</span>
        </div>
        <button
          className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
          onClick={closePanel}
        >
          <XIcon className="size-4" />
        </button>
      </div>

      {/* Status bar */}
      <div className="flex items-center justify-between border-b border-border px-3 py-2">
        <StatusBadge status={status} />
        {status === "connected" && activeHostName && (
          <span className="text-xs text-muted-foreground">{activeHostName}</span>
        )}
        {status === "connected" && (
          <Button
            variant="outline"
            size="sm"
            className="h-6 gap-1 px-2 text-xs"
            onClick={() => void disconnect()}
          >
            <UnplugIcon className="size-3" />
            Disconnect
          </Button>
        )}
      </div>

      {/* Error display */}
      {error && (
        <div className="border-b border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-800 dark:bg-red-950/30 dark:text-red-400">
          {error}
        </div>
      )}

      {/* Content */}
      <div className="flex-1 overflow-y-auto">
        {showForm ? (
          <ProfileForm
            initialValues={
              editingProfile
                ? {
                    name: editingProfile.name,
                    host: editingProfile.host,
                    port: String(editingProfile.port ?? 22),
                    username: editingProfile.username,
                    authMethod: editingProfile.authMethod,
                    keyPath: editingProfile.keyPath ?? "~/.ssh/id_rsa",
                    password: editingProfile.password ?? "",
                    remoteT3Port: String(editingProfile.remoteT3Port ?? 3773),
                  }
                : undefined
            }
            onSubmit={handleSaveProfile}
            onCancel={() => {
              setShowForm(false);
              setEditingProfile(null);
            }}
          />
        ) : (
          <div className="p-2">
            {/* Add new button */}
            <button
              className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-xs text-muted-foreground hover:bg-accent hover:text-foreground"
              onClick={() => {
                setEditingProfile(null);
                setShowForm(true);
              }}
            >
              <PlusIcon className="size-3.5" />
              Add Connection
            </button>

            {/* Profile list */}
            {profiles.length === 0 && (
              <div className="px-2 py-6 text-center text-xs text-muted-foreground">
                No remote connections configured.
                <br />
                Add one to get started.
              </div>
            )}
            {profiles.map((profile) => {
              const isActive = activeProfileId === profile.id && status === "connected";
              const isConnecting =
                activeProfileId === profile.id && status === "connecting";

              return (
                <div
                  key={profile.id}
                  className={`group flex items-center gap-2 rounded-md px-2 py-2 text-xs ${
                    isActive
                      ? "bg-emerald-50 dark:bg-emerald-950/20"
                      : "hover:bg-accent"
                  }`}
                >
                  <MonitorIcon
                    className={`size-3.5 shrink-0 ${
                      isActive
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-muted-foreground"
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{profile.name}</div>
                    <div className="truncate text-muted-foreground">
                      {profile.username}@{profile.host}
                      {profile.port !== 22 ? `:${profile.port}` : ""}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1 opacity-0 group-hover:opacity-100">
                    {!isActive && !isConnecting && (
                      <button
                        className="rounded p-1 text-muted-foreground hover:bg-background hover:text-foreground"
                        title="Connect"
                        onClick={() => void connect(profile.id)}
                      >
                        <PlugIcon className="size-3.5" />
                      </button>
                    )}
                    <button
                      className="rounded p-1 text-muted-foreground hover:bg-background hover:text-foreground"
                      title="Edit"
                      onClick={() => handleEdit(profile)}
                    >
                      <EditIcon className="size-3.5" />
                    </button>
                    <button
                      className="rounded p-1 text-muted-foreground hover:bg-background hover:text-red-600"
                      title="Remove"
                      onClick={() => void removeProfile(profile.id)}
                    >
                      <TrashIcon className="size-3.5" />
                    </button>
                  </div>
                  {isConnecting && (
                    <Loader2Icon className="size-3.5 shrink-0 animate-spin text-amber-500" />
                  )}
                  {isActive && (
                    <CheckCircle2Icon className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Footer hint */}
      <div className="border-t border-border px-3 py-2 text-[10px] text-muted-foreground">
        Remote T3 Code server must be running on the target machine.
      </div>
    </div>
  );
}
