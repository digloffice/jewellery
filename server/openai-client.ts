import OpenAI from "openai";

// the newest OpenAI model is "gpt-5" which was released August 7, 2025. do not change this unless explicitly requested by the user
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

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

// Analyze reference image using OpenAI Vision
export async function analyzeReferenceImage(base64Image: string): Promise<VisionAnalysisResult> {
  try {
    const response = await openai.chat.completions.create({
      model: "gpt-5",
      messages: [
        {
          role: "system",
          content: `You are an expert jewellery design analyst. Analyze the provided jewellery design sketch image and extract:
1. A detailed description of the design
2. Style elements (line weight, shading technique, rendering style)
3. Motifs present (nature, geometric, celestial, etc.)
4. Structural elements (symmetry, layout, pendant style, layering)

Respond in JSON format: { "description": string, "styleElements": string[], "motifs": string[], "structure": string }`
        },
        {
          role: "user",
          content: [
            {
              type: "text",
              text: "Analyze this jewellery design sketch in detail."
            },
            {
              type: "image_url",
              image_url: {
                url: `data:image/jpeg;base64,${base64Image}`
              }
            }
          ],
        },
      ],
      response_format: { type: "json_object" },
      max_completion_tokens: 2048,
    });

    const result = JSON.parse(response.choices[0].message.content || "{}");
    return result as VisionAnalysisResult;
  } catch (error: any) {
    throw new Error(`Failed to analyze image: ${error.message}`);
  }
}

// Generate embedding for similarity search
export async function generateEmbedding(text: string): Promise<number[]> {
  try {
    const response = await openai.embeddings.create({
      model: "text-embedding-3-small",
      input: text,
    });
    return response.data[0].embedding;
  } catch (error: any) {
    throw new Error(`Failed to generate embedding: ${error.message}`);
  }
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
  context += `Motifs: ${request.motifs.join(', ')}\n`;
  context += `Material Ratio: ${request.materialRatio}\n`;
  
  if (request.customNotes) {
    context += `Custom Notes: ${request.customNotes}\n`;
  }

  if (request.similarDesigns && request.similarDesigns.length > 0) {
    context += `\nSIMILAR REFERENCE DESIGNS:\n`;
    request.similarDesigns.forEach((design, idx) => {
      context += `\nReference ${idx + 1}:\n`;
      context += `Description: ${design.description}\n`;
      context += `Style Elements: ${design.styleElements.join(', ')}\n`;
      context += `Motifs: ${design.motifs.join(', ')}\n`;
      context += `Structure: ${design.structure}\n`;
    });
  }

  return context;
}

// Build a condensed prompt for DALL-E image generation (under 4000 chars)
export function buildImagePrompt(request: DesignContext): string {
  let prompt = `Jewellery design sketch of a ${request.category}, ${request.theme} style. `;
  prompt += `Motifs: ${request.motifs.slice(0, 5).join(', ')}. `;
  prompt += `Layout: ${request.materialRatio}. `;
  
  if (request.customNotes) {
    const truncatedNotes = request.customNotes.slice(0, 200);
    prompt += `Details: ${truncatedNotes}. `;
  }

  // Add condensed style inspiration from similar designs (just key elements)
  if (request.similarDesigns && request.similarDesigns.length > 0) {
    const keyElements: string[] = [];
    request.similarDesigns.slice(0, 2).forEach(design => {
      if (design.styleElements && design.styleElements.length > 0) {
        keyElements.push(...design.styleElements.slice(0, 2));
      }
    });
    if (keyElements.length > 0) {
      prompt += `Inspired by: ${keyElements.slice(0, 4).join(', ')}. `;
    }
  }

  // Core style instructions (always included)
  prompt += `Style: Thin clean pencil outlines in soft brown, white polki stones as rounded bubbles, pastel pink and green gemstones with gentle colored-pencil shading. Pure 2D drafting style, front view on white paper. No dark outlines, no black lines, no realism, no photographic metal, no shadows. Elegant, high-quality hand-drawn sketch.`;

  return prompt;
}

// Generate jewellery sketch using DALL-E
export async function generateJewellerySketch(prompt: string): Promise<string> {
  try {
    const response = await openai.images.generate({
      model: "dall-e-3",
      prompt: prompt,
      n: 1,
      size: "1024x1024",
      quality: "standard",
    });

    return response.data?.[0]?.url || "";
  } catch (error: any) {
    throw new Error(`Failed to generate image: ${error.message}`);
  }
}
