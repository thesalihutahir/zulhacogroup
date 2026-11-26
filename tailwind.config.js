/** Brand tokens approved for Zulhaco Group. */
module.exports = {
  content: ["./app/**/*.{js,jsx}", "./components/**/*.{js,jsx}", "./lib/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#003B50", deep: "#00283A", slate: "#4A5B63", mist: "#F2FEFF", aqua: "#D6FCFF", cta: "#F2A93B",
        accent: "var(--accent)", tint: "var(--tint)",
        prints: { DEFAULT: "#0E6A85", tint: "#D6FCFF" },
        multimedia: { DEFAULT: "#3B3A8F", tint: "#E4E3FA" },
        apparel: { DEFAULT: "#A6482B", tint: "#FBE9E1" },
        aid: { DEFAULT: "#1F7A4D", tint: "#DFF4E8" },
      },
      fontFamily: { sans: ["Questrial", "system-ui", "-apple-system", "Segoe UI", "Roboto", "sans-serif"] },
      borderRadius: { xl2: "16px" },
      maxWidth: { site: "1100px" },
    },
  },
  plugins: [],
};
