// Color mappings copied from colors.css since CSS variables don't work in OG images
// Separate file for onboarding checklist
export const centerColorMap = {
  dvac: {
    header: 'hsl(0 0% 100%)',
    headerForeground: 'hsl(240 10% 3.9%)',
  },
  msac: {
    header: 'hsl(210 8% 10%)',
    headerForeground: 'hsl(0 0% 90%)',
  },
  nwac: {
    header: 'hsl(217 62% 21%)',
    headerForeground: 'hsl(193 42% 74%)',
  },
  pac: {
    header: 'hsl(199 70% 16%)',
    headerForeground: 'hsl(193 45% 77%)',
  },
  sac: {
    header: 'hsl(0 2% 21%)',
    headerForeground: 'hsl(204 66% 86%)',
  },
  snfac: {
    header: 'hsl(0 0% 100%)',
    headerForeground: 'hsl(240 10% 3.9%)',
  },
  ewyaix: {
    header: 'hsl(20 50% 9%)',
    headerForeground: 'hsl(30 20% 96%)',
  },
  nysac: {
    header: 'hsl(137 29% 19%)',
    headerForeground: 'hsl(0 0% 100%)',
  },
  default: {
    header: 'hsl(0 0% 100%)',
    headerForeground: 'hsl(240 10% 3.9%)',
  },
}

export const isKnownCenter = (c: string): c is keyof typeof centerColorMap => c in centerColorMap
