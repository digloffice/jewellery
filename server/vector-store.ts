import fs from "fs/promises";
import path from "path";

interface VectorEntry {
  id: string;
  embedding: number[];
  metadata: any;
}

interface VectorStore {
  entries: VectorEntry[];
}

const VECTOR_STORE_PATH = path.join(process.cwd(), "data", "vectors.json");

// Ensure data directory exists
async function ensureDataDir() {
  const dataDir = path.dirname(VECTOR_STORE_PATH);
  try {
    await fs.mkdir(dataDir, { recursive: true });
  } catch (error) {
    // Directory already exists
  }
}

// Load vector store from JSON
async function loadVectorStore(): Promise<VectorStore> {
  await ensureDataDir();
  try {
    const data = await fs.readFile(VECTOR_STORE_PATH, "utf-8");
    return JSON.parse(data);
  } catch (error) {
    // File doesn't exist yet, return empty store
    return { entries: [] };
  }
}

// Save vector store to JSON
async function saveVectorStore(store: VectorStore): Promise<void> {
  await ensureDataDir();
  await fs.writeFile(VECTOR_STORE_PATH, JSON.stringify(store, null, 2));
}

// Calculate cosine similarity between two vectors
function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length) return 0;
  
  let dotProduct = 0;
  let magnitudeA = 0;
  let magnitudeB = 0;
  
  for (let i = 0; i < a.length; i++) {
    dotProduct += a[i] * b[i];
    magnitudeA += a[i] * a[i];
    magnitudeB += b[i] * b[i];
  }
  
  magnitudeA = Math.sqrt(magnitudeA);
  magnitudeB = Math.sqrt(magnitudeB);
  
  if (magnitudeA === 0 || magnitudeB === 0) return 0;
  
  return dotProduct / (magnitudeA * magnitudeB);
}

// Add a vector to the store
export async function addVector(id: string, embedding: number[], metadata: any): Promise<void> {
  const store = await loadVectorStore();
  
  // Remove existing entry with same id if it exists
  store.entries = store.entries.filter(entry => entry.id !== id);
  
  // Add new entry
  store.entries.push({ id, embedding, metadata });
  
  await saveVectorStore(store);
}

// Search for similar vectors, optionally filtered by theme
export async function searchSimilarVectors(
  queryEmbedding: number[],
  topK: number = 3,
  themeCode?: string
): Promise<Array<{ id: string; metadata: any; similarity: number }>> {
  const store = await loadVectorStore();
  
  if (store.entries.length === 0) {
    return [];
  }
  
  // Filter by theme if provided
  let entries = store.entries;
  if (themeCode) {
    entries = entries.filter(entry => entry.metadata?.themeCode === themeCode);
  }
  
  if (entries.length === 0) {
    return [];
  }
  
  // Calculate similarity for filtered entries
  const similarities = entries.map(entry => ({
    id: entry.id,
    metadata: entry.metadata,
    similarity: cosineSimilarity(queryEmbedding, entry.embedding)
  }));
  
  // Sort by similarity (descending) and return top K
  return similarities
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, topK);
}

// Get all vectors
export async function getAllVectors(): Promise<VectorEntry[]> {
  const store = await loadVectorStore();
  return store.entries;
}

// Delete a vector
export async function deleteVector(id: string): Promise<void> {
  const store = await loadVectorStore();
  store.entries = store.entries.filter(entry => entry.id !== id);
  await saveVectorStore(store);
}

// Clear all vectors (for re-embedding with new model)
export async function clearVectorStore(): Promise<void> {
  await saveVectorStore({ entries: [] });
}
