import { DesignRequest } from "./jewellery-logic";

export interface ReferenceImage {
  id: string;
  filename: string;
  analysis: {
    description: string;
    styleElements: string[];
    motifs: string[];
    structure: string;
  };
}

export interface DesignGenerationResponse {
  id: string;
  sketchPlan: string;
  imagePrompt: string;
  generatedImageUrl: string;
  usedReferences: number;
}

export interface DesignProject {
  id: string;
  category: string;
  theme: string;
  motifs: string[];
  materialRatio: string;
  customNotes?: string;
  sketchPlan: string;
  imagePrompt: string;
  generatedImageUrl: string;
}

export async function uploadReferenceImage(file: File): Promise<ReferenceImage> {
  const formData = new FormData();
  formData.append('image', file);

  const response = await fetch('/api/reference-images', {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || 'Failed to upload reference image');
  }

  return response.json();
}

export async function getReferenceImages(): Promise<ReferenceImage[]> {
  const response = await fetch('/api/reference-images');
  
  if (!response.ok) {
    throw new Error('Failed to fetch reference images');
  }

  return response.json();
}

export async function deleteReferenceImage(id: string): Promise<void> {
  const response = await fetch(`/api/reference-images/${id}`, {
    method: 'DELETE',
  });

  if (!response.ok) {
    throw new Error('Failed to delete reference image');
  }
}

export async function generateDesign(request: DesignRequest): Promise<DesignGenerationResponse> {
  const response = await fetch('/api/generate-design', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      category: request.category,
      theme: request.theme,
      motifs: request.motifs,
      materialRatio: request.materialRatio,
      customNotes: request.customNotes,
    }),
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || 'Failed to generate design');
  }

  return response.json();
}

export async function getDesignProjects(): Promise<DesignProject[]> {
  const response = await fetch('/api/design-projects');
  
  if (!response.ok) {
    throw new Error('Failed to fetch design projects');
  }

  return response.json();
}

export async function getDesignProject(id: string): Promise<DesignProject> {
  const response = await fetch(`/api/design-projects/${id}`);
  
  if (!response.ok) {
    throw new Error('Failed to fetch design project');
  }

  return response.json();
}
