/** The session token from an "Authorization: Bearer <token>" header (the Android app), or null. */
export const bearerToken = (header) => /^Bearer\s+([\w.-]{20,4096})$/i.exec(String(header || "").trim())?.[1] || null;
