import { GoogleGenAI } from "@google/genai";
import * as fs from "fs";
import * as path from "path";
import sharp from "sharp";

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

  // Always include Polki stone (at least 20% of design)
  let stonesList = request.stones && request.stones.length > 0 ? [...request.stones] : ["Ruby", "Emerald"];
  if (!stonesList.map(s => s.toLowerCase()).includes("polki")) {
    stonesList.unshift("Polki"); // Add Polki at the beginning
  }
  const motifsList = request.motifs.slice(0, 5);
  
  // Build layout and composition rules based on category
  const categoryLower = request.category.toLowerCase();
  const isNecklaceSet = categoryLower.includes("necklace set") || categoryLower.includes("necklace_set");
  const isSet = categoryLower.includes("set");
  
  // Lead with HARD CONSTRAINTS first (most important rules)
  let hardConstraints = `
===== MANDATORY CONSTRAINTS (MUST FOLLOW) =====
1. CANVAS: Use the FULL canvas area. Leave 5% margin on all sides.
2. COMPOSITION: Center the main piece. NO cropping, NO cutoffs at ANY edge.
3. COMPLETE: The ENTIRE design must be visible - full chain, full hooks, full pendant.`;

  if (isNecklaceSet) {
    hardConstraints += `
4. EARRING COUNT: EXACTLY 2 EARRINGS TOTAL. NOT 3, NOT 4, ONLY 2.
   - ONE earring on the LEFT side of the necklace
   - ONE earring on the RIGHT side of the necklace
   - These are a MATCHING PAIR. Do NOT add extra earrings.
5. LAYOUT: Necklace in CENTER, one earring LEFT, one earring RIGHT.`;
  } else if (isSet) {
    hardConstraints += `
4. EARRING COUNT: If earrings are included, show EXACTLY 2 (one matching pair).`;
  }

  const prompt = `${hardConstraints}
===== END MANDATORY CONSTRAINTS =====

Create a FLAT FRONT-VIEW technical jewellery design sketch of a traditional Indian ${request.category}.

DESIGN ELEMENTS:
- Motifs: ${motifsList.join(", ")}
- Gemstones: ${stonesList.join(", ")}
- MANDATORY: Include POLKI stones in at least 20% of the design (uncut diamond/white irregular stones)${motifInspiration}

VISUAL STYLE:
- View: Flat orthographic front view (not angled, not photographed)
- Background: Pure white (#FFFFFF), no texture, no shadows
- Lines: ${styleDetails.lineStyle}
- Coloring: ${styleDetails.coloringTechnique}
- Gemstones: ${styleDetails.gemstoneRendering}

NO labels, NO text, NO signatures, NO watermarks, NO prices on the design itself.
Generate a CLEAN design without any annotations - labels will be added separately.${request.customNotes ? ` ${request.customNotes}` : ""}`;

  return prompt;
}

// Interface for stone label coordinates from Vision analysis
export interface StoneLabelInfo {
  stoneType: string;
  x: number; // Normalized 0-1
  y: number; // Normalized 0-1
  confidence: number;
}

// Analyze generated image to find stone locations for labeling
export async function analyzeImageForStoneLabels(
  imagePath: string,
  stonesList: string[]
): Promise<StoneLabelInfo[]> {
  try {
    const fullPath = imagePath.startsWith("/") ? `.${imagePath}` : imagePath;
    if (!fs.existsSync(fullPath)) {
      console.error(`Image not found for analysis: ${fullPath}`);
      return [];
    }

    const imageBuffer = fs.readFileSync(fullPath);
    const base64Image = imageBuffer.toString("base64");

    const stonesPrompt = stonesList.map(s => `"${s}"`).join(", ");
    
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: [{
        role: "user",
        parts: [
          { inlineData: { data: base64Image, mimeType: "image/png" } },
          { text: `Analyze this jewellery design image and identify the locations of these gemstones: ${stonesPrompt}.

For EACH stone type that you can identify in the image, provide its center location as normalized coordinates (0-1 range where 0,0 is top-left and 1,1 is bottom-right).

Only include stones you can clearly see. Pick ONE representative location for each stone type (preferably a prominent, clearly visible instance).

Respond ONLY with valid JSON array: [{"stoneType": "Polki", "x": 0.5, "y": 0.3, "confidence": 0.9}, ...]

If no stones are visible, return empty array: []` }
        ]
      }],
      config: { responseMimeType: "application/json" }
    });

    let responseText = "";
    if (response.candidates && response.candidates[0]?.content?.parts) {
      for (const part of response.candidates[0].content.parts) {
        if (part.text) responseText += part.text;
      }
    }

    const labels: StoneLabelInfo[] = JSON.parse(responseText);
    
    // Validate and clamp coordinates
    return labels.filter(l => 
      l.stoneType && 
      typeof l.x === 'number' && 
      typeof l.y === 'number' &&
      l.confidence > 0.5
    ).map(l => ({
      stoneType: l.stoneType,
      x: Math.max(0.05, Math.min(0.95, l.x)),
      y: Math.max(0.05, Math.min(0.95, l.y)),
      confidence: l.confidence
    }));
  } catch (error: any) {
    console.error("Stone label analysis failed:", error.message);
    return [];
  }
}

// Add labels to image using Sharp
export async function addLabelsToImage(
  imagePath: string,
  labels: StoneLabelInfo[]
): Promise<string> {
  try {
    if (labels.length === 0) return imagePath;

    const fullPath = imagePath.startsWith("/") ? `.${imagePath}` : imagePath;
    const image = sharp(fullPath);
    const metadata = await image.metadata();
    const width = metadata.width || 1024;
    const height = metadata.height || 1024;

    // Build SVG overlay with labels and pointing lines
    let svgElements = '';
    
    labels.forEach((label, index) => {
      const stoneX = Math.round(label.x * width);
      const stoneY = Math.round(label.y * height);
      
      // Calculate label position (offset to the side, alternating left/right)
      const isLeftSide = label.x < 0.5;
      const labelOffsetX = isLeftSide ? -80 : 80;
      const labelOffsetY = (index % 2 === 0) ? -30 : 30;
      
      const labelX = stoneX + labelOffsetX;
      const labelY = stoneY + labelOffsetY;
      
      // Clamp label position to stay within bounds
      const clampedLabelX = Math.max(60, Math.min(width - 60, labelX));
      const clampedLabelY = Math.max(20, Math.min(height - 20, labelY));
      
      // Draw pointing line
      svgElements += `<line x1="${stoneX}" y1="${stoneY}" x2="${clampedLabelX}" y2="${clampedLabelY}" stroke="#000000" stroke-width="1.5"/>`;
      
      // Draw small circle at stone location
      svgElements += `<circle cx="${stoneX}" cy="${stoneY}" r="3" fill="#000000"/>`;
      
      // Draw label text (italic serif for cursive-like appearance)
      const textAnchor = isLeftSide ? "end" : "start";
      svgElements += `<text x="${clampedLabelX}" y="${clampedLabelY - 5}" font-family="'Brush Script MT', 'Segoe Script', 'Comic Sans MS', cursive" font-size="20" fill="#000000" text-anchor="${textAnchor}">${label.stoneType}</text>`;
    });

    const svgOverlay = `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">${svgElements}</svg>`;

    // Composite the SVG overlay onto the image
    const timestamp = Date.now();
    const labeledFilename = `labeled_${timestamp}.png`;
    const labeledPath = path.join("uploads", labeledFilename);

    await image
      .composite([{ input: Buffer.from(svgOverlay), top: 0, left: 0 }])
      .toFile(labeledPath);

    return `/uploads/${labeledFilename}`;
  } catch (error: any) {
    console.error("Failed to add labels to image:", error.message);
    return imagePath; // Return original if labeling fails
  }
}

// Generate jewellery sketch using Gemini 3 Pro Image Preview (superior text rendering and reasoning)
export async function generateJewellerySketch(prompt: string, stonesList?: string[]): Promise<string> {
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

    // Save the raw image to uploads directory
    const timestamp = Date.now();
    const filename = `generated_${timestamp}.png`;
    const filepath = path.join("uploads", filename);

    fs.writeFileSync(filepath, imageData);

    const rawImageUrl = `/uploads/${filename}`;

    // If stonesList provided, analyze and add labels
    if (stonesList && stonesList.length > 0) {
      try {
        console.log("Analyzing image for stone labels...");
        const labels = await analyzeImageForStoneLabels(rawImageUrl, stonesList);
        
        if (labels.length > 0) {
          console.log(`Found ${labels.length} stones to label:`, labels.map(l => l.stoneType));
          const labeledImageUrl = await addLabelsToImage(rawImageUrl, labels);
          return labeledImageUrl;
        } else {
          console.log("No stones detected for labeling, returning raw image");
        }
      } catch (labelError: any) {
        console.error("Labeling failed, returning raw image:", labelError.message);
      }
    }

    return rawImageUrl;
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
