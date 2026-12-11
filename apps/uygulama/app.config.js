// app.json'u genişletir. EXPO_BASE_URL verilirse web sürümü o alt yoldan sunulur
// (ör. GitHub Pages: https://yusufsimsek001.github.io/perde-takip/ → EXPO_BASE_URL=/perde-takip).
module.exports = ({ config }) => ({
  ...config,
  experiments: {
    ...config.experiments,
    ...(process.env.EXPO_BASE_URL ? { baseUrl: process.env.EXPO_BASE_URL } : {}),
  },
});
