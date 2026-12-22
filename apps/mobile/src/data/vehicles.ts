// DRAFT list of electric cars sold in India with their variants, for the design of the search. Collected on 17 December 2026 from Autocar India's
// variant pages and the makers' price news; the older models that are still on the road are from the makers' earlier brochures. To be checked
// against the makers' own websites before the app is released, then kept in the database and edited in admin. Scooters, autos and older cars
// come after that.

export interface Vehicle {
  /** on the server */
  id?: string;
  brand: string;
  model: string;
  variant?: string;
  /** size of the battery */
  kwh?: number;
  /** range the maker claims on a full battery */
  km?: number;
  /** the number plate, written as on the car: TN 09 AB 1234 */
  plate?: string;
}

/** A number plate as the server keeps it: capitals, digits, spaces and dashes, 4 to 13 of them; null if it cannot be one. */
export function plateOf(text: string): string | null {
  const p = text.toUpperCase().replace(/[^A-Z0-9 -]/g, "").replace(/\s+/g, " ").trim();
  return /^[A-Z0-9 -]{4,13}$/.test(p) ? p : null;
}
export interface Model {
  brand: string;
  model: string;
  variants: Vehicle[];
}
export const carName = (v: Vehicle) => [v.brand, v.model, v.variant].filter(Boolean).join(" ");
/** "45 kWh · 489 km claimed" */
export const carFacts = (v: Vehicle) => [v.kwh && `${v.kwh} kWh`, v.km && `${v.km} km claimed`].filter(Boolean).join(" · ");

/** names that share a battery, its kWh and the claimed km */
type Set = [names: string, kwh?: number, km?: number];
const LIST: Record<string, Record<string, Set[]>> = {
  Tata: {
    "Nexon EV": [["Creative+ MR", 30, 275], ["Creative 45|Fearless 45|Empowered 45|Empowered+ A 45|Empowered+ A 45 Dark|Empowered+ A 45 Red Dark", 45, 489], ["Creative+ MR (2023)|Fearless MR (2023)|Fearless+ MR (2023)|Empowered MR (2023)", 30, 325], ["Fearless LR (2023)|Fearless+ LR (2023)|Empowered+ LR (2023)", 40.5, 465], ["Prime XM|Prime XZ+|Prime XZ+ Lux", 30.2, 312], ["Max XM|Max XZ+|Max XZ+ Lux", 40.5, 453]],
    "Punch EV": [["Smart 30|Smart+ 30", 30], ["Smart+ 40|Adventure 40|Empowered 40|Empowered+ S 40", 40], ["Smart (2024)|Smart+ (2024)|Adventure (2024)|Empowered (2024)|Empowered+ (2024)", 25, 315], ["Adventure LR (2024)|Empowered LR (2024)|Empowered+ LR (2024)", 35, 421]],
    "Tiago EV": [["Smart 19.2|Pure+ 19.2", 19.2, 226], ["Pure+ 24|Creative+ 24", 24, 285], ["XE MR (2022 to 2025)|XT MR (2022 to 2025)", 19.2, 250], ["XT LR (2022 to 2025)|XZ+ LR (2022 to 2025)|XZ+ Tech Lux LR (2022 to 2025)", 24, 315]],
    "Tigor EV": [["XE|XT|XZ+|XZ+ Lux", 26, 315]],
    "Curvv EV": [["Accomplished X 55|Empowered X 55|Empowered X 55 Dark", 55, 502], ["Creative 45|Accomplished 45|Accomplished+ S 45", 45, 430], ["Accomplished 55|Accomplished+ S 55|Empowered+ 55|Empowered+ A 55", 55, 502]],
    "Harrier EV": [["Adventure 65|Adventure S 65|Fearless+ 65", 65, 538], ["Fearless+ 75|Empowered 75", 75, 627], ["Fearless+ QWD 75|Empowered QWD 75", 75, 622]],
    "Sierra EV": [["Pure 63|Pure S 63|Adventure 63|Empowered 63", 63], ["Adventure 75|Empowered 75|Empowered A 75|Empowered A 75 AWD", 75]],
  },
  Mahindra: {
    "BE 6": [["Pack One 59|Pack Two 59|Pack Three 59", 59, 557], ["Pack Three 70|Pack Three Plus 70", 70], ["Pack Two 79|Pack Three 79|Pack Three Plus 79|Four 79|FE 79|FE Four 79|Launch Edition 79", 79, 683]],
    "XEV 9e": [["Pack One 59|Pack Two 59|Pack Three 59", 59, 542], ["Pack One 70|Pack Two 70|Pack Three 70|Pack Four 70", 70], ["Pack One 79|Pack Two 79|Pack Three 79|Pack Four 79", 79, 656]],
    "XEV 9S": [["Pack One Above 59", 59, 521], ["Pack One Above 70|Pack Two Above 70|Pack Three 70|Pack Three Above 70", 70], ["Pack One Above 79|Pack Two Above 79|Pack Three 79|Pack Three Above 79", 79, 679]],
    "XUV 3XO EV": [["AX5|AX7 Luxury", 39.4, 351]],
    XUV400: [["EC Pro|EL Pro 34.5|EC", 34.5, 375], ["EL Pro 39.4|EL", 39.4, 456]],
  },
  MG: {
    "Windsor EV": [["Excite|Exclusive|Essence|Indulge Edition", 38, 332], ["Exclusive Pro|Essence Pro", 52.9, 449]],
    "Comet EV": [["Executive|Excite|Excite FC|Exclusive|Exclusive FC|Blackstorm", 17.3, 230]],
    "ZS EV": [["Executive|Excite Pro|Exclusive Plus|Essence", 50.3, 461], ["Excite (2020)|Exclusive (2020)", 44.5, 340]],
    Cyberster: [["GT", 77, 580]],
    M9: [["Presidential Limo", 90, 548]],
  },
  Hyundai: {
    "Creta Electric": [["Executive|Executive Tech|Premium|Excellence|Excellence Knight|Smart|Smart (O)", 42, 420], ["Executive (O) Long Range|Smart (O) Long Range|Excellence Long Range|Excellence Long Range Knight|Lounge Edition", 51.4, 510]],
    "Ioniq 5": [["Long Range RWD", 72.6, 631]],
    "Kona Electric": [["Premium", 39.2, 452]],
  },
  Maruti: { "e Vitara": [["Delta", 49, 440], ["Zeta|Alpha", 61, 543]] },
  Toyota: { "Urban Cruiser Ebella": [["E1", 49, 440], ["E2|E3", 61, 543]] },
  Kia: {
    "Carens Clavis EV": [["HTK+|HTX E|HTX", 42, 404], ["HTX E ER|HTX ER|GTX ER|HTX+ ER|GTX+ ER|X-Line ER", 51.4, 490]],
    "Syros EV": [["HTK|HTK+|HTX", 42, 443], ["HTK+ ER|HTX ER|HTX+ ER|X-Line ER", 51.4, 526]],
    EV6: [["GT Line AWD", 84, 663], ["GT Line (2022)|GT Line AWD (2022)", 77.4, 708]],
    EV9: [["GT Line AWD", 99.8, 561]],
  },
  VinFast: {
    "VF 6": [["Earth", 59.6, 468], ["Wind|Wind Infinity", 59.6, 463]],
    "VF 7": [["Earth", 59.6, 438], ["Wind|Wind Infinity", 70.8, 532], ["Sky AWD|Sky Infinity AWD", 70.8, 510]],
    "VF MPV 7": [["VF MPV 7", 60.1, 517]],
  },
  BYD: {
    "Atto 3": [["Dynamic", 49.9, 468], ["Premium|Superior", 60.5, 521]],
    "eMAX 7": [["Premium", 55.4, 420], ["Comfort|Superior", 71.8, 530]],
    Seal: [["Dynamic", 61.4, 510], ["Premium", 82.6, 650], ["Performance", 82.6, 580]],
    "Sealion 7": [["Dynamic", 71.8, 520], ["Premium", 82.6, 567], ["Performance", 82.6, 542]],
  },
  Citroen: { eC3: [["Live|Live (O)|Feel|Shine", 29.2, 320]] },
  Tesla: { "Model Y": [["RWD", 60, 500], ["Long Range RWD", 84.2, 661], ["L AWD", undefined, 681]] },
  BMW: {
    iX1: [["LWB eDrive20L", 66.4, 531], ["xDrive30", 66.4, 440]],
    i4: [["eDrive35", 70.2, 483], ["eDrive40", 80.7, 590]],
    i5: [["M60 xDrive", 81.2, 516]],
    i7: [["eDrive50|xDrive60|M70 xDrive", 101.7, 625]],
    iX: [["xDrive40", 76.6, 425], ["xDrive50", 111.5, 635]],
  },
  Mercedes: {
    EQA: [["250+", 70.5, 560]],
    EQB: [["250+", 70.5, 535], ["350 4MATIC", 66.5, 447]],
    "EQE SUV": [["500 4MATIC", 90.6, 550]],
    EQS: [["580 4MATIC", 107.8, 857]],
    "EQS SUV": [["450 4MATIC|580 4MATIC", 122, 809]],
    "G 580": [["with EQ Technology", 116, 473]],
  },
  Volvo: { EX30: [["Ultra", 69, 480]], EX40: [["Single Motor", 69, 475], ["Twin Motor", 78, 418]], EC40: [["Twin Motor", 78, 530]] },
  Audi: { "Q8 e-tron": [["50", 95, 491], ["55", 114, 582]], "e-tron GT": [["e-tron GT|RS e-tron GT", 93.4, 500]] },
  Porsche: { "Macan Electric": [["Macan|4S|Turbo", 100, 641]], Taycan: [["Taycan|4S|Turbo", 105]] },
  Jaguar: { "I-Pace": [["S|SE|HSE", 90, 470]] },
  MINI: { "Countryman Electric": [["E", 66.4, 462]], "Cooper SE": [["Cooper SE", 32.6, 270]] },
};

export const MODELS: Model[] = Object.entries(LIST).flatMap(([brand, models]) => Object.entries(models).map(([model, sets]) => ({ brand, model, variants: sets.flatMap(([names, kwh, km]) => names.split("|").map((variant) => ({ brand, model, variant, kwh, km }))) })));
export const BRANDS = Object.keys(LIST);

const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/**
 * Every word typed has to be in the brand, the model or the variant; spaces and dashes do not matter ("nexonev", "i pace"). Words that only fit some
 * variants ("nexon 45") leave only those.
 */
export function findModels(q: string, brand: string | null): Model[] {
  const words = q.split(/\s+/).map(plain).filter(Boolean);
  const fits = (s: string) => words.every((w) => plain(s).includes(w)) || plain(s).includes(plain(q));
  return MODELS.filter((m) => !brand || m.brand === brand).flatMap((m) => {
    if (fits(`${m.brand} ${m.model}`)) return [m];
    const variants = m.variants.filter((v) => fits(carName(v)));
    return variants.length ? [{ ...m, variants }] : [];
  });
}

/** On the road a car goes about three quarters of what the maker claims; without the variant, 6 km for each kWh is a careful guess. */
export const kmFor = (kwh: number, v?: Vehicle | null) => Math.floor(kwh * (v?.kwh && v.km ? (v.km / v.kwh) * 0.75 : 6) + 1e-9);
