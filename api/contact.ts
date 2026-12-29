import { findAddon, findOffer, formatEuro, quickCheck } from "../src/data/pricing.js";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const fallbackFrom = "LokalOptimal <onboarding@resend.dev>";
const MAX_FIELD_LENGTH = 180;
const MAX_MESSAGE_LENGTH = 1800;
const RESEND_TIMEOUT_MS = 8000;

const RATE_LIMIT = 3;
const RATE_WINDOW_MS = 60 * 60 * 1000;
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = rateLimitMap.get(ip);
  if (!entry || now > entry.resetAt) {
    rateLimitMap.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (entry.count >= RATE_LIMIT) return false;
  entry.count++;
  return true;
}

function field(value: unknown, maxLength = MAX_FIELD_LENGTH) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

async function readResendError(response: Response) {
  const text = await response.text();

  try {
    const payload = JSON.parse(text);
    return payload?.message || payload?.error?.message || text;
  } catch {
    return text;
  }
}

function isUnverifiedDomainError(message: string) {
  return message.toLowerCase().includes("domain is not verified");
}

const VALID_PATHS = new Set(["setup", "growth", "care", "single"]);
const MAX_SELECTION_ADDONS = 12;

type SelectionResult = { lines: string[] } | { error: string } | null;

function buildSelection(raw: unknown): SelectionResult {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== "object" || Array.isArray(raw)) return { error: "Ungültige Auswahl." };

  const selection = raw as Record<string, unknown>;
  const path = typeof selection.path === "string" ? selection.path : "";
  const offerId = typeof selection.offerId === "string" ? selection.offerId : null;
  const addonIdsRaw = Array.isArray(selection.addonIds) ? selection.addonIds : [];

  const followsPackage = selection.followsPackage === true;

  if (path && !VALID_PATHS.has(path)) return { error: "Ungültige Auswahl." };
  if (addonIdsRaw.length > MAX_SELECTION_ADDONS) return { error: "Ungültige Auswahl." };

  const offer = offerId ? findOffer(offerId) : undefined;
  if (offerId && !offer) return { error: "Ungültige Auswahl." };

  const addons = [];
  for (const id of addonIdsRaw) {
    const addon = typeof id === "string" ? findAddon(id) : undefined;
    if (!addon || addon.id === quickCheck.id) return { error: "Ungültige Auswahl." };
    addons.push(addon);
  }

  if (!offer && addons.length === 0) return null;

  let once = 0;
  let monthly = 0;
  const lines = ["Gewählte Optionen:"];

  if (offer) {
    lines.push(`- ${offer.name}: ${offer.price} ${offer.period}`);
    if (offer.interval === "monatlich") {
      monthly += offer.priceValue;
      if (followsPackage) {
        lines.push(`- Kommt laut eigener Angabe aus Growth oder Local Pro: ${quickCheck.name} entfällt (bitte prüfen)`);
      } else {
        lines.push(`- ${quickCheck.name}: ${quickCheck.price} einmalig (Pflicht beim Direkteinstieg)`);
        once += quickCheck.priceValue;
      }
    } else {
      once += offer.priceValue;
    }
  }

  for (const addon of addons) {
    lines.push(`- ${addon.name}: ${addon.priceValue ? `${addon.price} ${addon.period}` : "auf Anfrage"}`);
    if (addon.interval === "monatlich") monthly += addon.priceValue;
    else once += addon.priceValue;
  }

  const totals = [
    once > 0 ? `${formatEuro(once)} einmalig` : "",
    monthly > 0 ? `${formatEuro(monthly)}/Monat` : "",
  ].filter(Boolean);
  if (totals.length) lines.push(`Summe: ${totals.join(" + ")} (Endpreise, keine USt. – Kleinunternehmer)`);

  return { lines };
}

function getEmailPayload(from: string, body: Record<string, string>, selectionLines?: string[]) {
  const { name, email, company, topic, message } = body;

  const text = [
    `Name: ${name}`,
    `E-Mail: ${email}`,
    `Unternehmen: ${company || "-"}`,
    `Thema: ${topic || "-"}`,
  ];

  if (selectionLines?.length) {
    text.push("", ...selectionLines);
  }

  if (message) {
    text.push("", message);
  }

  return {
    from,
    to: process.env.CONTACT_TO_EMAIL,
    reply_to: email,
    subject: `Neue LokalOptimal Anfrage: ${topic || "Kontakt"}`,
    text: text.join("\n"),
  };
}

async function sendEmail(apiKey: string, from: string, body: Record<string, string>, selectionLines?: string[]) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), RESEND_TIMEOUT_MS);

  return fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(getEmailPayload(from, body, selectionLines)),
    signal: controller.signal,
  }).finally(() => clearTimeout(timeout));
}

export default async function handler(req: any, res: any) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed." });
  }

  const ip = (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() || req.socket?.remoteAddress || "unknown";
  if (!checkRateLimit(ip)) {
    return res.status(429).json({ error: "Zu viele Anfragen. Bitte versuchen Sie es in einer Stunde erneut." });
  }

  const contentType = req.headers["content-type"] || "";
  if (!String(contentType).toLowerCase().includes("application/json")) {
    return res.status(415).json({ error: "Bitte als JSON senden." });
  }

  const body = req.body && typeof req.body === "object" ? req.body : {};
  const name = field(body.name);
  const email = field(body.email, 254).toLowerCase();
  const company = field(body.company);
  const topic = field(body.topic);
  const message = field(body.message, MAX_MESSAGE_LENGTH);
  const companyUrl = field(body.company_url, 120);
  const privacyConsent = body.privacy_consent === "on" || body.privacy_consent === true || body.privacy_consent === "true";

  if (companyUrl) {
    return res.status(200).json({ ok: true });
  }

  const selection = buildSelection(body.selection);
  if (selection && "error" in selection) {
    return res.status(400).json({ error: selection.error });
  }
  const selectionLines = selection && "lines" in selection ? selection.lines : undefined;

  if (!name?.trim() || !emailPattern.test(email || "") || (!message?.trim() && !selectionLines)) {
    return res.status(400).json({ error: "Bitte Name, gültige E-Mail und Nachricht ausfüllen." });
  }

  if (!privacyConsent) {
    return res.status(400).json({ error: "Bitte stimmen Sie der Datenschutzerklärung zu." });
  }

  const apiKey = process.env.RESEND_API_KEY;
  const to = process.env.CONTACT_TO_EMAIL;
  const from = process.env.CONTACT_FROM_EMAIL || fallbackFrom;

  if (!apiKey || !to) {
    return res.status(500).json({ error: "Kontaktformular ist noch nicht konfiguriert." });
  }

  let response: Response;

  try {
    response = await sendEmail(apiKey, from, { name, email, company, topic, message }, selectionLines);
  } catch {
    return res.status(504).json({ error: "Nachricht konnte nicht gesendet werden. Bitte versuchen Sie es erneut." });
  }

  if (!response.ok) {
    const resendError = await readResendError(response);
    console.error("[contact]", response.status, resendError.slice(0, 240));

    if (from !== fallbackFrom && isUnverifiedDomainError(resendError)) {
      try {
        response = await sendEmail(apiKey, fallbackFrom, { name, email, company, topic, message }, selectionLines);
      } catch {
        return res.status(504).json({ error: "Nachricht konnte nicht gesendet werden. Bitte versuchen Sie es erneut." });
      }

      if (response.ok) {
        return res.status(200).json({ ok: true });
      }

      const fallbackError = await readResendError(response);
      console.error("[contact fallback]", response.status, fallbackError.slice(0, 240));

      if (response.status === 403) {
        return res.status(502).json({
          error:
            "Die Absender-Domain ist in Resend noch nicht verifiziert. Bitte lokaloptimal.at in Resend verifizieren oder CONTACT_FROM_EMAIL vorerst entfernen.",
        });
      }
    }

    if (from === fallbackFrom && response.status === 403) {
      return res.status(502).json({
        error: "Der Resend-Testabsender ist eingeschränkt. Bitte CONTACT_FROM_EMAIL mit einer verifizierten Resend-Domain setzen.",
      });
    }

    return res.status(502).json({ error: "Nachricht konnte nicht gesendet werden." });
  }

  return res.status(200).json({ ok: true });
}
