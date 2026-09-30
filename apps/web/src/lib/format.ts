export { cardText, rankText } from "@poker/engine";

const chipsFormat = new Intl.NumberFormat("ru-RU");

export const formatChips = (amount: number) => chipsFormat.format(amount);
