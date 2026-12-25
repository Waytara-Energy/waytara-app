// Stand-in for expo-network on an older development build that does not have it (see metro.config.js): always online.
const ONLINE = { type: "UNKNOWN", isConnected: true, isInternetReachable: true };
export const NetworkStateType = { UNKNOWN: "UNKNOWN" };
export const getNetworkStateAsync = async () => ONLINE;
export const addNetworkStateListener = () => ({ remove() {} });
export const useNetworkState = () => ONLINE;
