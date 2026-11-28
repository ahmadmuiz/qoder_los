import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: {
          50: "#f2f6fb",
          100: "#e2ecf7",
          200: "#c3d7ec",
          300: "#94b7db",
          400: "#5f91c5",
          500: "#3d73ad",
          600: "#2c5b92",
          700: "#254a77",
          800: "#1c3a5e",
          900: "#132844",
          950: "#0b1a2e",
        },
        brass: { 400: "#d3b46a", 500: "#c39d45", 600: "#a8812f" },
      },
      fontFamily: {
        sans: ["Inter", "-apple-system", "BlinkMacSystemFont", "Segoe UI", "Roboto", "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      boxShadow: {
        card: "0 1px 2px rgba(11,26,46,.06), 0 1px 3px rgba(11,26,46,.08)",
      },
    },
  },
  plugins: [],
};
export default config;
