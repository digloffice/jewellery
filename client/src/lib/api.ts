import { DesignRequest } from "./jewellery-logic";

export interface ReferenceImage {
  id: string;
  filename: string;
  filepath?: string;
  thumbnailPath?: string;
  themeCode?: string;
  imageUrl?: string;
  thumbnailUrl?: string;
  analysis?: {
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

export async function uploadReferenceImage(file: File, themeCode?: string): Promise<ReferenceImage> {
  const formData = new FormData();
  formData.append('image', file);
  if (themeCode) {
    formData.append('themeCode', themeCode);
  }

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

export const THEME_CODES = [
  { code: "WRD", name: "Wearable Daily" },
  { code: "WRO", name: "Wearable Occasional" },
  { code: "CLO", name: "Collectable Occasional" },
  { code: "SOD", name: "Solitaire Daily" },
  { code: "SOO", name: "Solitaire Occasional" },
  { code: "SOP", name: "Solitaire Premium" },
  { code: "BRC", name: "Bridal Classic" },
  { code: "BRP", name: "Bridal Premium" },
  { code: "BRU", name: "Bridal Unique" },
] as const;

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

export async function generateDesign(request: DesignRequest, styleOverride?: File): Promise<DesignGenerationResponse> {
  const formData = new FormData();
  formData.append('category', request.category);
  formData.append('theme', request.theme);
  formData.append('motifs', JSON.stringify(request.motifs));
  formData.append('stones', JSON.stringify(request.stones));
  formData.append('materialRatio', request.materialRatio);
  if (request.customNotes) {
    formData.append('customNotes', request.customNotes);
  }
  if (styleOverride) {
    formData.append('styleOverride', styleOverride);
  }

  const response = await fetch('/api/generate-design', {
    method: 'POST',
    body: formData,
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

export interface DriveImportResult {
  total: number;
  success: number;
  failed: number;
  results: { filename: string; success: boolean; error?: string }[];
}

export async function importFromDrive(folderUrl: string, themeCode?: string): Promise<DriveImportResult> {
  const response = await fetch('/api/import-from-drive', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ folderUrl, themeCode }),
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || 'Failed to import from Google Drive');
  }

  return response.json();
}

export interface DesignIteration {
  id: string;
  designProjectId: string;
  iterationNumber: number;
  editPrompt: string;
  sourceImageUrl: string;
  resultImageUrl: string;
}

export async function editDesign(designId: string, editPrompt: string): Promise<DesignIteration> {
  const response = await fetch(`/api/design-projects/${designId}/edit`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ editPrompt }),
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || 'Failed to edit design');
  }

  return response.json();
}

export async function getDesignIterations(designId: string): Promise<DesignIteration[]> {
  const response = await fetch(`/api/design-projects/${designId}/iterations`);
  
  if (!response.ok) {
    throw new Error('Failed to fetch design iterations');
  }

  return response.json();
}

export interface SaveDesignResult {
  success: boolean;
  savedPath: string;
  folder: string;
  filename: string;
}

export async function saveDesign(designId: string, iterationIndex?: number): Promise<SaveDesignResult> {
  const response = await fetch(`/api/design-projects/${designId}/save`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ iterationIndex }),
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || 'Failed to save design');
  }

  return response.json();
}

export interface ReembedResult {
  message: string;
  total: number;
  success: number;
  failed: number;
}

export async function reembedAllReferences(): Promise<ReembedResult> {
  const response = await fetch('/api/reembed-references', {
    method: 'POST',
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || 'Failed to re-embed references');
  }

  return response.json();
}
