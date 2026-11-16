export function readStorage(key: string, fallback: string | null = null) {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}
export function writeStorage(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* Browser storage can be disabled. */
  }
}
export function sessionRead(key: string) {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}
export function sessionWrite(key: string, value: string) {
  try {
    sessionStorage.setItem(key, value);
  } catch {
    /* Nonessential persistence. */
  }
}
export function sessionRemove(key: string) {
  try {
    sessionStorage.removeItem(key);
  } catch {
    /* Nonessential persistence. */
  }
}
export const errorMessage = (error: unknown) =>
  error instanceof Error
    ? error.message
    : typeof error === "object" && error !== null && "message" in error
      ? String(error.message)
      : "Something went wrong. Please try again.";
