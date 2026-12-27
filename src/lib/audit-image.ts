// Zeichnet das Ergebnis des Gratis-Checks als PNG mit transparentem Hintergrund.
//
// Bewusst direkt auf ein Canvas statt über eine Screenshot-Bibliothek: Die müsste die Icon-Schrift
// (über 5 MB) ins Bild einbetten. Hier werden die bereits geladenen Schriften der Seite verwendet.
//
// Diese Datei landet im öffentlichen Bundle: keine Imports aus lib/dashboard/, Supabase oder astro:env.
// Das Bild entsteht nur im Browser, es wird nichts übertragen oder gespeichert.

export type AuditImageTone = "good" | "warn" | "bad";

export type AuditImageData = {
  score: number;
  tone: AuditImageTone;
  label: string;
  headline: string;
  intro: string;
  rows: { glyph: string; label: string; status: string; tone: AuditImageTone; hint: string }[];
  noteTitle: string;
  noteText: string;
  date: Date;
};

const SCALE = 2;
const CARD_WIDTH = 653;
/** Transparenter Rand, damit der Kartenschatten nicht abgeschnitten wird. */
const MARGIN = 36;
const PADDING = 32;
const TEXT_FONT = '"Google Sans", "Segoe UI", sans-serif';
const ICON_FONT = '"Material Symbols Rounded Variable"';

/** Bricht Text an Leerzeichen um. Zu lange Einzelwörter werden zeichenweise geteilt. */
export function wrapText(text: string, maxWidth: number, measure: (value: string) => number): string[] {
  const lines: string[] = [];
  let line = "";

  for (const word of text.split(/\s+/).filter(Boolean)) {
    const candidate = line ? `${line} ${word}` : word;
    if (measure(candidate) <= maxWidth) {
      line = candidate;
      continue;
    }
    if (line) lines.push(line);
    line = "";
    for (const char of word) {
      if (line && measure(line + char) > maxWidth) {
        lines.push(line);
        line = "";
      }
      line += char;
    }
  }

  if (line) lines.push(line);
  return lines;
}

export function auditImageFileName(businessName: string): string {
  const slug = businessName
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 60)
    .replace(/^-+|-+$/g, "");
  return slug ? `google-check-${slug}.png` : "google-check.png";
}

export async function renderAuditImage(data: AuditImageData): Promise<Blob> {
  const glyphs = data.rows.map((row) => row.glyph).join("");
  await Promise.all([
    ...[400, 600, 700].map((weight) => document.fonts.load(`${weight} 16px ${TEXT_FONT}`)),
    document.fonts.load(`600 18px ${ICON_FONT}`, glyphs),
  ]);

  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas nicht verfügbar.");
  const ctx = context;

  const root = getComputedStyle(document.documentElement);
  const color = (name: string) => root.getPropertyValue(`--${name}`).trim();
  const ink = color("ink");
  const muted = color("muted");
  const line = color("line");
  const blue = color("blue");
  const toneColor: Record<AuditImageTone, string> = { good: color("green"), warn: color("amber"), bad: color("red") };

  const setFont = (size: number, weight: number, family = TEXT_FONT) => {
    ctx.font = `${weight} ${size}px ${family}`;
  };
  const wrap = (text: string, width: number, size: number, weight: number) => {
    setFont(size, weight);
    return wrapText(text, width, (value) => ctx.measureText(value).width);
  };

  const left = MARGIN + PADDING;
  const innerWidth = CARD_WIDTH - 2 * PADDING;
  const ring = 134;
  const introX = left + ring + 25;
  const introWidth = innerWidth - ring - 25;
  const rowTextX = left + 45;
  const statusX = left + innerWidth - 134;

  // Erst messen: Die Höhe des Canvas hängt von den Zeilenumbrüchen ab.
  const headline = wrap(data.headline, introWidth, 23, 400);
  const intro = wrap(data.intro, introWidth, 16, 400);
  const hints = data.rows.map((row) => wrap(row.hint, innerWidth - 45 - 20, 15, 400));
  const note = wrap(data.noteText, innerWidth - 36, 14, 400);

  const summaryText = 26 + headline.length * 33 + 6 + intro.length * 24;
  const summaryHeight = Math.max(ring, summaryText);
  const rowHeights = hints.map((lines) => 46 + lines.length * 22 + 12);
  const listHeight = rowHeights.reduce((sum, height) => sum + height, 0);
  const noteHeight = 46 + note.length * 21 + 10;
  const cardHeight = PADDING + summaryHeight + 24 + listHeight + 20 + noteHeight + 20 + 20 + 22;

  canvas.width = (CARD_WIDTH + 2 * MARGIN) * SCALE;
  canvas.height = (cardHeight + 2 * MARGIN) * SCALE;
  ctx.scale(SCALE, SCALE);
  ctx.textBaseline = "middle";

  const text = (value: string, x: number, y: number, size: number, weight: number, fill: string, align: CanvasTextAlign = "left") => {
    setFont(size, weight);
    ctx.fillStyle = fill;
    ctx.textAlign = align;
    ctx.fillText(value, x, y);
  };
  const box = (x: number, y: number, width: number, height: number, radius: number) => {
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + width, y, x + width, y + height, radius);
    ctx.arcTo(x + width, y + height, x, y + height, radius);
    ctx.arcTo(x, y + height, x, y, radius);
    ctx.arcTo(x, y, x + width, y, radius);
    ctx.closePath();
  };

  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.1)";
  ctx.shadowBlur = 16 * SCALE;
  ctx.shadowOffsetX = 6 * SCALE;
  ctx.shadowOffsetY = 6 * SCALE;
  ctx.fillStyle = "white";
  box(MARGIN, MARGIN, CARD_WIDTH, cardHeight, 16);
  ctx.fill();
  ctx.restore();

  let y = MARGIN + PADDING;

  const centerX = left + ring / 2;
  const centerY = y + summaryHeight / 2;
  const start = -Math.PI / 2;
  ctx.lineWidth = 13;
  ctx.strokeStyle = line;
  ctx.beginPath();
  ctx.arc(centerX, centerY, ring / 2 - 6.5, 0, Math.PI * 2);
  ctx.stroke();
  if (data.score > 0) {
    ctx.strokeStyle = toneColor[data.tone];
    ctx.beginPath();
    ctx.arc(centerX, centerY, ring / 2 - 6.5, start, start + (Math.PI * 2 * Math.min(data.score, 100)) / 100);
    ctx.stroke();
  }
  text(String(data.score), centerX, centerY - 7, 48, 700, ink, "center");
  text("/100", centerX, centerY + 23, 16, 700, muted, "center");

  let introY = y + (summaryHeight - summaryText) / 2;
  text(data.label, introX, introY + 11, 16, 700, muted);
  introY += 26;
  for (const value of headline) {
    text(value, introX, introY + 16, 23, 400, ink);
    introY += 33;
  }
  introY += 6;
  for (const value of intro) {
    text(value, introX, introY + 12, 16, 400, muted);
    introY += 24;
  }
  y += summaryHeight + 24;

  ctx.lineWidth = 1;
  ctx.strokeStyle = line;
  ctx.fillStyle = color("panel");
  box(left, y, innerWidth, listHeight, 13);
  ctx.fill();
  ctx.stroke();

  data.rows.forEach((row, index) => {
    if (index > 0) {
      ctx.strokeStyle = line;
      ctx.beginPath();
      ctx.moveTo(left, y);
      ctx.lineTo(left + innerWidth, y);
      ctx.stroke();
    }
    const middle = y + 26;
    setFont(18, 600, ICON_FONT);
    ctx.fillStyle = blue;
    ctx.textAlign = "center";
    ctx.fillText(row.glyph, left + 25, middle);
    text(row.label, rowTextX, middle, 16, 600, ink);
    ctx.fillStyle = toneColor[row.tone];
    ctx.beginPath();
    ctx.arc(statusX, middle, 4.3, 0, Math.PI * 2);
    ctx.fill();
    text(row.status, statusX + 12, middle, 14.5, 700, toneColor[row.tone]);
    hints[index].forEach((value, lineIndex) => text(value, rowTextX, y + 46 + lineIndex * 22 + 9, 15, 400, muted));
    y += rowHeights[index];
  });
  y += 20;

  ctx.fillStyle = color("soft-blue");
  ctx.globalAlpha = 0.45;
  box(left, y, innerWidth, noteHeight, 12);
  ctx.fill();
  ctx.globalAlpha = 1;
  text(data.noteTitle, left + 18, y + 25, 14.4, 700, ink);
  note.forEach((value, index) => text(value, left + 18, y + 46 + index * 21 + 5, 14, 400, muted));
  y += noteHeight + 20;

  const date = data.date.toLocaleDateString("de-AT", { day: "2-digit", month: "2-digit", year: "numeric" });
  text("lokaloptimal.at", left, y + 10, 14, 700, blue);
  text(`Google-Check vom ${date}`, left + innerWidth, y + 10, 14, 400, muted, "right");

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("PNG konnte nicht erstellt werden."))), "image/png");
  });
}
