import { type Card, type HandEvent, cardText } from "@poker/engine";
import type { LogEntry } from "@poker/protocol";

const STREET_NAMES = { flop: "Флоп", turn: "Тёрн", river: "Ривер" } as const;

const cards = (list: Card[]) => list.map(cardText).join(" ");

/** Turns an engine event into a hand-history line; null for events that aren't shown. */
export function describeEvent(
  event: HandEvent,
  nameOf: (seat: number) => string,
  handNumber: number,
  blinds: string,
): LogEntry | null {
  const action = (seat: number, text: string): LogEntry => ({ kind: "action", text: `${nameOf(seat)}: ${text}` });
  const allIn = (flag: boolean) => (flag ? " (ва-банк)" : "");

  switch (event.type) {
    case "handStart":
      return { kind: "system", text: `Раздача #${handNumber} · блайнды ${blinds}` };
    case "ante":
      return action(event.seat, `анте ${event.amount}`);
    case "blind":
      return action(event.seat, `${event.blind === "small" ? "малый" : "большой"} блайнд ${event.amount}`);
    case "fold":
      return action(event.seat, "фолд");
    case "check":
      return action(event.seat, "чек");
    case "call":
      return action(event.seat, `колл ${event.amount}${allIn(event.allIn)}`);
    case "bet":
      return action(event.seat, `ставка ${event.to}${allIn(event.allIn)}`);
    case "raise":
      return action(event.seat, `рейз до ${event.to}${allIn(event.allIn)}`);
    case "uncalledReturned":
      return { kind: "system", text: `${nameOf(event.seat)} забирает несыгранные ${event.amount}` };
    case "street":
      return { kind: "street", text: `${STREET_NAMES[event.street]}: ${cards(event.cards)}` };
    case "showdown":
      return { kind: "street", text: "Вскрытие" };
    case "award":
      return {
        kind: "system",
        text: `${nameOf(event.seat)} выигрывает ${event.amount}${event.potIndex > 0 ? " (побочный банк)" : ""}${
          event.label ? ` — ${event.label}` : ""
        }`,
      };
    default:
      return null;
  }
}

/** Separate lines for each hand shown at showdown. */
export function describeShowdown(event: Extract<HandEvent, { type: "showdown" }>, nameOf: (seat: number) => string) {
  return event.hands.map(
    (h): LogEntry => ({ kind: "action", text: `${nameOf(h.seat)} показывает ${cards(h.cards)} — ${h.label}` }),
  );
}
