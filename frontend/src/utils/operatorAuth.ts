export interface OperatorAccount {
  name: string;
  email: string;
  password: string;
}

export interface OperatorSession {
  name: string;
  email: string;
  signedInAt: string;
}

export type ZoneModuleKey = "agriculture" | "atmosphere" | "ocean" | "energy";

export interface SavedDrawnZone {
  id: string;
  label: string;
  polygon: Array<[number, number]>;
  savedAt: string;
}

const ACCOUNTS_KEY = "astra_operator_accounts_v1";
const SESSION_KEY = "astra_operator_session_v1";
const ZONES_KEY = "astra_operator_zones_v1";

export const DEFAULT_OPERATOR_EMAIL = "commander@astra-ai.org";
export const DEFAULT_OPERATOR_PASS = "Astra@2026";
export const DEFAULT_OPERATOR_NAME = "ASTRA Commander";

function ensureSeededAccounts(): OperatorAccount[] {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    const list: OperatorAccount[] = raw ? JSON.parse(raw) : [];
    const hasDefault = list.some(
      (a) => a.email.toLowerCase() === DEFAULT_OPERATOR_EMAIL.toLowerCase()
    );
    if (!hasDefault) {
      list.unshift({
        name: DEFAULT_OPERATOR_NAME,
        email: DEFAULT_OPERATOR_EMAIL,
        password: DEFAULT_OPERATOR_PASS,
      });
      localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(list));
    }
    return list;
  } catch {
    return [
      {
        name: DEFAULT_OPERATOR_NAME,
        email: DEFAULT_OPERATOR_EMAIL,
        password: DEFAULT_OPERATOR_PASS,
      },
    ];
  }
}

export function getActiveOperator(): OperatorSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.name && parsed?.email) return parsed as OperatorSession;
    return null;
  } catch {
    return null;
  }
}

function persistSession(session: OperatorSession): void {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  localStorage.setItem("astra_user", session.name);
  window.dispatchEvent(new CustomEvent("astra-auth-changed", { detail: session }));
}

export function signInOperator(
  emailInput: string,
  passwordInput: string
): { ok: true; session: OperatorSession } | { ok: false; error: string } {
  const email = emailInput.trim().toLowerCase();
  const password = passwordInput;
  if (!email || !email.includes("@")) {
    return { ok: false, error: "Please enter a valid operator email address." };
  }
  if (!password) {
    return { ok: false, error: "Please enter your operator password." };
  }

  const accounts = ensureSeededAccounts();
  const match = accounts.find((a) => a.email.toLowerCase() === email);
  if (!match) {
    return {
      ok: false,
      error: "No operator account found for this email. Switch to 'Create Operator Account' to register.",
    };
  }
  if (match.password !== password) {
    return { ok: false, error: "Incorrect password for this operator account." };
  }

  const session: OperatorSession = {
    name: match.name,
    email: match.email,
    signedInAt: new Date().toISOString(),
  };
  persistSession(session);
  return { ok: true, session };
}

export function createOperatorAccount(
  nameInput: string,
  emailInput: string,
  passwordInput: string
): { ok: true; session: OperatorSession } | { ok: false; error: string } {
  const name = nameInput.trim();
  const email = emailInput.trim().toLowerCase();
  const password = passwordInput;

  if (name.length < 2) {
    return { ok: false, error: "Operator name must be at least 2 characters." };
  }
  if (!email || !email.includes("@")) {
    return { ok: false, error: "Please enter a valid email address." };
  }
  if (password.length < 6) {
    return { ok: false, error: "Password must be at least 6 characters." };
  }

  const accounts = ensureSeededAccounts();
  if (accounts.some((a) => a.email.toLowerCase() === email)) {
    return {
      ok: false,
      error: "An operator account with this email already exists. Switch to Sign In.",
    };
  }

  const next = [...accounts, { name, email, password }];
  localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(next));

  const session: OperatorSession = {
    name,
    email,
    signedInAt: new Date().toISOString(),
  };
  persistSession(session);
  return { ok: true, session };
}

export function signOutOperator(): void {
  localStorage.removeItem(SESSION_KEY);
  localStorage.removeItem("astra_user");
  localStorage.removeItem("astra_token");
  window.dispatchEvent(new CustomEvent("astra-auth-changed", { detail: null }));
}

export function openAuthModal(reason?: string): void {
  window.dispatchEvent(new CustomEvent("astra-open-auth-modal", { detail: { reason } }));
}

function readAllZones(): Record<string, SavedDrawnZone[]> {
  try {
    const raw = localStorage.getItem(ZONES_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function getSavedZones(module: ZoneModuleKey): SavedDrawnZone[] {
  const op = getActiveOperator();
  if (!op) return [];
  const all = readAllZones();
  return all[`${op.email.toLowerCase()}::${module}`] || [];
}

export function saveDrawnZone(
  module: ZoneModuleKey,
  label: string,
  polygon: Array<[number, number]>
): SavedDrawnZone[] {
  const op = getActiveOperator();
  if (!op) return [];
  const key = `${op.email.toLowerCase()}::${module}`;
  const all = readAllZones();
  const existing = all[key] || [];
  const entry: SavedDrawnZone = {
    id: `${Date.now()}`,
    label: label.trim() || `${module.toUpperCase()} Zone`,
    polygon,
    savedAt: new Date().toLocaleTimeString(),
  };
  const updated = [entry, ...existing].slice(0, 6);
  all[key] = updated;
  localStorage.setItem(ZONES_KEY, JSON.stringify(all));
  return updated;
}

export function deleteSavedZone(module: ZoneModuleKey, id: string): SavedDrawnZone[] {
  const op = getActiveOperator();
  if (!op) return [];
  const key = `${op.email.toLowerCase()}::${module}`;
  const all = readAllZones();
  const updated = (all[key] || []).filter((z) => z.id !== id);
  all[key] = updated;
  localStorage.setItem(ZONES_KEY, JSON.stringify(all));
  return updated;
}
