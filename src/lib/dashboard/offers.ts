import {
  findAddon,
  findOffer,
  quickCheck,
  type Addon,
  type Offer,
} from "../../data/pricing";
import type { OfferInterval } from "./types";

export type OfferItemSnapshot = {
  catalogItemId: string;
  name: string;
  description: string;
  interval: OfferInterval;
  unitPrice: number;
  priceLabel: string | null;
  quantity: number;
  period: string;
  sortOrder: number;
};

function snapshotOffer(entry: Offer, sortOrder: number): OfferItemSnapshot {
  return {
    catalogItemId: entry.id,
    name: entry.name,
    description: entry.items.join(" · "),
    interval: entry.interval,
    unitPrice: entry.priceValue,
    priceLabel: null,
    quantity: 1,
    period: entry.period,
    sortOrder,
  };
}

function snapshotAddon(entry: Addon, sortOrder: number): OfferItemSnapshot {
  return {
    catalogItemId: entry.id,
    name: entry.name,
    description: entry.tooltip,
    interval: entry.interval,
    unitPrice: entry.priceValue,
    priceLabel: entry.priceValue === 0 ? entry.price : null,
    quantity: 1,
    period: entry.period,
    sortOrder,
  };
}

/**
 * `followsPackage`: Der Kunde kommt aus Growth oder Local Pro. Dann entfällt bei
 * Care und Pro Care die einmalige Gebühr für Profil-Check & Übernahme.
 */
export function buildOfferItems(offerId: string | null, addonIds: string[], followsPackage = false): OfferItemSnapshot[] {
  const items: OfferItemSnapshot[] = [];
  const offer = offerId ? findOffer(offerId) : undefined;

  if (offer) {
    items.push(snapshotOffer(offer, items.length));
    if (offer.interval === "monatlich" && !followsPackage) {
      items.push(snapshotAddon(quickCheck, items.length));
    }
  }

  for (const id of [...new Set(addonIds)]) {
    const addon = findAddon(id);
    if (!addon || addon.id === quickCheck.id || offer?.includedAddonIds.includes(addon.id)) continue;
    items.push(snapshotAddon(addon, items.length));
  }

  if (!items.length) throw new Error("Bitte wählen Sie mindestens eine Leistung.");
  return items;
}

/**
 * Aus gespeicherten Positionen die ursprüngliche Katalogauswahl rekonstruieren,
 * um die Bearbeiten-Maske vorzubefüllen.
 *
 * Wichtig: `buildOfferItems` ergänzt bei monatlichen Paketen automatisch den
 * Profil-Check (außer bei `followsPackage`) und lässt bereits im Paket enthaltene Ergänzungen weg. Diese
 * impliziten Positionen dürfen hier NICHT als eigenständig gewählte Add-ons
 * zurückkommen — sonst wüchse die Auswahl bei jedem Speichern.
 */
export function selectionFromItems(
  items: Array<{ catalog_item_id: string }>,
): { offerId: string | null; addonIds: string[]; followsPackage: boolean } {
  const ids = items.map((item) => item.catalog_item_id);
  const offerId = ids.find((id) => Boolean(findOffer(id))) || null;
  const offer = offerId ? findOffer(offerId) : undefined;

  const addonIds = ids.filter((id) => {
    if (id === offerId) return false;
    if (!findAddon(id)) return false;
    // Vom Paket automatisch mitgebrachte Positionen wieder herausfiltern.
    if (offer?.interval === "monatlich" && id === quickCheck.id) return false;
    if (offer?.includedAddonIds.includes(id)) return false;
    return true;
  });

  // Monatliches Paket ohne Profil-Check: Der Kunde kam aus Growth oder Local Pro.
  const followsPackage = offer?.interval === "monatlich" && !ids.includes(quickCheck.id);

  return { offerId, addonIds: [...new Set(addonIds)], followsPackage };
}

export function calculateOfferTotals(items: OfferItemSnapshot[]) {
  return items.reduce(
    (totals, item) => {
      const amount = item.unitPrice * item.quantity;
      if (item.interval === "monatlich") totals.monthly += amount;
      else totals.once += amount;
      return totals;
    },
    { once: 0, monthly: 0 },
  );
}

export function offerNumber(id: number, date = new Date()) {
  return `LO-${date.getFullYear()}-${String(id).padStart(4, "0")}`;
}
