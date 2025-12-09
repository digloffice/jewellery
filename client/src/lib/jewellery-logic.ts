export type DesignRequest = {
  category: string;
  theme: string;
  motifs: string[];
  materialRatio: string;
  customNotes?: string;
  referenceImage?: string; // Just a placeholder for the logic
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

  // 1. Construct the Sketch Plan
  let sketchPlan = `Create a design for a **${category}** following the **${theme}** theme.\n\n`;
  
  sketchPlan += `**Structure & Layout:**\n`;
  if (category.toLowerCase().includes('necklace') || category.toLowerCase().includes('choker')) {
    sketchPlan += `- Ensure the piece sits naturally on the neck curve (2D front view).\n`;
    sketchPlan += `- Maintain symmetry unless specified otherwise.\n`;
  }
  sketchPlan += `- Use ${materialRatio} layout style.\n`;
  
  sketchPlan += `\n**Motifs & Elements:**\n`;
  sketchPlan += `- Integrate the following motifs: ${motifs.join(', ')}.\n`;
  
  if (theme === 'Modern CLO' && (motifs.includes('Peacock') || motifs.includes('Parrot') || motifs.includes('Elephant'))) {
    sketchPlan += `- WARNING: Animals/Birds are NOT allowed in CLO designs. Converting to abstract interpretation of these forms.\n`;
  }

  sketchPlan += `\n**Artistic Style:**\n`;
  sketchPlan += `- Use thin, clean pencil-like outlines (soft brown/gold).\n`;
  sketchPlan += `- Polki stones should look like soft white rounded bubbles.\n`;
  sketchPlan += `- Use pastel coloring for gemstones (pink, mint, light blue) with gentle shading.\n`;

  if (customNotes) {
    sketchPlan += `\n**User Notes:**\n- ${customNotes}\n`;
  }

  // 2. Construct the Image Generation Prompt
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
  "Choker Set", "Necklace Set", "Long Necklace Set", "Earrings", "Bangles", 
  "Rings", "Hathphool", "Maangtika", "Nath", "Kalangi", "Brooch", "Lapel Pin"
];

export const THEMES = [
  "Indian Heritage", "Modern", "Contemporary Luxury", "Bridal", "Bridal-Lite", "Festive", "Event"
];

export const MOTIFS = [
  "Lotus", "Paan", "Leaves", "Paisley", "Flowers", 
  "Geometric", "Ovals", "Marquise", "Domes", "Arches", "Pears", "Jaali",
  "Crescent Moon", "Peacock", "Parrot", "Elephant", "Butterfly"
];

export const MATERIAL_RATIOS = [
  "Polki-Intensive (Bold shapes, bigger stones, dense)",
  "Stone-Intensive (Lighter detailing, airy spacing)"
];
