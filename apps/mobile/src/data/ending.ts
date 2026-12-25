// Why a charge ended. The server knows it from the charger's own report (the OCPP stop reason).

export type Why = "you" | "full" | "paid" | "limit" | "booking" | "power" | "fault" | "unplugged" | "nostart";

/** The ones nobody wanted: they are said out loud, with a way to report them. */
export const BROKE: Why[] = ["power", "fault", "unplugged", "nostart"];

export const WHY: Record<Why, string> = {
  you: "You stopped it",
  full: "Your car is full",
  paid: "All that was paid is charged",
  limit: "Your own limit is reached",
  booking: "The next booking starts",
  power: "The power at the site went off",
  fault: "The charger had a fault",
  unplugged: "The plug was taken out",
  nostart: "It did not start",
};

/** The sentence on the finished card. */
export const WHY_TEXT: Partial<Record<Why, string>> = {
  full: "The car's battery is full, so the charger stopped. You pay only for what went in.",
  limit: "Your own limit is reached.",
  booking: "Someone else has booked the charger from now on. Please move your car.",
  power: "The power at the site went off.",
  fault: "The charger had a fault and switched off to be safe.",
  unplugged: "The plug was taken out. If it was not you, look after your car.",
  nostart: "No power went to the car within 3 minutes, so the charge was stopped. Nothing was taken.",
};

export const broke = (why?: Why) => !!why && BROKE.includes(why);
