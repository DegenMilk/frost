import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: {
        "2xl": "1400px",
      },
    },
    extend: {
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "sans-serif"],
        display: ["var(--font-rajdhani)", "system-ui", "sans-serif"],
      },
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        /* Neon Ice custom colors */
        neon: {
          cyan: "#00f5ff",
          magenta: "#ff00f5",
          blue: "#0066ff",
          pink: "#ff3399",
          purple: "#9933ff",
        },
        ice: {
          50: "#f0fcff",
          100: "#e0f7ff",
          200: "#b8f0ff",
          300: "#7ae5ff",
          400: "#33d6ff",
          500: "#00c8ff",
          600: "#00a3e0",
          700: "#0080b3",
          800: "#006080",
          900: "#00404d",
          950: "#002029",
        },
        frost: {
          50: "#faf5ff",
          100: "#f3e8ff",
          200: "#e9d5ff",
          300: "#d8b4fe",
          400: "#c084fc",
          500: "#a855f7",
          600: "#9333ea",
          700: "#7c22ce",
          800: "#6b21a8",
          900: "#581c87",
          950: "#3b0764",
        },
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      keyframes: {
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
        "neon-pulse": {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0.5" },
        },
        "glow-pulse": {
          "0%, 100%": {
            boxShadow: "0 0 20px hsla(185, 100%, 50%, 0.5), 0 0 40px hsla(185, 100%, 50%, 0.3)",
          },
          "50%": {
            boxShadow: "0 0 30px hsla(185, 100%, 50%, 0.7), 0 0 60px hsla(185, 100%, 50%, 0.4)",
          },
        },
        shimmer: {
          "0%": { backgroundPosition: "-200% 0" },
          "100%": { backgroundPosition: "200% 0" },
        },
        "border-flow": {
          "0%, 100%": { backgroundPosition: "0% 50%" },
          "50%": { backgroundPosition: "100% 50%" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
        "neon-pulse": "neon-pulse 2s ease-in-out infinite",
        "glow-pulse": "glow-pulse 3s ease-in-out infinite",
        shimmer: "shimmer 3s ease-in-out infinite",
        "border-flow": "border-flow 4s ease infinite",
      },
      backgroundImage: {
        "neon-gradient": "linear-gradient(135deg, #00f5ff 0%, #9933ff 50%, #ff00f5 100%)",
        "ice-gradient": "linear-gradient(180deg, #00f5ff 0%, #0066ff 100%)",
        "frost-gradient": "linear-gradient(135deg, #9933ff 0%, #ff00f5 100%)",
      },
      boxShadow: {
        neon: "0 0 20px hsla(185, 100%, 50%, 0.5), 0 0 40px hsla(185, 100%, 50%, 0.3)",
        "neon-lg": "0 0 30px hsla(185, 100%, 50%, 0.6), 0 0 60px hsla(185, 100%, 50%, 0.4)",
        "neon-magenta": "0 0 20px hsla(305, 100%, 50%, 0.5), 0 0 40px hsla(305, 100%, 50%, 0.3)",
        "neon-purple": "0 0 20px hsla(270, 100%, 60%, 0.5), 0 0 40px hsla(270, 100%, 60%, 0.3)",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
};

export default config;
