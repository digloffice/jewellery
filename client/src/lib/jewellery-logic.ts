export type DesignRequest = {
  category: string;
  theme: string;
  motifs: string[];
  stones: string[];
  materialRatio: string;
  customNotes?: string;
  referenceImage?: string;
};

export type DesignResponse = {
  sketchPlan: string;
  imagePrompt: string;
};

const STYLE_RULES = `
- Thin, clean pencil-like outlines in soft brown or gold.
- White polki stones drawn as soft rounded bubbles.
- Pastel pink or soft pastel gemstones with gentle colored-pencil shading.
- Smooth interior gradients in gems, no sharp edges.
- Pure 2D jewellery drafting style (front view).
- Very clean and elegant aesthetic.
- No dark outlines, no black cartoon lines.
- No realism, no metallic reflections, no photographic lighting.
- No background or shadows.
- Rendering should match hand-drawn jewellery design sheets.
`;

export function generateDesignLogic(request: DesignRequest): DesignResponse {
  const { category, theme, motifs, materialRatio, customNotes } = request;

  let sketchPlan = `Create a design for a **${category}** following the **${theme}** theme.\n\n`;
  
  sketchPlan += `**Structure & Layout:**\n`;
  if (category.toLowerCase().includes('necklace') || category.toLowerCase().includes('choker')) {
    sketchPlan += `- Ensure the piece sits naturally on the neck curve (2D front view).\n`;
    sketchPlan += `- Maintain symmetry unless specified otherwise.\n`;
  }
  sketchPlan += `- Use ${materialRatio} layout style.\n`;
  
  sketchPlan += `\n**Motifs & Elements:**\n`;
  sketchPlan += `- Integrate the following motifs: ${motifs.join(', ')}.\n`;
  
  if (theme === 'CLO' && motifs.some(m => MOTIF_GROUPS["Animal & Birds"].includes(m))) {
    sketchPlan += `- WARNING: Animals/Birds are NOT allowed in CLO designs. Converting to abstract interpretation.\n`;
  }

  sketchPlan += `\n**Artistic Style:**\n`;
  sketchPlan += `- Use thin, clean pencil-like outlines (soft brown/gold).\n`;
  sketchPlan += `- Polki stones should look like soft white rounded bubbles.\n`;
  sketchPlan += `- Use pastel coloring for gemstones (pink, mint, light blue) with gentle shading.\n`;

  if (customNotes) {
    sketchPlan += `\n**User Notes:**\n- ${customNotes}\n`;
  }

  let prompt = `Jewellery design sketch of a ${category}, ${theme} style. `;
  
  prompt += `Motifs: ${motifs.join(', ')}. `;
  prompt += `Layout: ${materialRatio}. `;
  
  if (customNotes) {
    prompt += `Details: ${customNotes}. `;
  }

  prompt += `Style: Thin clean pencil outlines in soft brown, white polki stones as rounded bubbles, pastel pink and green gemstones with gentle colored-pencil shading. Pure 2D drafting style, front view on white paper. No dark outlines, no black lines, no realism, no photographic metal, no shadows. Elegant, high-quality hand-drawn sketch.`;

  return {
    sketchPlan,
    imagePrompt: prompt
  };
}

export const CATEGORIES = [
  "Long Necklace Set", "Choker", "Necklace", "Bangle", "Hathphool", 
  "Bracelet", "Ring", "Kantha", "Brooch", "Kalangi", 
  "Ear Extensions", "Maangtika", "Sheesh Patti", "Buttons", "Nath", "Lapel Pin"
];

// Theme definitions with display names and prompt-friendly values (without abbreviations)
export const THEME_OPTIONS = [
  { display: "Wearable - Daily (WRD)", value: "Wearable Daily" },
  { display: "Wearable - Occasional (WRO)", value: "Wearable Occasional" },
  { display: "Collectable - Occasional (CLO)", value: "Collectable Occasional" },
  { display: "Solitaire - Daily (SOLD)", value: "Solitaire Daily" },
  { display: "Solitaire - Occasional (SOLO)", value: "Solitaire Occasional" },
  { display: "Solitaire - Premium (SOLP)", value: "Solitaire Premium" },
  { display: "Bridal - Classic (BRC)", value: "Bridal Classic" },
  { display: "Bridal - Premium (BRP)", value: "Bridal Premium" },
  { display: "Bridal - Unique (BRU)", value: "Bridal Unique" },
];

// Keep THEMES array for backward compatibility (used for display)
export const THEMES = THEME_OPTIONS.map(t => t.display);

// Helper to get prompt-friendly theme value from display name
export function getThemePromptValue(displayName: string): string {
  const theme = THEME_OPTIONS.find(t => t.display === displayName);
  return theme ? theme.value : displayName;
}

export const MOTIF_GROUPS: Record<string, string[]> = {
  "Nature-Inspired": ["Lotus", "Paan", "Paisley", "Leaves", "Cluster Flowers"],
  "Animal & Birds": ["Swan", "Parrot", "Peacock", "Elephant", "Butterfly"],
  "Contemporary Luxury": ["Art Deco", "Scallop", "Ribbons", "Jaali Pattern"],
  "Forms & Shapes": ["Geometric", "Ovals", "Marquise", "Domes & Arches", "Curves", "Pears"],
  "Celestial & Spiritual": ["Crescent Moon", "Om", "Kalash"]
};

export const MOTIFS = Object.values(MOTIF_GROUPS).flat();

export const PRICE_RANGE_OPTIONS = [
  { display: "Up to 8 Lakhs", value: "Up to 8 Lakhs - Polki-filled design with gold as thin bezels only" },
  { display: "15+ Lakhs", value: "15+ Lakhs Premium - Dense polki coverage with intricate kundan work, gold visible only as fine bezels" },
];

export const MATERIAL_RATIOS = PRICE_RANGE_OPTIONS.map(p => p.display);

export function getPriceRangePromptValue(displayName: string): string {
  const priceRange = PRICE_RANGE_OPTIONS.find(p => p.display === displayName);
  return priceRange ? priceRange.value : displayName;
}

export const STONES = [
  "Polki",
  "Emerald",
  "Rubies", 
  "Sapphires",
  "Pink Tourmaline",
  "Navratna",
  "Amethyst"
];

export const PRICE_RANGES = [
  "Up to 8L", "15L+", "Premium"
];
