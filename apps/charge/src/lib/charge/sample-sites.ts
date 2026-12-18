// More sample sites, all over Chennai, so the map and the search look the way they will with many owners (see sample.ts). Every name and address is made up.

export interface SampleSite {
  name: string;
  /** what kind of place it is, for the note under the address */
  address: string;
  lat: number;
  lng: number;
  facilities: string[];
  note: string | null;
  /** "10:00" to "22:00"; none: open all day */
  open?: [from: string, to: string];
  rating?: { avg: number; count: number; stars: [number, number, number, number, number] };
  power: string;
  gst?: number;
  chargers: { label: string; kw: number; price: number; state?: "free" | "in_use" | "offline"; discount?: number; offer?: string; free?: number; private?: boolean }[];
}

export const MORE_SITES: SampleSite[] = [
  {
    name: "WayTara Office", address: "Luz Church Road, Mylapore", lat: 13.0368, lng: 80.2676, facilities: ["restroom", "cafe", "cctv", "security"], note: "Ground floor parking, next to the gate", power: "solar_battery_inverter_ev", gst: 18,
    rating: { avg: 4.7, count: 26, stars: [20, 4, 2, 0, 0] },
    chargers: [{ label: "Visitor bay", kw: 7.4, price: 15, discount: 10, offer: "10 % off for visitors" }, { label: "Team bay 1", kw: 7.4, price: 12, private: true }, { label: "Team bay 2", kw: 11, price: 12, private: true }],
  },
  {
    name: "Lakeview Mall", address: "Level B2, 100 Feet Road, Vadapalani", lat: 13.0502, lng: 80.2115, facilities: ["restroom", "food", "shop", "parking", "atm", "play_area", "wheelchair"], note: "Level B2, pillars 14 to 20", open: ["10:00", "23:00"], power: "inverter_ev", gst: 18,
    rating: { avg: 4.2, count: 94, stars: [48, 28, 10, 5, 3] },
    chargers: [{ label: "DC 1", kw: 60, price: 21 }, { label: "DC 2", kw: 60, price: 21, state: "in_use" }, { label: "AC 1", kw: 22, price: 16 }, { label: "AC 2", kw: 22, price: 16 }, { label: "Staff bay", kw: 7.4, price: 11, private: true }],
  },
  {
    name: "Palm Court Hotel", address: "GST Road, Guindy", lat: 13.0089, lng: 80.2128, facilities: ["restroom", "cafe", "food", "wifi", "security", "parking"], note: "Ask the valet at the porch for bay 3", power: "solar_battery_inverter_ev", gst: 18,
    rating: { avg: 4.8, count: 57, stars: [47, 8, 2, 0, 0] },
    chargers: [{ label: "Porch 1", kw: 30, price: 19, offer: "Free coffee while you charge" }, { label: "Guest bay", kw: 11, price: 14, private: true }],
  },
  {
    name: "Coromandel IT Park", address: "Tower 2, Rajiv Gandhi Salai, Sholinganallur", lat: 12.9012, lng: 80.2279, facilities: ["restroom", "food", "cafe", "atm", "cctv", "security", "drinking_water"], note: "Multi-level parking, level 1", open: ["06:00", "23:30"], power: "solar_inverter_ev", gst: 18,
    rating: { avg: 4.1, count: 143, stars: [66, 45, 20, 8, 4] },
    chargers: [{ label: "Bay 11", kw: 22, price: 15 }, { label: "Bay 12", kw: 22, price: 15, state: "in_use" }, { label: "Bay 13", kw: 22, price: 15 }, { label: "Bay 14", kw: 22, price: 15, state: "offline" }, { label: "DC 1", kw: 120, price: 23 }],
  },
  {
    name: "Anna Nagar Roundtana Hub", address: "2nd Avenue, Anna Nagar", lat: 13.0862, lng: 80.2101, facilities: ["restroom", "cafe", "shop"], note: null, power: "ev_charger_only", gst: 18,
    rating: { avg: 4.4, count: 71, stars: [42, 20, 6, 2, 1] },
    chargers: [{ label: "DC Fast", kw: 50, price: 20 }, { label: "AC", kw: 7.4, price: 14, free: 1 }],
  },
  {
    name: "Silver Sands Villas", address: "East Coast Road, Neelankarai", lat: 12.9496, lng: 80.2587, facilities: ["cctv", "security"], note: "Villa 9, ring the bell at the gate", open: ["08:00", "20:00"], power: "solar_battery_inverter_ev",
    rating: { avg: 4.9, count: 12, stars: [11, 1, 0, 0, 0] },
    chargers: [{ label: "Villa 9", kw: 7.4, price: 13 }],
  },
  {
    name: "Southern Highway Stop", address: "GST Road, Perungalathur", lat: 12.9048, lng: 80.0896, facilities: ["restroom", "food", "drinking_water", "rest_area", "air", "parking"], note: "Behind the restaurant, on the side towards Tambaram", power: "solar_inverter_ev", gst: 18,
    rating: { avg: 4.3, count: 212, stars: [112, 66, 22, 8, 4] },
    chargers: [{ label: "DC 1", kw: 120, price: 24, discount: 15, offer: "15 % off from 10 pm to 6 am" }, { label: "DC 2", kw: 120, price: 24, discount: 15 }, { label: "DC 3", kw: 60, price: 22, state: "in_use" }],
  },
  {
    name: "Velachery Metro Parking", address: "Velachery Main Road, Velachery", lat: 12.9756, lng: 80.2207, facilities: ["restroom", "parking", "cctv"], note: "Open deck, first row", power: "ev_charger_only",
    chargers: [{ label: "Bay 1", kw: 7.4, price: 13 }, { label: "Bay 2", kw: 7.4, price: 13 }, { label: "Bay 3", kw: 7.4, price: 13, state: "in_use" }],
  },
  {
    name: "Marina Heights Apartments", address: "Santhome High Road, Santhome", lat: 13.0322, lng: 80.2783, facilities: ["cctv", "security"], note: "Visitors park in row D", power: "solar_battery_inverter_ev",
    chargers: [{ label: "Visitor bay", kw: 7.4, price: 14 }, { label: "Block A", kw: 7.4, price: 11, private: true }, { label: "Block B", kw: 7.4, price: 11, private: true }],
  },
  {
    name: "Porur Lake Tech Campus", address: "Mount Poonamallee Road, Porur", lat: 13.0331, lng: 80.1586, facilities: ["restroom", "food", "wifi", "security", "wheelchair"], note: null, open: ["07:00", "22:00"], power: "solar_inverter_ev", gst: 18,
    rating: { avg: 3.8, count: 39, stars: [14, 12, 8, 3, 2] },
    chargers: [{ label: "Bay 1", kw: 22, price: 16 }, { label: "Bay 2", kw: 22, price: 16 }],
  },
  {
    name: "City Care Hospital", address: "Poonamallee High Road, Kilpauk", lat: 13.0781, lng: 80.2424, facilities: ["restroom", "cafe", "atm", "wheelchair", "security", "drinking_water"], note: "Parking B, next to the pharmacy", power: "inverter_ev", gst: 18,
    rating: { avg: 4.5, count: 48, stars: [32, 11, 3, 1, 1] },
    chargers: [{ label: "AC 1", kw: 11, price: 14 }, { label: "AC 2", kw: 11, price: 14, state: "offline" }],
  },
  {
    name: "Harbour View Parking", address: "Rajaji Salai, George Town", lat: 13.0925, lng: 80.2907, facilities: ["restroom", "parking", "cctv"], note: null, power: "ev_charger_only",
    rating: { avg: 3.6, count: 18, stars: [5, 6, 4, 2, 1] },
    chargers: [{ label: "Bay 1", kw: 7.4, price: 12 }, { label: "Bay 2", kw: 3.3, price: 10 }],
  },
  {
    name: "Ambattur Industrial Hub", address: "2nd Main Road, Ambattur Industrial Estate", lat: 13.0982, lng: 80.1657, facilities: ["restroom", "drinking_water", "parking", "security"], note: "Gate 4, lorries use gate 5", open: ["05:30", "23:00"], power: "solar_inverter_ev", gst: 18,
    chargers: [{ label: "DC 1", kw: 60, price: 18 }, { label: "AC 1", kw: 22, price: 13 }],
  },
  {
    name: "Airport Road Plaza", address: "GST Road, Meenambakkam", lat: 12.9869, lng: 80.1772, facilities: ["restroom", "food", "cafe", "atm", "wifi", "parking"], note: "Ten minutes' walk to the metro", power: "solar_battery_inverter_ev", gst: 18,
    rating: { avg: 4.6, count: 127, stars: [88, 29, 7, 2, 1] },
    chargers: [{ label: "DC 1", kw: 120, price: 25 }, { label: "DC 2", kw: 60, price: 22 }, { label: "AC 1", kw: 11, price: 16 }],
  },
];
