import { whatsappSupport } from "@/lib/whatsapp";
import { CONTACT_BRAND, CONTACT_CATEGORY_LABELS } from "./constants";

export type ComposerFields = { name: string; category: string; subject: string; message: string };

/** International format for wa.me: digits only (no plus sign, spaces or separators). */
export const normalizeWhatsAppNumber = (raw: string) => raw.replace(/\D/g, "");

export function buildWhatsAppMessage(f: ComposerFields): string {
  const category = CONTACT_CATEGORY_LABELS[f.category] ?? f.category;
  return [
    `Hello! I'm contacting you through ${CONTACT_BRAND}.`,
    "",
    `Name: ${f.name.trim()}`,
    "",
    `Category: ${category}`,
    "",
    `Subject: ${f.subject.trim()}`,
    "",
    "Message:",
    f.message.trim(),
  ].join("\n");
}

/** Opens the administrator's WhatsApp chat with the text prefilled. The visitor still presses send inside WhatsApp. */
export function buildWhatsAppUrl(f: ComposerFields, phone: string = whatsappSupport.phone): string {
  return `https://wa.me/${normalizeWhatsAppNumber(phone)}?text=${encodeURIComponent(buildWhatsAppMessage(f))}`;
}
