const v = (n) => `rgb(var(--c-${n}) / <alpha-value>)`;
const status = (n) => ({ fg: v(`${n}-fg`), bg: v(`${n}-bg`), solid: v(`${n}-solid`), on: v(`${n}-on`) });

/** Zulhaco design tokens (approved colour system). Colours come from CSS variables so every world and theme works. */
module.exports = {
  content: ["./app/**/*.{js,jsx}", "./components/**/*.{js,jsx}", "./lib/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        page: v("page"),
        canvas: v("canvas"),
        card: v("card"),
        panel: v("panel"),
        fg: v("fg"),
        muted: v("muted"),
        line: v("line"),
        primary: v("primary"),
        "on-primary": v("on-primary"),
        "primary-hover": v("primary-hover"),
        mark: v("mark"),
        link: v("link"),
        accent: v("accent"),
        deep: v("deep"),
        soft: v("soft"),
        band: v("band"),
        "on-band": v("on-band"),
        tint: v("tint"),
        success: status("success"),
        warning: status("warning"),
        danger: status("error"),
        info: status("info"),
        // legacy names used by pages not redesigned yet (they now follow the theme)
        ink: v("fg"),
        slate: v("muted"),
        mist: v("page"),
        aqua: v("tint"),
        cta: v("primary"),
      },
      // Text and icons in "primary" are highlights, not buttons: they take the mark colour.
      textColor: { primary: v("mark") },
      // Type scale tuned for phones (compared with Moniepoint, Dec 2026): 14px body, 12.5px secondary text.
      fontSize: {
        xs: ["11.5px", { lineHeight: "16px" }],
        sm: ["12.5px", { lineHeight: "18px" }],
        base: ["14px", { lineHeight: "20px" }],
        lg: ["16px", { lineHeight: "22px" }],
        xl: ["18px", { lineHeight: "24px" }],
        "2xl": ["20px", { lineHeight: "26px" }],
        "3xl": ["24px", { lineHeight: "30px" }],
      },
      fontFamily: { sans: ["Inter", "system-ui", "-apple-system", "Segoe UI", "Roboto", "sans-serif"] },
      borderRadius: { xl2: "16px", "3xl": "24px", row: "20px", card: "24px", hero: "28px" },
      maxWidth: { site: "1180px" },
      // 23 Dec 2026 design: soft, wide shadows tinted with the world's deep colour (cards have no borders).
      boxShadow: {
        sm: "0 1px 2px rgb(var(--c-deep) / .05), 0 8px 24px rgb(var(--c-deep) / .05)",
        md: "0 2px 4px rgb(var(--c-deep) / .06), 0 14px 34px rgb(var(--c-deep) / .10)",
        lg: "var(--shadow-lg)",
        nav: "0 10px 30px rgb(var(--c-deep) / .35)",
      },
      transitionTimingFunction: { out: "cubic-bezier(.22,1,.36,1)" },
      keyframes: {
        "fade-in": { from: { opacity: 0 }, to: { opacity: 1 } },
        "fade-up": { from: { opacity: 0, transform: "translateY(12px)" }, to: { opacity: 1, transform: "none" } },
        "scale-in": { from: { opacity: 0, transform: "scale(.96)" }, to: { opacity: 1, transform: "none" } },
        "slide-up": { from: { transform: "translateY(100%)" }, to: { transform: "none" } },
        "slide-in": { from: { transform: "translateX(100%)" }, to: { transform: "none" } },
        "toast-in": {
          from: { opacity: 0, transform: "translateY(-20px) scale(.96)" },
          to: { opacity: 1, transform: "none" },
        },
        "page-up": { from: { opacity: 0, transform: "translateY(48px)" }, to: { opacity: 1, transform: "none" } },
        pop: {
          from: { opacity: 0, transform: "scale(.5)" },
          "60%": { transform: "scale(1.12)" },
          to: { opacity: 1, transform: "none" },
        },
        shimmer: { "100%": { transform: "translateX(100%)" } },
      },
      animation: {
        "fade-in": "fade-in .2s ease-out both",
        "fade-up": "fade-up .45s cubic-bezier(.22,1,.36,1) both",
        "scale-in": "scale-in .2s cubic-bezier(.22,1,.36,1) both",
        "slide-up": "slide-up .3s cubic-bezier(.22,1,.36,1) both",
        "slide-in": "slide-in .3s cubic-bezier(.22,1,.36,1) both",
        "page-up": "page-up .38s cubic-bezier(.22,1,.36,1) backwards",
        pop: "pop .32s ease-out backwards",
        "toast-in": "toast-in .25s cubic-bezier(.22,1,.36,1) both",
      },
    },
  },
  plugins: [],
};
