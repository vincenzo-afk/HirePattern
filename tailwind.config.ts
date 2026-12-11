import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: { DEFAULT: "#08090A", 2: "#0F1011", 3: "#161718", 4: "#191A1B" },    // canvas, surface 1, surface 2, elevated
        line: { DEFAULT: "rgba(255,255,255,0.05)", strong: "rgba(255,255,255,0.08)" }, // hairlines
        paper: { DEFAULT: "#F7F8F8", dim: "#D0D6E0", faint: "#8A8F98" },
        signal: { DEFAULT: "#5E6AD2", hover: "#7170FF", ink: "#FFFFFF" },    // brand / primary action
        iris: { DEFAULT: "#828FFF" },                                          // accent TEXT (readable on dark)
        gap: { DEFAULT: "#F2A65A", dim: "#C7853F" },                          // what's missing
        danger: "#EB5757",
      },
      fontFamily: {
        sans: ["var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
      },
      letterSpacing: { label: "0.14em" },
    },
  },
  plugins: [],
};
export default config;
