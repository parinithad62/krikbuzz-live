import { useState } from 'react';
import { postJson } from './api';
import type { User } from './api';

const STORAGE_KEY = 'krikbuzz_auth';

interface Session {
  token: string;
  user: User;
}

function loadSession(): Session | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}

// Login state, kept in localStorage so a refresh keeps you signed in.
export function useAuth() {
  const [session, setSession] = useState<Session | null>(loadSession);

  const save = (s: Session | null) => {
    setSession(s);
    try {
      if (s) localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
      else localStorage.removeItem(STORAGE_KEY);
    } catch {
      // storage blocked (private mode): stay signed in for this tab only
    }
  };

  return {
    token: session?.token ?? null,
    user: session?.user ?? null,
    login: async (email: string, password: string) =>
      save(await postJson<Session>('/api/auth/login', { email, password })),
    signup: async (name: string, email: string, password: string) =>
      save(await postJson<Session>('/api/auth/signup', { name, email, password })),
    logout: () => save(null),
  };
}
