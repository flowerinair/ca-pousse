// Adds the base path when the web app is published under a sub-folder (GitHub Pages: /<repo>/).
module.exports = ({ config }) => ({
  ...config,
  experiments: { ...(config.experiments || {}), baseUrl: process.env.EXPO_BASE_URL || '' },
});
