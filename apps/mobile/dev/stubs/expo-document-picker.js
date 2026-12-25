// Stand-in for expo-document-picker on an older development build that does not have it (see metro.config.js): picks nothing.
export const getDocumentAsync = async () => ({ canceled: true, assets: null });
