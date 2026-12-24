import { Accessibility, Banknote, Blocks, Cctv, Coffee, GlassWater, ShieldCheck, ShoppingBag, Sofa, SquareParking, Toilet, Utensils, Wifi, Wind, type LucideIcon } from "lucide-react-native";
import type { Facility } from "@/data/chargers";

/** What there is at a place while the car charges: its drawing and its name. */
export const FACILITY: Record<Facility, [LucideIcon, string]> = { restroom: [Toilet, "Restroom"], cafe: [Coffee, "Cafe"], shop: [ShoppingBag, "Shop"], food: [Utensils, "Food"], wifi: [Wifi, "Wi-Fi"], parking: [SquareParking, "Parking"], drinking_water: [GlassWater, "Water"], rest_area: [Sofa, "Rest area"], air: [Wind, "Air"], cctv: [Cctv, "CCTV"], security: [ShieldCheck, "Security"], wheelchair: [Accessibility, "Wheelchair"], play_area: [Blocks, "Play area"], atm: [Banknote, "ATM"] };
