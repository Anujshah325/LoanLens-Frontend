import "server-only";

import crypto from "node:crypto";

import type { NextResponse } from "next/server";
import { cookies } from "next/headers";

import type { ReviewerView } from "@/lib/types";

export const SESSION_COOKIE_NAME = "ll_session";
const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 hours
const DEV_FALLBACK_SECRET = "loanlens-dev-session-secret-32chars-min";

let warnedFallback = false;

export interface SessionPayload {
  apiKey: string;
  reviewer: ReviewerView;
  exp: number;
}

function getEncryptionKey(): Buffer {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured && configured.length >= 32) {
    return crypto.createHash("sha256").update(configured, "utf8").digest();
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET must be set to at least 32 characters in production.");
  }
  if (!warnedFallback && process.env.NODE_ENV !== "test") {
    warnedFallback = true;
    console.warn(
      "[loanlens] SESSION_SECRET not set (>=32 chars); using development-only fallback secret.",
    );
  }
  return crypto.createHash("sha256").update(DEV_FALLBACK_SECRET, "utf8").digest();
}

export function sealSession(payload: Omit<SessionPayload, "exp">): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const fullPayload: SessionPayload = {
    ...payload,
    exp: Date.now() + SESSION_TTL_SECONDS * 1000,
  };
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(JSON.stringify(fullPayload), "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

export function unsealSession(token: string | undefined | null): SessionPayload | null {
  if (!token) {
    return null;
  }
  const parts = token.split(".");
  if (parts.length !== 3) {
    return null;
  }
  const [ivB64, tagB64, cipherB64] = parts;
  if (!ivB64 || !tagB64 || !cipherB64) {
    return null;
  }

  try {
    const key = getEncryptionKey();
    const iv = Buffer.from(ivB64, "base64url");
    const tag = Buffer.from(tagB64, "base64url");
    const encrypted = Buffer.from(cipherB64, "base64url");
    if (iv.length !== 12 || tag.length !== 16) {
      return null;
    }

    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]).toString(
      "utf8",
    );
    const parsed = JSON.parse(decrypted) as Partial<SessionPayload>;
    if (
      typeof parsed.apiKey !== "string" ||
      !parsed.apiKey ||
      typeof parsed.exp !== "number" ||
      parsed.exp <= Date.now() ||
      !parsed.reviewer ||
      typeof parsed.reviewer.id !== "string" ||
      typeof parsed.reviewer.role !== "string"
    ) {
      return null;
    }
    return parsed as SessionPayload;
  } catch {
    return null;
  }
}

export async function getServerSession(): Promise<SessionPayload | null> {
  const store = await cookies();
  return unsealSession(store.get(SESSION_COOKIE_NAME)?.value);
}

export function attachSessionCookie(
  response: NextResponse,
  payload: Omit<SessionPayload, "exp">,
): void {
  const sealed = sealSession(payload);
  response.cookies.set(SESSION_COOKIE_NAME, sealed, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 0,
  });
}
