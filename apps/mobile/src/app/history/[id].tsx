import { Redirect, useLocalSearchParams } from "expo-router";

/** The address in messages about a charge that ended. */
export default function FromMessage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Redirect href={`/receipt/${id}`} />;
}
