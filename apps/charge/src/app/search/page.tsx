import type { Metadata } from "next";
import { SearchScreen } from "@/components/charge/app/search-screen";

export const metadata: Metadata = { title: "Find a charger" };

export default function SearchPage() {
  return <SearchScreen />;
}
