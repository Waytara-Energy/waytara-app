// app.json holds the settings; this only adds the Firebase file, which stays out of the public repo:
// EAS builds get it as the file variable GOOGLE_SERVICES_JSON, a local build uses ./google-services.json
module.exports = ({ config }) => ({
  ...config,
  android: { ...config.android, googleServicesFile: process.env.GOOGLE_SERVICES_JSON ?? "./google-services.json" },
});
