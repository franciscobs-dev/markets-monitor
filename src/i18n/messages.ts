import type { Locale } from "@/lib/format";
import { en } from "./en";
import { pt, type MessageKey } from "./pt";

export const MESSAGES: Record<Locale, Record<MessageKey, string>> = { pt, en };

/** Text lookup usable on the server and outside React. */
export const translate = (locale: Locale, key: MessageKey) => MESSAGES[locale][key];
