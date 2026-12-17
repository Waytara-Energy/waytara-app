import { Redirect, useLocalSearchParams } from "expo-router";

/** The address in messages about a charger. */
export default function FromMessage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Redirect href={`/c/${id}?show=1`} />;
}
