import { File, Paths } from "expo-file-system";

// The profile picture stays on this phone only: copied out of the picker's cache into the app's own folder, which the phone does not clear.
// A new name each time, so the picture on screen changes at once instead of showing the old one from the image cache.

export async function keepPicture(uri: string): Promise<string> {
  const to = new File(Paths.document, `profile-${Date.now()}.jpg`);
  await new File(uri).copy(to);
  return to.uri;
}

export function dropPicture(uri: string | null) {
  if (!uri) return;
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {
    // already gone
  }
}
