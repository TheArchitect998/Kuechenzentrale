import { useCallback, useEffect, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { apiErrorFromResponse, request } from "../../api/recipes";
import { useSession } from "./useSession";

interface Household {
  id: number;
  name: string;
  username: string | null;
}

async function logout(): Promise<void> {
  const response = await fetch("/api/auth/logout", {
    method: "POST",
    headers: { "X-Rezeptplaner": "1" },
  });
  if (!response.ok)
    throw await apiErrorFromResponse(response, "Abmeldung fehlgeschlagen.");
}

function CredentialsForm({
  submit,
  label,
  nameRequired = false,
}: {
  submit: (username: string, password: string, name: string) => Promise<void>;
  label: string;
  nameRequired?: boolean;
}) {
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await submit(username, password, name);
      setName("");
      setUsername("");
      setPassword("");
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Aktion fehlgeschlagen.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      className="form-section"
      method="post"
      onSubmit={(event) => void onSubmit(event)}
    >
      {nameRequired && (
        <label className="form-field">
          Haushaltsname
          <input
            name="name"
            required
            maxLength={100}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
      )}
      <label className="form-field">
        Benutzername
        <input
          name="username"
          required
          maxLength={100}
          autoComplete="username"
          value={username}
          onChange={(event) => setUsername(event.target.value)}
        />
      </label>
      <label className="form-field">
        Passwort
        <input
          name="password"
          required
          type="password"
          maxLength={256}
          autoComplete={
            label === "Anmelden" ? "current-password" : "new-password"
          }
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
      </label>
      {error && (
        <p className="form-message form-message-error" role="alert">
          {error}
        </p>
      )}
      <button className="button button-primary" disabled={busy} type="submit">
        {label}
      </button>
    </form>
  );
}

function AdminPage({ onLogout }: { onLogout: () => Promise<void> }) {
  const [households, setHouseholds] = useState<Household[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setHouseholds(await request<Household[]>("/auth/households"));
      setError(null);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Haushalte konnten nicht geladen werden.",
      );
    }
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    request<Household[]>("/auth/households", { signal: controller.signal })
      .then(setHouseholds)
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setError(
            cause instanceof Error
              ? cause.message
              : "Haushalte konnten nicht geladen werden.",
          );
        }
      });
    return () => controller.abort();
  }, []);

  async function create(username: string, password: string, name: string) {
    await request("/auth/households", {
      method: "POST",
      body: JSON.stringify({ username, password, name }),
    });
    setMessage("Haushalt angelegt.");
    await load();
  }
  async function changeAccount(username: string, password: string) {
    if (selected === null) return;
    await request(`/auth/households/${selected}/account`, {
      method: "PUT",
      body: JSON.stringify({ username, password }),
    });
    setMessage(
      "Haushaltszugang gespeichert; bestehende Sitzungen wurden abgemeldet.",
    );
    setSelected(null);
    await load();
  }
  return (
    <main className="auth-page">
      <header className="auth-page-header">
        <h1>Haushalte verwalten</h1>
        <button
          className="button button-secondary"
          type="button"
          onClick={() =>
            void onLogout().catch((cause: unknown) =>
              setError(
                cause instanceof Error
                  ? cause.message
                  : "Abmeldung fehlgeschlagen.",
              ),
            )
          }
        >
          Abmelden
        </button>
      </header>
      {error && (
        <p className="form-message form-message-error" role="alert">
          {error}
        </p>
      )}
      {message && <p role="status">{message}</p>}
      <ul>
        {households.map((household) => (
          <li key={household.id}>
            {household.name} — {household.username ?? "noch kein Zugang"}{" "}
            <button
              type="button"
              className="text-button"
              onClick={() => setSelected(household.id)}
            >
              Zugang einrichten oder ändern
            </button>
          </li>
        ))}
      </ul>
      {selected !== null && (
        <section>
          <h2>
            Zugang für {households.find((item) => item.id === selected)?.name}
          </h2>
          <CredentialsForm submit={changeAccount} label="Zugang speichern" />
        </section>
      )}
      <section>
        <h2>Neuen Haushalt anlegen</h2>
        <CredentialsForm
          submit={create}
          label="Haushalt anlegen"
          nameRequired
        />
      </section>
      <p>Passwörter müssen mindestens 12 Zeichen lang sein.</p>
    </main>
  );
}

export default function SessionGate({
  children,
}: {
  children: (
    accountControls: ReactNode,
    householdName: string | null,
  ) => ReactNode;
}) {
  const { session, error, load, signIn, signedOutLocally } = useSession();
  const [logoutError, setLogoutError] = useState<string | null>(null);

  async function onLogout() {
    setLogoutError(null);
    await logout();
    signedOutLocally();
  }
  if (error || logoutError)
    return (
      <main className="auth-page">
        <p role="alert">{error ?? logoutError}</p>
        <button
          type="button"
          onClick={() => {
            setLogoutError(null);
            void load();
          }}
        >
          Erneut versuchen
        </button>
      </main>
    );
  if (!session)
    return <p className="empty-state">Anmeldestatus wird geladen …</p>;
  if (session.enabled && !session.authenticated)
    return (
      <main className="auth-page">
        <h1>Rezeptplaner: Anmeldung</h1>
        <CredentialsForm label="Anmelden" submit={signIn} />
      </main>
    );
  if (session.enabled && session.role === "admin")
    return <AdminPage onLogout={onLogout} />;
  const householdName = session.enabled
    ? (session.household_name ?? null)
    : null;
  return children(
    session.enabled ? (
      <div className="account">
        {householdName && (
          <span className="household-name" title={householdName}>
            {householdName}
          </span>
        )}
        <button
          type="button"
          className="text-button"
          onClick={() =>
            void onLogout().catch((cause: unknown) =>
              setLogoutError(
                cause instanceof Error
                  ? cause.message
                  : "Abmeldung fehlgeschlagen.",
              ),
            )
          }
        >
          Abmelden
        </button>
      </div>
    ) : null,
    householdName,
  );
}
