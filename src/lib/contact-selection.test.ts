import { afterEach, expect, it, vi } from "vitest";
import handler from "../../api/contact";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

async function mailText(followsPackage: boolean, ip: string) {
  vi.stubEnv("RESEND_API_KEY", "test");
  vi.stubEnv("CONTACT_TO_EMAIL", "test@example.com");
  vi.stubEnv("ALLOWED_ORIGIN", "");
  const send = vi.fn(async (_url: string, _init: RequestInit) => new Response("{}", { status: 200 }));
  vi.stubGlobal("fetch", send);
  const res = { setHeader: () => res, status: () => res, json: () => res, end: () => res };
  await handler(
    {
      method: "POST",
      headers: { "x-forwarded-for": ip, "content-type": "application/json" },
      socket: {},
      body: {
        name: "Test",
        email: "kunde@example.com",
        privacy_consent: "on",
        topic: "Care",
        selection: { path: "care", offerId: "care", addonIds: [], followsPackage },
      },
    },
    res,
  );
  return JSON.parse(String(send.mock.calls[0][1].body)).text as string;
}

it("rechnet den Profil-Check beim Direkteinstieg in die Anfrage ein", async () => {
  expect(await mailText(false, "192.0.2.1")).toContain("€147 einmalig + €399/Monat");
});

it("lässt den Profil-Check nach Growth oder Local Pro weg", async () => {
  const text = await mailText(true, "192.0.2.2");
  expect(text).toContain("Summe: €399/Monat");
  expect(text).toContain("entfällt");
});
