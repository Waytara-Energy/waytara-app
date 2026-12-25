// Metro: Expo's own settings. With WAYTARA_OLD_CLIENT=1, set only on the laptop to try new code on an older development
// build that lacks a native part added later, those parts are swapped for the stand-ins in dev/stubs. Builds never set it.
const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
if (process.env.WAYTARA_OLD_CLIENT === "1") {
  const stub = { "expo-network": "dev/stubs/expo-network.js", "expo-document-picker": "dev/stubs/expo-document-picker.js" };
  const before = config.resolver.resolveRequest;
  config.resolver.resolveRequest = (context, name, platform) =>
    stub[name] ? { type: "sourceFile", filePath: path.join(__dirname, stub[name]) } : (before ?? context.resolveRequest)(context, name, platform);
}
module.exports = config;
