import type { Href, useRouter } from "expo-router";

/** One page back. A page of the website can be opened by its address: then nothing is behind it, and it leads to the page it belongs to. */
export const goBack = (router: ReturnType<typeof useRouter>, to: Href = "/") => (router.canGoBack() ? router.back() : router.replace(to));
