import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        navy: {
          950: "#0B1022",
          900: "#131A35",
          850: "#182040",
          800: "#1C243E",
          700: "#283358",
        },
        launch: {
          cyan: "#22D1F8",
          blue: "#4E89F6",
          violet: "#8C6EEF",
          buy: "#22D196",
          sell: "#FF4EA3",
          amber: "#F59E0B",
        },
      },
      fontFamily: {
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "Monaco", "Consolas", "monospace"],
      },
    },
  },
  plugins: [],
};

export default config;
