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
              text: `You are an expert jewellery design analyst. Analyze this jewellery design sketch image and extract:
1. A detailed description of the design
2. Style elements (line weight, shading technique, rendering style)
3. Motifs present (nature, geometric, celestial, etc.)
4. Structural elements (symmetry, layout, pendant style, layering)

Respond in JSON format: { "description": string, "styleElements": string[], "motifs": string[], "structure": string }`,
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

// Build a comprehensive prompt for image generation based on user's structured template
export function buildImagePrompt(request: DesignContext): string {
  // Extract similar design inspiration if available
  let styleInspiration = "";
  if (request.similarDesigns && request.similarDesigns.length > 0) {
    const keyElements: string[] = [];
    request.similarDesigns.slice(0, 2).forEach((design) => {
      if (design.styleElements && design.styleElements.length > 0) {
        keyElements.push(...design.styleElements.slice(0, 2));
      }
    });
    if (keyElements.length > 0) {
      styleInspiration = `Take inspiration from these reference style elements: ${keyElements.slice(0, 4).join(", ")}. `;
    }
  }

  const prompt = `CRITICAL INSTRUCTION — READ FIRST:
>>> Output ONLY ONE image — a single front-view sketch. Do NOT include side views, small sketches, detail views, or secondary images. <<<

Use the following user inputs to design one jewellery piece.
If any field is missing, "any", or "no preference", make a balanced, commercial, wearable design that fits the rest of the brief.

- Jewellery Category: ${request.category}
- Price Range / Budget: ${request.materialRatio}
- Theme (Occasion): ${request.theme}
- Gemstones & Colours: ${request.stones && request.stones.length > 0 ? request.stones.join(", ") : "Designer's choice based on theme"}
Show gemstones as shaded shapes / labels, not photo-realistic texture.
- Specific Motifs: ${request.motifs.slice(0, 5).join(", ")}
- Additional Remarks / Special Instructions: ${request.customNotes || "None"}

${styleInspiration}

OUTPUT STYLE & COMPOSITION GUIDELINES:

View & Framing:
- Show the jewellery clearly from the front view, centered on the page.
- For necklaces/sets: include a clear layout of the full piece (no human neck or body, only the jewellery outline).

Line & Sketch Style:
- Fine, precise designer-style sketch: clean, controlled line art, light shading.
- Use simple indications for gemstones (ovals, rounds, squares) and label key stones (e.g., "emerald", "polki", "ruby", "pearl drop").
- Avoid painterly shading, gradients, or photo-realism. This is a concept sketch, not a rendered product photo.
- Thin clean pencil outlines in soft brown/gold tones.

Annotations:
- Add tiny designer notes near the sketch like: "pearl piroi", "kundan cluster", "emerald drop", "textured gold plate", "openable hinge".
- Labels should be in clear, simple print-style handwriting using black ink. NOT cursive.
- Keep annotations neat and minimal to preserve the clean look.

Background & Environment:
- Strictly plain white background, like blank sketchbook paper.
- No props, no hands, no faces, no bust stands, no shadows, no branding, no text other than small design notes.

Create one high-resolution, hand-drawn style jewellery design sketch on clean white paper with pure white background, precisely reflecting the chosen category, price range, theme, gemstones, and motifs. Keep the look professional, minimal, and suitable for a jewellery designer's catalog or client presentation.`;

  return prompt;
}

// Generate jewellery sketch using Gemini image generation
export async function generateJewellerySketch(prompt: string): Promise<string> {
  try {
    // Use Gemini 2.0 Flash experimental for native image generation
    const response = await ai.models.generateContent({
      model: "gemini-2.0-flash-exp",
      contents: [{ role: "user", parts: [{ text: prompt }] }],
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
        // Save the image to uploads directory and return the path
        const timestamp = Date.now();
        const filename = `generated_${timestamp}.png`;
        const filepath = path.join("uploads", filename);

        const imageData = Buffer.from(part.inlineData.data, "base64");
        fs.writeFileSync(filepath, imageData);

        // Return the URL path that the frontend can access
        return `/uploads/${filename}`;
      }
    }

    throw new Error("No image data in Gemini response");
  } catch (error: any) {
    throw new Error(`Failed to generate image with Gemini: ${error.message}`);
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

    // Use Gemini with the source image and edit instructions
    const response = await ai.models.generateContent({
      model: "gemini-2.0-flash-exp",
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
