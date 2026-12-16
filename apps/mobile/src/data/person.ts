/** Name and email are needed before charging or booking: the invoice goes to them. */
export const nameOk = (v: string) => v.trim().length > 1;
export const emailOk = (v: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.trim());
