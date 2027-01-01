// Everything Heyvin keeps about you is in this browser's localStorage. There is no account
// server and no copy anywhere else. It is not encrypted: somebody who can open the
// developer tools in this browser can read it. The password only locks the screen.
import type { UserProfile } from "../types";

/** The city that goes with a country, for the sample texts. */
export function locationFor(country: UserProfile["based_in"]): UserProfile["location"] {
  return country === "Nigeria" ? "Lagos" : country === "India" ? "Delhi" : country;
}

// Check if user is logged in
export function getActiveUser(): UserProfile | null {
  const userStr = localStorage.getItem("heyvin_current_user");
  if (!userStr) return null;
  try {
    return JSON.parse(userStr);
  } catch {
    return null;
  }
}

// User-specific data keying
function getStorageKey(user_id: string, table: string) {
  return `heyvin_${user_id}_table_${table}`;
}

// ---------------------------------------------------------------------------
// Passwords
// ---------------------------------------------------------------------------

const passwordKey = (uid: string) => `heyvin_password_${uid}`;
const toHex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
const fromHex = (hex: string) => Uint8Array.from(hex.match(/../g) ?? [], (pair) => parseInt(pair, 16));

// Slow on purpose, so that guessing many passwords takes long.
async function hashPassword(password: string, salt: Uint8Array): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations: 600_000 }, key, 256);
  return toHex(new Uint8Array(bits));
}

export async function setPassword(uid: string, password: string): Promise<void> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  localStorage.setItem(passwordKey(uid), JSON.stringify({ salt: toHex(salt), hash: await hashPassword(password, salt) }));
}

/** "none": an account from before passwords were checked. */
export async function checkPassword(uid: string, password: string): Promise<"right" | "wrong" | "none"> {
  const saved = localStorage.getItem(passwordKey(uid));
  if (!saved) return "none";
  const { salt, hash } = JSON.parse(saved);
  return (await hashPassword(password, fromHex(salt))) === hash ? "right" : "wrong";
}

/** The sample account (see sample.ts). It is never in the list of accounts to sign in to. */
export const DEMO_UID = "demo";

// ---------------------------------------------------------------------------
// Tables in localStorage
// ---------------------------------------------------------------------------

export const db = {
  get: <T>(user_id: string, table: string): T[] => {
    const dataStr = localStorage.getItem(getStorageKey(user_id, table));
    if (!dataStr) return [];
    try {
      return JSON.parse(dataStr);
    } catch {
      return [];
    }
  },

  save: <T>(user_id: string, table: string, items: T[]) => {
    localStorage.setItem(getStorageKey(user_id, table), JSON.stringify(items));
    window.dispatchEvent(new Event('heyvin_db_update')); // the views listen for this
  },

  // Insert or update one record
  upsert: <T extends { id: string; user_id: string }>(user_id: string, table: string, item: T) => {
    const list = db.get<T>(user_id, table);
    const idx = list.findIndex(i => i.id === item.id);
    if (idx >= 0) {
      list[idx] = item;
    } else {
      list.push(item);
    }
    db.save(user_id, table, list);
    return item;
  },

  delete: <T extends { id: string }>(user_id: string, table: string, id: string) => {
    db.save(user_id, table, db.get<T>(user_id, table).filter(item => item.id !== id));
  },

  /** Removes everything about one person from this browser. */
  clearUserData: (user_id: string) => {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(`heyvin_${user_id}_`) || key.endsWith(`_${user_id}`)) localStorage.removeItem(key);
    }
    localStorage.setItem("heyvin_all_registered_users", JSON.stringify(db.getAllUsers().filter(u => u.uid !== user_id)));
  },

  getAllUsers: (): UserProfile[] => {
    const listStr = localStorage.getItem("heyvin_all_registered_users");
    if (!listStr) return [];
    try {
      return JSON.parse(listStr);
    } catch {
      return [];
    }
  },

  createUser: (user: UserProfile) => {
    db.updateUserProfile(user);
  },

  updateUserProfile: (user: UserProfile) => {
    localStorage.setItem("heyvin_current_user", JSON.stringify(user));
    if (user.uid === DEMO_UID) return; // the demo is not an account to sign in to

    const allUsers = db.getAllUsers();
    const idx = allUsers.findIndex(u => u.uid === user.uid);
    if (idx >= 0) {
      allUsers[idx] = user;
    } else {
      allUsers.push(user);
    }
    localStorage.setItem("heyvin_all_registered_users", JSON.stringify(allUsers));
  }
};
