const categoryIcons = {
  "audio equipment": "speaker",
  "bundles and packages": "package-variant-closed",
  "cables and adapters": "cable-data",
  "cctv and security": "cctv",
  "cleaning and maintenance supplies": "spray-bottle",
  "consumer electronics": "devices",
  "cooling components": "fan",
  "diy electronics and microcontrollers": "integrated-circuit-chip",
  "furniture and hardware fixtures": "desk",
  "graphics card": "expansion-card",
  "laptop bags and stands": "bag-personal-outline",
  "laptops and desktops": "laptop",
  monitor: "monitor",
  motherboard: "developer-board",
  networking: "router-wireless",
  "office and packaging supplies": "archive-outline",
  "pc case": "desktop-tower",
  peripherals: "mouse-outline",
  "power accessories": "power-socket-us",
  "power supply": "power-plug",
  printer: "printer-outline",
  processor: "cpu-64-bit",
  ram: "memory",
  service: "tools",
  "solar and lighting products": "solar-power",
  storage: "harddisk",
  "vending and coin op machine parts": "cash-register",
} as const;

export function getCategoryIcon(name: string) {
  const key = name.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim();
  if (Object.hasOwn(categoryIcons, key)) {
    return categoryIcons[key as keyof typeof categoryIcons];
  }
}
