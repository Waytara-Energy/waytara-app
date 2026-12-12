import "server-only";
import { driverAccount, realDriverToken } from "./driver";
import { sampleScenario } from "./sample";

// Who may switch sample data on: the WayTara test number, plus any in CHARGE_SAMPLE_PHONES (comma-separated, e.g. +919876543210).
const digits = (p: string) => p.replace(/\D/g, "").slice(-10);
const allowedPhones = () => new Set(["+919999900001", ...(process.env.CHARGE_SAMPLE_PHONES ?? "").split(",")].map((p) => digits(p.trim())).filter((p) => p.length === 10));

/** Sample data is on already, or the real signed-in number is a staff test number (pass the phone when it is known). */
export async function sampleAllowed(phone?: string | null): Promise<boolean> {
  if (await sampleScenario()) return true;
  if (phone === undefined) {
    const token = await realDriverToken();
    phone = token ? ((await driverAccount(token))?.driver.phone ?? null) : null;
  }
  return !!phone && allowedPhones().has(digits(phone));
}
