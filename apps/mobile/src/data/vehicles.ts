// DRAFT list of electric cars sold in India, for the design of the search. To be checked against the makers' own websites before the app is
// released, then kept in the database and edited in admin. Scooters, autos and older cars come after that.

export interface Vehicle {
  brand: string;
  model: string;
}
export const carName = (v: Vehicle) => `${v.brand} ${v.model}`;

const LIST: Record<string, string[]> = {
  Tata: ["Nexon EV", "Punch EV", "Tiago EV", "Tigor EV", "Curvv EV", "Harrier EV"],
  Mahindra: ["BE 6", "XEV 9e", "XEV 9S", "XUV400"],
  MG: ["Windsor EV", "Comet EV", "ZS EV", "Cyberster", "M9"],
  Hyundai: ["Creta Electric", "Ioniq 5", "Kona Electric"],
  Maruti: ["e Vitara"],
  Kia: ["Carens Clavis EV", "EV6", "EV9"],
  VinFast: ["VF 6", "VF 7"],
  BYD: ["Atto 3", "eMAX 7", "Seal", "Sealion 7"],
  Citroen: ["eC3"],
  Tesla: ["Model Y"],
  BMW: ["iX1", "i4", "i5", "i7", "iX"],
  Mercedes: ["EQA", "EQB", "EQE SUV", "EQS", "EQS SUV", "G 580"],
  Volvo: ["EX30", "EX40", "EC40"],
  Audi: ["Q8 e-tron", "e-tron GT"],
  Porsche: ["Macan Electric", "Taycan"],
  Jaguar: ["I-Pace"],
  MINI: ["Countryman Electric"],
};

export const VEHICLES: Vehicle[] = Object.entries(LIST).flatMap(([brand, models]) => models.map((model) => ({ brand, model })));
export const BRANDS = Object.keys(LIST);

const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Every word typed has to be in the brand or the model; spaces and dashes do not matter ("nexonev", "i pace"). */
export function findVehicles(q: string, brand: string | null): Vehicle[] {
  const words = q.split(/\s+/).map(plain).filter(Boolean);
  return VEHICLES.filter((v) => (!brand || v.brand === brand) && (words.every((w) => plain(v.brand + v.model).includes(w)) || plain(v.brand + v.model).includes(plain(q))));
}
