// In a browser the profile picture is kept as a small data address in the browser's storage.

export async function keepPicture(uri: string): Promise<string> {
  return uri;
}

export function dropPicture(_uri: string | null) {}
