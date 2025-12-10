import { GoogleGenAI, Modality } from "@google/genai";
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
  materialRatio: string;
  customNotes?: string;
  similarDesigns?: VisionAnalysisResult[];
}

// Analyze reference image using Gemini Vision
export async function analyzeReferenceImage(base64Image: string): Promise<VisionAnalysisResult> {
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

// Generate multimodal embedding using Vertex AI multimodalembedding@001
export async function generateMultimodalEmbedding(
  input: { text?: string; imageBase64?: string },
  dimension: number = 1408
): Promise<number[]> {
  try {
    const endpoint = `https://${VERTEX_AI_LOCATION}-aiplatform.googleapis.com/v1/projects/${GOOGLE_CLOUD_PROJECT_ID}/locations/${VERTEX_AI_LOCATION}/publishers/google/models/multimodalembedding@001:predict`;

    // Build the instance based on input type
    const instance: any = {};
    if (input.text) {
      instance.text = input.text;
    }
    if (input.imageBase64) {
      instance.image = {
        bytesBase64Encoded: input.imageBase64,
      };
    }

    const requestBody = {
      instances: [instance],
      parameters: {
        dimension: dimension,
      },
    };

    // Get access token using Application Default Credentials
    const { GoogleAuth } = await import("google-auth-library");
    const auth = new GoogleAuth({
      scopes: ["https://www.googleapis.com/auth/cloud-platform"],
    });
    const client = await auth.getClient();
    const headers = await client.getRequestHeaders();

    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        ...headers,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(requestBody),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Vertex AI API error: ${response.status} - ${errorText}`);
    }

    const data = await response.json();
    
    // Parse embedding from Vertex AI response
    // Vertex AI multimodalembedding@001 returns: predictions[0].imageEmbedding or predictions[0].textEmbedding (as direct arrays)
    if (data.predictions && data.predictions[0]) {
      const prediction = data.predictions[0];
      
      // Try different response formats
      let embedding: number[] | undefined;
      
      // Format 1: Direct embedding arrays (imageEmbedding / textEmbedding)
      if (prediction.imageEmbedding && Array.isArray(prediction.imageEmbedding)) {
        embedding = prediction.imageEmbedding;
      } else if (prediction.textEmbedding && Array.isArray(prediction.textEmbedding)) {
        embedding = prediction.textEmbedding;
      }
      // Format 2: Nested embeddings array (embeddings[0].values)
      else if (prediction.embeddings && Array.isArray(prediction.embeddings) && prediction.embeddings[0]?.values) {
        embedding = prediction.embeddings[0].values;
      }
      
      if (embedding && Array.isArray(embedding) && embedding.length > 0) {
        console.log(`Generated embedding with ${embedding.length} dimensions`);
        return embedding;
      }
      
      // Log the actual response structure for debugging
      console.error("Unexpected embedding response structure:", JSON.stringify(prediction).slice(0, 500));
      throw new Error("Empty or invalid embedding returned from Vertex AI");
    }
    
    console.error("No predictions in response:", JSON.stringify(data).slice(0, 500));
    throw new Error("No embedding returned from Vertex AI");
  } catch (error: any) {
    throw new Error(`Failed to generate embedding: ${error.message}`);
  }
}

// Generate text embedding (wrapper for text-only queries)
export async function generateTextEmbedding(text: string): Promise<number[]> {
  return generateMultimodalEmbedding({ text }, 1408);
}

// Generate image embedding (wrapper for image-only)
export async function generateImageEmbedding(imageBase64: string): Promise<number[]> {
  return generateMultimodalEmbedding({ imageBase64 }, 1408);
}

// Build context from design request and similar references (for sketch plan)
export function buildDesignContext(
  request: DesignContext,
  brandRules: string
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

// Build a condensed prompt for image generation (under 4000 chars)
export function buildImagePrompt(request: DesignContext): string {
  let prompt = `Jewellery design sketch of a ${request.category}, ${request.theme} style. `;
  prompt += `Motifs: ${request.motifs.slice(0, 5).join(", ")}. `;
  prompt += `Layout: ${request.materialRatio}. `;

  if (request.customNotes) {
    const truncatedNotes = request.customNotes.slice(0, 200);
    prompt += `Details: ${truncatedNotes}. `;
  }

  // Add condensed style inspiration from similar designs (just key elements)
  if (request.similarDesigns && request.similarDesigns.length > 0) {
    const keyElements: string[] = [];
    request.similarDesigns.slice(0, 2).forEach((design) => {
      if (design.styleElements && design.styleElements.length > 0) {
        keyElements.push(...design.styleElements.slice(0, 2));
      }
    });
    if (keyElements.length > 0) {
      prompt += `Inspired by: ${keyElements.slice(0, 4).join(", ")}. `;
    }
  }

  // Core style instructions (always included)
  prompt += `Style: Thin clean pencil outlines in soft brown, white polki stones as rounded bubbles, pastel pink and green gemstones with gentle colored-pencil shading. Pure 2D drafting style, front view on white paper. No dark outlines, no black lines, no realism, no photographic metal, no shadows. Elegant, high-quality hand-drawn sketch.`;

  return prompt;
}

// Generate jewellery sketch using Gemini image generation
export async function generateJewellerySketch(prompt: string): Promise<string> {
  try {
    // Use Gemini 2.0 Flash for image generation
    const response = await ai.models.generateContent({
      model: "gemini-2.0-flash-preview-image-generation",
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      config: {
        responseModalities: [Modality.TEXT, Modality.IMAGE],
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
