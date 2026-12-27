import { describe, expect, it } from "vitest";
import { auditImageFileName, wrapText } from "./audit-image";

const measure = (value: string) => value.length;

describe("wrapText", () => {
  it("bricht an Leerzeichen um und verliert keinen Text", () => {
    expect(wrapText("Kaum Fotos im Profil", 10, measure)).toEqual(["Kaum Fotos", "im Profil"]);
  });

  it("teilt Wörter, die breiter als die Zeile sind", () => {
    expect(wrapText("ab Donaudampfschiff", 6, measure)).toEqual(["ab", "Donaud", "ampfsc", "hiff"]);
  });

  it("liefert für leeren Text keine Zeilen", () => {
    expect(wrapText("  ", 10, measure)).toEqual([]);
  });
});

describe("auditImageFileName", () => {
  it("schreibt Umlaute und Sonderzeichen um", () => {
    expect(auditImageFileName("Bäckerei Müller & Söhne – Café")).toBe("google-check-baeckerei-mueller-soehne-cafe.png");
  });

  it("fällt ohne brauchbaren Namen zurück", () => {
    expect(auditImageFileName("東京")).toBe("google-check.png");
  });
});
