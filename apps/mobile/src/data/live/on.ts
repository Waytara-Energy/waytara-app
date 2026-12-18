/** Where the app's data comes from, chosen when the app is built: "sample" (the design), "live" (the website's own server, on Supabase Cloud) or
 * "server" (WayTara's own Supabase, read directly). Live and server show the same screens. */
export const DATA = process.env.EXPO_PUBLIC_DATA === "server" ? "server" : process.env.EXPO_PUBLIC_DATA === "live" ? "live" : "sample";
export const LIVE = DATA !== "sample";
export const SERVER = DATA === "server";
