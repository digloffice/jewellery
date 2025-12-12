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
export async function generateTextEmbedding(text: string): Promise<number[]> {
  try {
    const response = await ai.models.embedContent({
      model: "text-embedding-004",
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
  // Extract detailed style information from similar designs in the reference library
  let styleDetails = {
    lineStyle: "fine pencil linework in soft brown/gold tones",
    coloringTechnique: "soft watercolor washes with light colored-pencil shading",
    labelStyle: "cursive brown handwriting with thin pointing lines",
    gemstoneRendering: "polki as irregular white shapes, colored stones as soft watercolor fills",
    backgroundStyle: "pure white paper"
  };
  
  // Override defaults with actual reference library style if available
  if (request.similarDesigns && request.similarDesigns.length > 0) {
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

  const stonesList = request.stones && request.stones.length > 0 ? request.stones : ["Polki", "Ruby", "Emerald"];
  const motifsList = request.motifs.slice(0, 5);
  
  // Add category-specific instructions
  let categorySpecificRules = "";
  const categoryLower = request.category.toLowerCase();
  if (categoryLower.includes("necklace set") || categoryLower.includes("necklace_set")) {
    categorySpecificRules = "\n- IMPORTANT: A necklace set includes EXACTLY ONE necklace and EXACTLY TWO matching earrings (one pair). Do NOT draw more than 2 earrings.";
  } else if (categoryLower.includes("set")) {
    categorySpecificRules = "\n- For sets with earrings, include EXACTLY TWO earrings (one matching pair).";
  }

  const prompt = `FLAT FRONT-VIEW technical jewellery design sketch of a traditional Indian ${request.category}. The design features ${motifsList.join(" and ")} motifs with ${stonesList.join(", ")} gemstones.${motifInspiration}

CRITICAL REQUIREMENTS:
- VIEW: Flat front-view orthographic illustration, NOT at an angle, NOT photographed on a surface
- BACKGROUND: Pure solid white background (#FFFFFF), NO aged paper, NO texture, NO shadows, NO surface
- NO signatures, NO watermarks, NO artist names, NO dates anywhere in the image${categorySpecificRules}

ARTISTIC STYLE:
- Lines: ${styleDetails.lineStyle}
- Coloring: ${styleDetails.coloringTechnique}
- Gemstones: ${styleDetails.gemstoneRendering}

LABELING REQUIREMENTS (CRITICAL):
- Use elegant cursive handwriting in PURE BLACK (#000000) ink
- Draw thin black pointing lines from each label to the element
- ACCURACY IS ESSENTIAL: Each label must point to the CORRECT element type
  * Stone labels (${stonesList.join(", ")}): Point ONLY to the actual gemstones, identify by color/shape
  * Motif labels (${motifsList.join(", ")}): Point ONLY to the decorative motif patterns, NOT to stones
- ${stonesList.map(s => `"${s}"`).join(", ")} = gemstones (colored/faceted elements)
- ${motifsList.map(m => `"${m}"`).join(", ")} = decorative patterns/shapes in the metalwork
- Do NOT mislabel: A lotus motif is the FLOWER SHAPE in gold, not a purple stone
- Place labels around the outer edges with lines pointing precisely to each element
- Verify each label points to the correct type before finalizing

Professional jewellery designer catalog illustration. Do NOT include any text for price, theme, occasion, category, or designer signature.${request.customNotes ? ` ${request.customNotes}` : ""}`;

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
Keep the same artistic style: Traditional Indian jewellery design sketch on a clean white background, thin clean pencil outlines in soft brown, white polki stones, pastel colored gemstones, with stone labels in clear simple handwriting using black ink (NOT cursive).

EDIT REQUEST: ${editPrompt}

Apply the requested changes while maintaining the overall design aesthetic and style. Keep the stone labels updated if stones change. Labels must use clear, legible print-style handwriting in black.`;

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
