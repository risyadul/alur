/**
 * Manajemen identitas kolaborator lokal (Client ID, Nama, Warna).
 * Disimpan di localStorage agar tetap konsisten dalam sesi peramban.
 */

export interface CollaboratorProfile {
  clientId: string;
  name: string;
  color: string;
}

export const COLLABORATOR_COLORS = [
  "#2A6A55", // Forest Sage (Alur Green)
  "#D97706", // Warm Amber
  "#2563EB", // Slate Blue
  "#E11D48", // Rose Red
  "#4F46E5", // Warm Indigo
  "#0D9488", // Ocean Teal
  "#9333EA", // Royal Purple
];

const DEFAULT_NAMES = [
  "Penjelajah",
  "Perencana",
  "Arsitek",
  "Penyusun",
  "Pemikir",
  "Pemandu",
  "Perintis",
];

const KEY_CLIENT_ID = "alur:collab_client_id";
const KEY_NAME = "alur:collab_name";
const KEY_COLOR = "alur:collab_color";

function getRandomElement<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function getOrCreateCollaboratorProfile(): CollaboratorProfile {
  if (typeof window === "undefined") {
    return {
      clientId: "server",
      name: "Anonim",
      color: COLLABORATOR_COLORS[0],
    };
  }

  try {
    let clientId = window.localStorage.getItem(KEY_CLIENT_ID);
    if (!clientId) {
      clientId = Math.random().toString(36).slice(2, 11);
      window.localStorage.setItem(KEY_CLIENT_ID, clientId);
    }

    let name = window.localStorage.getItem(KEY_NAME);
    if (!name) {
      const randomSuffix = Math.floor(10 + Math.random() * 90);
      name = `${getRandomElement(DEFAULT_NAMES)} ${randomSuffix}`;
      window.localStorage.setItem(KEY_NAME, name);
    }

    let color = window.localStorage.getItem(KEY_COLOR);
    if (!color || !COLLABORATOR_COLORS.includes(color)) {
      color = getRandomElement(COLLABORATOR_COLORS);
      window.localStorage.setItem(KEY_COLOR, color);
    }

    return { clientId, name, color };
  } catch {
    return {
      clientId: "temp-" + Math.random().toString(36).slice(2, 8),
      name: "Tamu",
      color: COLLABORATOR_COLORS[0],
    };
  }
}

export function saveCollaboratorProfile(name: string, color?: string): CollaboratorProfile {
  const current = getOrCreateCollaboratorProfile();
  const trimmedName = name.trim() || current.name;
  const nextColor = color || current.color;

  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(KEY_NAME, trimmedName);
      if (color) window.localStorage.setItem(KEY_COLOR, nextColor);
    } catch {
      // Storage unavailable
    }
  }

  return {
    clientId: current.clientId,
    name: trimmedName,
    color: nextColor,
  };
}
