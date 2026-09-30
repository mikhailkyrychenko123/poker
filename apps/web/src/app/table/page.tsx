import type { Metadata } from "next";
import { TableScreen } from "@/components/table/TableScreen";

export const metadata: Metadata = {
  title: "Стол · Покер по Теремковски",
};

export default function TablePage() {
  return <TableScreen />;
}
