"use client";

// Small bits of local state that make "once per device" work.

const LAST_EVENT = "scav:last-event";
const DISPLAY_NAME = "scav:display-name";

export function getLastEventId(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(LAST_EVENT);
}
export function setLastEventId(id: string | null) {
  if (id) localStorage.setItem(LAST_EVENT, id);
  else localStorage.removeItem(LAST_EVENT);
}

export function getSavedDisplayName(): string {
  if (typeof window === "undefined") return "";
  return localStorage.getItem(DISPLAY_NAME) ?? "";
}
export function setSavedDisplayName(name: string) {
  localStorage.setItem(DISPLAY_NAME, name);
}

