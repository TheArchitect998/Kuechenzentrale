import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useNavigate } from "react-router-dom";
import { request } from "../../api/recipes";

export interface Session {
  enabled: boolean;
  authenticated: boolean;
  role: "admin" | "household" | null;
  household_name?: string | null;
  expires_in?: number | null;
}

export const SESSION_CHANGE_KEY = "kuechenzentrale-session-change";

const signedOut: Session = {
  enabled: true,
  authenticated: false,
  role: null,
};

function announceSessionChange() {
  try {
    localStorage.setItem(SESSION_CHANGE_KEY, `${Date.now()}:${Math.random()}`);
  } catch {
    // Ohne Speicherzugriff greift die Prüfung beim Zurückkehren in den Tab.
  }
}

export function useSession() {
  const [session, setSession] = useState<Session | null>(null);
  const [deadline, setDeadline] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const current = useRef<Session | null>(null);
  // Verhindert, dass eine ältere Antwort eine gesperrte Ansicht wieder öffnet.
  const generation = useRef(0);
  const navigate = useNavigate();
  const navigateRef = useRef(navigate);
  useEffect(() => {
    navigateRef.current = navigate;
  }, [navigate]);

  const goHome = useCallback(() => {
    void navigateRef.current("/", { replace: true });
  }, []);

  const accept = useCallback((next: Session | null) => {
    generation.current += 1;
    current.current = next;
    setSession(next);
    setDeadline(
      next?.enabled && next.expires_in
        ? Date.now() + next.expires_in * 1000
        : null,
    );
  }, []);

  const load = useCallback(
    (signal?: AbortSignal): Promise<void> => {
      const started = ++generation.current;
      return request<Session>("/auth/session", { signal }).then(
        (next) => {
          if (started !== generation.current) return;
          accept(next);
          setError(null);
        },
        (cause: unknown) => {
          if (started !== generation.current || signal?.aborted) return;
          setError(
            cause instanceof Error
              ? cause.message
              : "Anmeldestatus konnte nicht geladen werden.",
          );
        },
      );
    },
    [accept],
  );

  // Entfernt alle Haushaltsdaten, bevor der Anmeldestatus neu geprüft wird.
  const reset = useCallback(() => {
    accept(null);
    setError(null);
    goHome();
    void load();
  }, [accept, goHome, load]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  useEffect(() => {
    function onAuthRequired() {
      if (current.current?.enabled && current.current.authenticated) reset();
    }
    function onStorage(event: StorageEvent) {
      if (
        event.key === SESSION_CHANGE_KEY &&
        current.current?.enabled !== false
      )
        reset();
    }
    // Die Seite darf nicht mit Haushaltsdaten im Zurück-Cache landen.
    function onPageHide(event: PageTransitionEvent) {
      if (event.persisted && current.current?.enabled) {
        flushSync(() => accept(null));
      }
    }
    function onPageShow(event: PageTransitionEvent) {
      if (event.persisted) {
        accept(null);
        void load();
      }
    }
    window.addEventListener("auth-required", onAuthRequired);
    window.addEventListener("storage", onStorage);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      window.removeEventListener("auth-required", onAuthRequired);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [accept, load, reset]);

  useEffect(() => {
    if (deadline === null) return;
    const expiresAt = deadline;
    const timer = window.setTimeout(reset, expiresAt - Date.now());

    async function revalidate() {
      if (document.visibilityState !== "visible") return;
      if (Date.now() >= expiresAt) {
        reset();
        return;
      }
      const started = generation.current;
      try {
        const next = await request<Session>("/auth/session");
        const previous = current.current;
        if (started !== generation.current || !previous) return;
        if (
          !next.authenticated ||
          next.role !== previous.role ||
          next.household_name !== previous.household_name
        )
          reset();
      } catch {
        // Vorübergehend nicht erreichbar: der Ablauf-Timer bleibt aktiv.
      }
    }
    function onVisibilityChange() {
      void revalidate();
    }
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [deadline, reset]);

  async function signIn(username: string, password: string) {
    await request("/auth/login", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    });
    announceSessionChange();
    goHome();
    await load();
  }

  function signedOutLocally() {
    goHome();
    accept(signedOut);
    announceSessionChange();
  }

  return { session, error, load, signIn, signedOutLocally };
}
