import { GoogleGenAI } from "@google/genai";
import * as fs from "fs";
import * as path from "path";

// Initialize Gemini client for image generation and vision analysis
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

const GOOGLE_CLOUD_PROJECT_ID = process.env.GOOGLE_CLOUD_PROJECT_ID || "";
const VERTEX_AI_LOCATION = "us-central1";

export interface VisionAnalysisResult {
  description: string;
  styleElements: string[];
  motifs: string[];
  structure: string;
  lineStyle?: string;
  coloringTechnique?: string;
  labelStyle?: string;
  gemstoneRendering?: string;
  backgroundStyle?: string;
}

export interface DesignContext {
  category: string;
  theme: string;
  motifs: string[];
  stones: string[];
  materialRatio: string;
  customNotes?: string;
  similarDesigns?: VisionAnalysisResult[];
}

// Analyze reference image using Gemini Vision
export async function analyzeReferenceImage(
  base64Image: string,
): Promise<VisionAnalysisResult> {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: [
        {
          role: "user",
          parts: [
            {
              inlineData: {
                data: base64Image,
                mimeType: "image/jpeg",
              },
            },
            {
              text: `You are an expert jewellery design analyst. Analyze this jewellery design sketch image and extract detailed style information:

1. description: A detailed description of the design
2. styleElements: List of style elements (line weight, shading technique, rendering style)
3. motifs: Motifs present (nature, geometric, celestial, etc.)
4. structure: Structural elements (symmetry, layout, pendant style, layering)
5. lineStyle: Describe the line quality (e.g., "fine pencil lines in soft brown", "thin gold-toned outlines", "delicate hand-drawn strokes")
6. coloringTechnique: How colors are applied (e.g., "soft watercolor washes", "light colored pencil shading", "pastel fills")
7. labelStyle: If there are text labels, describe them (e.g., "cursive brown handwriting with thin pointing lines", "none")
8. gemstoneRendering: How gemstones are drawn (e.g., "polki as irregular white shapes with subtle facets", "rubies as soft pink ovals")
9. backgroundStyle: Background description (e.g., "pure white paper", "aged cream/beige paper", "vintage textured")

Respond in JSON format: { "description": string, "styleElements": string[], "motifs": string[], "structure": string, "lineStyle": string, "coloringTechnique": string, "labelStyle": string, "gemstoneRendering": string, "backgroundStyle": string }`,
            },
          ],
        },
      ],
      config: {
        responseMimeType: "application/json",
      },
    });

    // Extract text from response candidates
    let responseText = "";
    if (response.candidates && response.candidates[0]?.content?.parts) {
      for (const part of response.candidates[0].content.parts) {
        if (part.text) {
          responseText = part.text;
          break;
        }
      }
    }

    if (!responseText) {
      throw new Error("No text response from Gemini Vision");
    }

    const result = JSON.parse(responseText);
    return result as VisionAnalysisResult;
  } catch (error: any) {
    throw new Error(`Failed to analyze image with Gemini: ${error.message}`);
  }
}

// Generate text embedding using Gemini API (works with API key, no GCP auth needed)
// Using gemini-embedding-001 which produces 3072-dimension vectors (text-embedding-004 was deprecated Jan 14, 2026)
export async function generateTextEmbedding(text: string): Promise<number[]> {
  try {
    const response = await ai.models.embedContent({
      model: "gemini-embedding-001",
      contents: text,
    });

    if (
      response.embeddings &&
      response.embeddings.length > 0 &&
      response.embeddings[0].values
    ) {
      const embedding = response.embeddings[0].values;
      console.log(
        `Generated text embedding with ${embedding.length} dimensions`,
      );
      return embedding;
    }

    throw new Error("No embedding returned from Gemini");
  } catch (error: any) {
    throw new Error(`Failed to generate text embedding: ${error.message}`);
  }
}

// Generate image embedding by first analyzing the image, then embedding the description
export async function generateImageEmbedding(
  imageBase64: string,
): Promise<number[]> {
  try {
    // First analyze the image to get a rich text description
    const analysis = await analyzeReferenceImage(imageBase64);

    // Create a comprehensive text representation for embedding
    const embeddingText = `${analysis.description} Style: ${analysis.styleElements.join(", ")}. Motifs: ${analysis.motifs.join(", ")}. Structure: ${analysis.structure}`;

    // Generate embedding from the text description
    return generateTextEmbedding(embeddingText);
  } catch (error: any) {
    throw new Error(`Failed to generate image embedding: ${error.message}`);
  }
}

// Build context from design request and similar references (for sketch plan)
export function buildDesignContext(
  request: DesignContext,
  brandRules: string,
): string {
  let context = `${brandRules}\n\n`;

  context += `DESIGN REQUEST:\n`;
  context += `Category: ${request.category}\n`;
  context += `Theme: ${request.theme}\n`;
  context += `Motifs: ${request.motifs.join(", ")}\n`;
  context += `Material Ratio: ${request.materialRatio}\n`;

  if (request.customNotes) {
    context += `Custom Notes: ${request.customNotes}\n`;
  }

  if (request.similarDesigns && request.similarDesigns.length > 0) {
    context += `\nSIMILAR REFERENCE DESIGNS:\n`;
    request.similarDesigns.forEach((design, idx) => {
      context += `\nReference ${idx + 1}:\n`;
      context += `Description: ${design.description}\n`;
      context += `Style Elements: ${design.styleElements.join(", ")}\n`;
      context += `Motifs: ${design.motifs.join(", ")}\n`;
      context += `Structure: ${design.structure}\n`;
    });
  }

  return context;
}

// Build a comprehensive prompt for image generation with RAG-enhanced style transfer
export function buildImagePrompt(request: DesignContext): string {
  // Use exactly what the user selected for stones
  let stonesList = request.stones && request.stones.length > 0 ? [...request.stones] : ["Polki", "Ruby", "Emerald"];
  
  // Ensure Polki is always included (add if not present)
  if (!stonesList.map(s => s.toLowerCase()).includes("polki")) {
    stonesList.unshift("Polki");
  }
  
  // Determine if this is a pure Polki design (only Polki selected)
  const isPurePolki = stonesList.length === 1 && stonesList[0].toLowerCase() === "polki";

  // Extract detailed style information from similar designs in the reference library
  let styleDetails = {
    lineStyle: "fine pencil linework in soft brown/gold tones",
    coloringTechnique: "soft watercolor washes with light colored-pencil shading",
    labelStyle: "cursive brown handwriting with thin pointing lines",
    gemstoneRendering: isPurePolki 
      ? "ONLY polki stones - irregular white/off-white uncut diamonds inlaid in gold kundan bezels, NO colored gemstones"
      : "polki as irregular white/off-white shapes inlaid in gold kundan bezels (must cover 50%+ of gemstone areas), colored stones as soft watercolor fills in accent drops",
    backgroundStyle: "pure white paper"
  };
  
  // Override defaults with actual reference library style if available (but NOT for pure polki designs)
  if (request.similarDesigns && request.similarDesigns.length > 0 && !isPurePolki) {
    const refDesign = request.similarDesigns[0];
    if (refDesign.lineStyle) styleDetails.lineStyle = refDesign.lineStyle;
    if (refDesign.coloringTechnique) styleDetails.coloringTechnique = refDesign.coloringTechnique;
    if (refDesign.labelStyle) styleDetails.labelStyle = refDesign.labelStyle;
    if (refDesign.gemstoneRendering) styleDetails.gemstoneRendering = refDesign.gemstoneRendering;
    if (refDesign.backgroundStyle) styleDetails.backgroundStyle = refDesign.backgroundStyle;
  }
  
  // Build style inspiration from multiple references
  let motifInspiration = "";
  if (request.similarDesigns && request.similarDesigns.length > 0) {
    const refMotifs: string[] = [];
    request.similarDesigns.forEach((design) => {
      if (design.motifs && design.motifs.length > 0) {
        refMotifs.push(...design.motifs);
      }
    });
    if (refMotifs.length > 0) {
      const uniqueMotifs = Array.from(new Set(refMotifs)).slice(0, 5);
      motifInspiration = ` Reference designs feature: ${uniqueMotifs.join(", ")}.`;
    }
  }
  
  const motifsList = request.motifs.slice(0, 5);
  
  // Build layout and composition rules based on category
  const categoryLower = request.category.toLowerCase();
  const isNecklaceSet = categoryLower.includes("necklace set") || categoryLower.includes("necklace_set");
  const isSet = categoryLower.includes("set");
  
  // Lead with HARD CONSTRAINTS first (most important rules)
  let hardConstraints = `
===== MANDATORY CONSTRAINTS (MUST FOLLOW) =====
1. SAFE ZONE: Keep ALL elements at least 12% away from every edge. The design should occupy maximum 75% of the canvas, centered with generous whitespace margins. Do NOT let any part of the design touch or exit the frame.
2. COMPLETE DESIGN: The ENTIRE jewellery piece must be fully visible - every hook, chain end, pendant bottom, earring tip must be completely shown. If any element approaches the edge, SHRINK the entire composition.
3. NO CROPPING: ZERO tolerance for cutoffs. Check: Is the necklace clasp visible at top? Are ALL earring hooks and drops complete? Is the pendant bottom fully shown? If ANY part would be cropped, make the design SMALLER.
4. GOLD MINIMIZATION (THE "INVISIBLE" RULE): 
   - Gold must be strictly limited to the structural framework ONLY.
   - The "walls" of gold between Polki stones must be hairline-thin.
   - Every millimeter of the gold framework must be encrusted with tiny, micro-Polki accents. 
   - Visual Goal: A continuous surface of Polki stones where the gold is merely a shimmering outline. 
   - NO solid gold plates, NO thick bands, NO visible flat gold surfaces.`;

  if (isNecklaceSet) {
    hardConstraints += `
5. EARRING COUNT: EXACTLY 2 EARRINGS TOTAL. NOT 3, NOT 4, ONLY 2.
   - ONE earring on the LEFT side of the necklace
   - ONE earring on the RIGHT side of the necklace
   - These are a MATCHING PAIR. Do NOT add extra earrings.
6. LAYOUT ANCHORING FOR NECKLACE SET:
   - TOP ZONE (10-20% from top): Necklace chain/clasp - must be FULLY visible
   - MIDDLE ZONE (25-75%): Main necklace body and pendant - centered
   - BOTTOM ZONE (75-90%): Pendant drops and earring bottoms - must be COMPLETE with space below
   - LEFT ZONE (10-30%): Left earring - fully visible from hook to bottom drop
   - RIGHT ZONE (70-90%): Right earring - fully visible from hook to bottom drop`;
  } else if (isSet) {
    hardConstraints += `
5. EARRING COUNT: If earrings are included, show EXACTLY 2 (one matching pair).
6. LAYOUT: Ensure ALL pieces are complete with generous margins. Every hook, drop, and pendant tip must be fully visible.`;
  } else {
    hardConstraints += `
5. LAYOUT: Center the piece with generous margins. Every edge of the jewellery must be fully visible with whitespace around it.`;
  }

  const prompt = `${hardConstraints}
===== END MANDATORY CONSTRAINTS =====

Create a FLAT FRONT-VIEW technical jewellery design sketch of a traditional Indian ${request.category}.

DESIGN ELEMENTS:
- Motifs: ${motifsList.join(", ")}
- Gemstones: ${stonesList.join(", ")}
${isPurePolki 
    ? `- PURE POLKI DESIGN: This design uses ONLY Polki stones (uncut diamonds). NO colored gemstones allowed - no rubies, emeralds, sapphires, or any other colored stones. 100% Polki inlaid in gold kundan-style bezels. The entire design should feature white/off-white polki stones set in gold.`
    : `- POLKI DOMINANCE RULE: Polki stones (uncut diamonds) must cover MORE THAN 50% of all gemstone areas. Polki MUST be inlaid into gold kundan-style bezels. Other gemstones (${stonesList.filter(s => s.toLowerCase() !== 'polki').join(', ')}) may appear as accent drops or border elements, but polki dominates the main structure.`}${motifInspiration}

VISUAL STYLE:
- View: Flat orthographic front view (not angled, not photographed)
- Background: Pure white (#FFFFFF), no texture, no shadows
- Lines: ${styleDetails.lineStyle}
- Coloring: ${styleDetails.coloringTechnique}
- Gemstones: ${styleDetails.gemstoneRendering}

DO NOT add any text labels, annotations, or handwriting to the design. Generate a CLEAN design without any labels.

NO signatures, watermarks, prices, or category text.

FINAL CHECK: Before generating, verify the design will be COMPLETE with NO parts cut off. Every earring hook, pendant drop, and chain end must be fully visible with whitespace margins around the entire composition.${request.customNotes ? ` ${request.customNotes}` : ""}`;

  return prompt;
}

// Generate jewellery sketch using Gemini 3 Pro Image Preview (superior text rendering and reasoning)
export async function generateJewellerySketch(prompt: string): Promise<string> {
  try {
    // Use Gemini 3 Pro Image Preview for best text rendering and multi-turn reasoning
    const response = await ai.models.generateContent({
      model: "gemini-3-pro-image-preview",
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      config: {
        responseModalities: ["IMAGE", "TEXT"],
      },
    });

    if (!response.candidates || response.candidates.length === 0) {
      throw new Error("No response from Gemini 3 Pro Image");
    }

    const candidate = response.candidates[0];
    if (!candidate.content || !candidate.content.parts) {
      throw new Error("No content in Gemini 3 Pro Image response");
    }

    // Find the image part in the response
    let imageData: Buffer | null = null;
    for (const part of candidate.content.parts) {
      if (part.inlineData && part.inlineData.data) {
        imageData = Buffer.from(part.inlineData.data, "base64");
        break;
      }
    }

    if (!imageData) {
      throw new Error("No image data in Gemini 3 Pro Image response");
    }

    // Save the image to uploads directory and return the path
    const timestamp = Date.now();
    const filename = `generated_${timestamp}.png`;
    const filepath = path.join("uploads", filename);

    fs.writeFileSync(filepath, imageData);

    // Return the URL path that the frontend can access
    return `/uploads/${filename}`;
  } catch (error: any) {
    throw new Error(`Failed to generate image with Gemini 3 Pro: ${error.message}`);
  }
}

// Edit an existing jewellery sketch using Gemini image-to-image
export async function editJewellerySketch(
  sourceImagePath: string,
  editPrompt: string,
): Promise<string> {
  try {
    // Read the source image from disk
    const fullPath = sourceImagePath.startsWith("/uploads/")
      ? path.join(".", sourceImagePath)
      : sourceImagePath;

    if (!fs.existsSync(fullPath)) {
      throw new Error(`Source image not found: ${fullPath}`);
    }

    const imageBuffer = fs.readFileSync(fullPath);
    const base64Image = imageBuffer.toString("base64");

    // Build the edit prompt with style preservation
    const fullPrompt = `You are editing an existing jewellery design sketch. 

CRITICAL LAYOUT RULES:
- Keep ALL elements at least 12% away from every edge
- The ENTIRE design must be COMPLETE - no cropping, no cutoffs
- If any part would be cut off, SHRINK the entire composition to fit with margins

Keep the same artistic style: Traditional Indian jewellery design sketch on a clean white background, thin clean pencil outlines in soft brown. 

GOLD MINIMIZATION: Gold must be strictly limited to hairline-thin structural walls between stones. Every millimeter of gold should be encrusted with micro-Polki accents. Visual goal: A continuous Polki surface where gold is merely a shimmering outline. NO solid gold plates, thick bands, or flat gold surfaces. Colored gemstones appear only as small accent drops.

EDIT REQUEST: ${editPrompt}

Apply the requested changes while maintaining the overall design aesthetic and style. Ensure the edited design remains COMPLETE with generous margins - no elements touching or exiting the frame.`;

    // Use Gemini 3 Pro Image Preview with the source image and edit instructions
    const response = await ai.models.generateContent({
      model: "gemini-3-pro-image-preview",
      contents: [
        {
          role: "user",
          parts: [
            {
              inlineData: {
                data: base64Image,
                mimeType: "image/png",
              },
            },
            { text: fullPrompt },
          ],
        },
      ],
      config: {
        responseModalities: ["TEXT", "IMAGE"],
      },
    });

    const candidates = response.candidates;
    if (!candidates || candidates.length === 0) {
      throw new Error("No response candidates from Gemini");
    }

    const content = candidates[0].content;
    if (!content || !content.parts) {
      throw new Error("No content parts in Gemini response");
    }

    // Find the image part in the response
    for (const part of content.parts) {
      if (part.inlineData && part.inlineData.data) {
        const timestamp = Date.now();
        const filename = `edited_${timestamp}.png`;
        const filepath = path.join("uploads", filename);

        const imageData = Buffer.from(part.inlineData.data, "base64");
        fs.writeFileSync(filepath, imageData);

        return `/uploads/${filename}`;
      }
    }

    throw new Error("No image data in Gemini edit response");
  } catch (error: any) {
    throw new Error(`Failed to edit image with Gemini: ${error.message}`);
  }
}

// Interface for stone location detection
export interface StoneLocation {
  stoneName: string;
  x: number; // percentage from left (0-100)
  y: number; // percentage from top (0-100)
}

// Analyze generated image to detect stone locations for labeling
export async function analyzeImageForStoneLocations(
  imagePath: string,
  stonesList: string[]
): Promise<StoneLocation[]> {
  try {
    // Read the image file and convert to base64
    const fullPath = imagePath.startsWith('/') ? `.${imagePath}` : imagePath;
    const imageBuffer = fs.readFileSync(fullPath);
    const base64Image = imageBuffer.toString('base64');

    const stonesListStr = stonesList.join(", ");
    
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: [
        {
          role: "user",
          parts: [
            {
              inlineData: {
                data: base64Image,
                mimeType: "image/png",
              },
            },
            {
              text: `Analyze this jewellery design image and identify the locations of these gemstones: ${stonesListStr}

For each stone type that you can identify in the image, provide:
1. stoneName: The name of the stone (must be one of: ${stonesListStr})
2. x: The horizontal position as a percentage from the left edge (0-100)
3. y: The vertical position as a percentage from the top edge (0-100)

Important:
- Only identify stones that are CLEARLY visible in the image
- Position should point to the CENTER of a visible instance of that stone
- If a stone type appears multiple times, pick ONE clear instance
- If a stone type is not visible, do not include it
- Polki stones are irregular white/off-white uncut diamonds
- Look for colored gems matching the stone names

Respond in JSON format: { "stones": [{ "stoneName": string, "x": number, "y": number }] }`,
            },
          ],
        },
      ],
      config: {
        responseMimeType: "application/json",
      },
    });

    let responseText = "";
    if (response.candidates && response.candidates[0]?.content?.parts) {
      for (const part of response.candidates[0].content.parts) {
        if (part.text) {
          responseText = part.text;
          break;
        }
      }
    }

    if (!responseText) {
      console.log("No response from stone detection, returning empty array");
      return [];
    }

    const result = JSON.parse(responseText);
    return result.stones || [];
  } catch (error: any) {
    console.error(`Failed to analyze image for stones: ${error.message}`);
    return []; // Return empty array on error, don't fail the whole process
  }
}

// Add labels to an image using Sharp
export async function addLabelsToImage(
  imagePath: string,
  stoneLocations: StoneLocation[]
): Promise<string> {
  const sharp = require('sharp');
  
  try {
    const fullPath = imagePath.startsWith('/') ? `.${imagePath}` : imagePath;
    
    // Get image dimensions
    const metadata = await sharp(fullPath).metadata();
    const width = metadata.width || 1024;
    const height = metadata.height || 1024;
    
    if (stoneLocations.length === 0) {
      // No labels to add, return original image
      return imagePath;
    }

    // Create SVG overlay with labels
    let svgLabels = `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
      <style>
        .label-text { 
          font-family: 'Georgia', 'Times New Roman', serif; 
          font-size: 24px; 
          font-style: italic;
          fill: #000000; 
        }
        .label-line { 
          stroke: #000000; 
          stroke-width: 1.5; 
          fill: none;
        }
      </style>`;

    stoneLocations.forEach((stone, index) => {
      // Convert percentage to pixels
      const stoneX = Math.round((stone.x / 100) * width);
      const stoneY = Math.round((stone.y / 100) * height);
      
      // Calculate label position (offset from stone)
      // Alternate sides to avoid overlap
      const isLeftSide = stone.x < 50;
      const labelOffsetX = isLeftSide ? -80 : 80;
      const labelOffsetY = (index % 3 - 1) * 40; // Stagger vertically
      
      const labelX = Math.max(60, Math.min(width - 100, stoneX + labelOffsetX));
      const labelY = Math.max(30, Math.min(height - 30, stoneY + labelOffsetY));
      
      // Draw line from label to stone
      svgLabels += `
        <line class="label-line" x1="${labelX}" y1="${labelY}" x2="${stoneX}" y2="${stoneY}" />
        <text class="label-text" x="${labelX}" y="${labelY - 5}" text-anchor="${isLeftSide ? 'end' : 'start'}">${stone.stoneName}</text>`;
    });

    svgLabels += `</svg>`;

    // Composite the SVG overlay onto the image
    const timestamp = Date.now();
    const labeledFilename = `labeled_${timestamp}.png`;
    const labeledPath = path.join("uploads", labeledFilename);

    await sharp(fullPath)
      .composite([{
        input: Buffer.from(svgLabels),
        top: 0,
        left: 0,
      }])
      .toFile(labeledPath);

    return `/uploads/${labeledFilename}`;
  } catch (error: any) {
    console.error(`Failed to add labels to image: ${error.message}`);
    // Return original image if labeling fails
    return imagePath;
  }
}
