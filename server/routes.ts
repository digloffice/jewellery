import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { db } from "./db";
import { referenceImages } from "@shared/schema";
import { eq } from "drizzle-orm";
import multer from "multer";
import path from "path";
import fs from "fs/promises";
import sharp from "sharp";
import { 
  analyzeReferenceImage, 
  generateTextEmbedding,
  generateImageEmbedding,
  generateJewellerySketch,
  editJewellerySketch,
  buildDesignContext,
  buildImagePrompt,
  type DesignContext
} from "./google-client";
import { addVector, searchSimilarVectors, clearVectorStore, migrateJsonToVector } from "./vector-store";
import { insertDesignProjectSchema, insertReferenceImageSchema, driveImportRequestSchema, designProjectInputSchema, THEME_CODES } from "@shared/schema";
import { extractFolderId, listImagesInFolder, downloadImage } from "./google-drive";

// Configure multer for file uploads (disk storage for reference images)
const diskStorage = multer.diskStorage({
  destination: "uploads/",
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage: diskStorage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
  fileFilter: (req, file, cb) => {
    const allowedTypes = ['image/jpeg', 'image/png', 'image/jpg'];
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only JPEG and PNG images are allowed'));
    }
  }
});

// Configure multer for memory storage (for style override processing)
const memoryUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
  fileFilter: (req, file, cb) => {
    const allowedTypes = ['image/jpeg', 'image/png', 'image/jpg'];
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only JPEG and PNG images are allowed'));
    }
  }
});

const BRAND_RULES = `You are an Expert Jewellery Designer AI specialising in hand-sketched concept art for Polki, Bridal and Contemporary luxury jewellery.

BRAND CONTEXT:
The jewellery brand focuses on luxury Polki, Bridal and wearable collections inspired by Indian heritage, nature, motifs and contemporary forms.

STYLE RULES (VERY IMPORTANT):
- Thin, clean pencil-like outlines in soft brown or gold
- White polki stones drawn as soft rounded bubbles
- Pastel pink or soft pastel gemstones with gentle colored-pencil shading
- Smooth interior gradients in gems, no sharp edges
- Pure 2D jewellery drafting style (front view)
- Very clean and elegant aesthetic
- No dark outlines, no black cartoon lines
- No realism, no metallic reflections, no photographic lighting
- No background or shadows
- White or beige sketch-paper background
- Rendering should match hand-drawn jewellery design sheets

CATEGORIES:
Long Necklace Set, Choker, Necklace, Bangle, Hathphool, Bracelet, Ring, Kantha, Brooch, Kalangi, Ear Extensions, Maangtika, Sheesh Patti, Buttons, Nath, Lapel Pin

PURPOSE/SEGMENT CODES:
- WRD: Wearable Daily
- WRO: Wearable Occasion
- CLO: Contemporary Luxury Occasion
- SOLD: Solitaire Daily
- SOLO: Solitaire Occasion
- BRC: Bridal Classic
- BRP: Bridal Premium
- BRU: Bridal Ultimate

MOTIF CATEGORIES:
1. Nature Inspired: Lotus, Leaves, Cluster Flowers, Paisley, Paan
2. Animal & Birds: Peacock, Swan, Parrot, Butterfly, Elephant
3. Contemporary Forms: Geometric, Domes, Marquise, Arches, Scallops
4. Celestial: Crescent Moon

FUSION REQUIREMENT: BRU/BRP categories require fusion of 2+ motifs

STONE PREFERENCES:
Emerald, Ruby, Sapphire, Pink Tourmaline, Navratna, Amethyst, Polki-intensive layouts

GOLD-TO-STONE RATIO:
Use 50-55% gold for high-value sets

DESIGN RULES:
1. CLO RULE: No animals or birds in CLO designs - use abstract interpretations only
2. Indian heritage proportions must be maintained
3. Clean outlines with accurate stone placements
4. Realistic gold structure with balanced layout based on category
5. Layered long necklaces with scallops + lotus + emerald drops
6. Big-look rings with central Polki + geometric frame
7. Chokers with paisley + peacock motifs fusing seamlessly
8. Modern scallop-based Polki layouts with Jaali interiors`;

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  
  // Upload reference image
  app.post("/api/reference-images", upload.single('image'), async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: "No image file uploaded" });
      }

      const themeCode = req.body.themeCode || null;

      // Read the uploaded file as base64
      const fileBuffer = await fs.readFile(req.file.path);
      const base64Image = fileBuffer.toString('base64');

      // Generate thumbnail (300px width for grid display)
      const thumbnailFilename = `thumb_${path.basename(req.file.path)}`;
      const thumbnailPath = path.join('uploads', thumbnailFilename);
      await sharp(fileBuffer)
        .resize(300, 300, { fit: 'cover', position: 'center' })
        .jpeg({ quality: 80 })
        .toFile(thumbnailPath);

      // Analyze the image using Gemini Vision
      const analysis = await analyzeReferenceImage(base64Image);

      // Generate multimodal embedding for similarity search (using image directly)
      const embedding = await generateImageEmbedding(base64Image);

      // Store in database with theme code and thumbnail path
      const referenceImage = await storage.createReferenceImage({
        filename: req.file.originalname,
        filepath: req.file.path,
        thumbnailPath: thumbnailPath,
        themeCode,
        metadata: analysis,
        embedding: embedding as any,
      });

      // Add to vector store for similarity search (include themeCode in metadata)
      await addVector(referenceImage.id, embedding, { ...analysis, themeCode });

      res.json({
        id: referenceImage.id,
        filename: referenceImage.filename,
        filepath: referenceImage.filepath,
        thumbnailPath: referenceImage.thumbnailPath,
        themeCode: referenceImage.themeCode,
        imageUrl: `/${referenceImage.filepath}`,
        thumbnailUrl: `/${referenceImage.thumbnailPath}`,
        analysis
      });
    } catch (error: any) {
      console.error("Error uploading reference image:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // Get all reference images (exclude large embedding data for faster loading)
  app.get("/api/reference-images", async (req, res) => {
    try {
      const images = await storage.getAllReferenceImages();
      // Exclude embedding fields to speed up response - embeddings are only used server-side
      const imagesWithUrls = images.map(({ embedding, embeddingVector, ...img }) => ({
        ...img,
        imageUrl: `/${img.filepath}`,
        thumbnailUrl: img.thumbnailPath ? `/${img.thumbnailPath}` : `/${img.filepath}`,
        analysis: img.metadata
      }));
      res.json(imagesWithUrls);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Delete reference image
  app.delete("/api/reference-images/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const image = await storage.getReferenceImage(id);
      
      if (!image) {
        return res.status(404).json({ error: "Reference image not found" });
      }

      // Delete files from filesystem (original and thumbnail)
      try {
        await fs.unlink(image.filepath);
      } catch (error) {
        console.error("Error deleting file:", error);
      }
      
      // Delete thumbnail if exists
      if (image.thumbnailPath) {
        try {
          await fs.unlink(image.thumbnailPath);
        } catch (error) {
          console.error("Error deleting thumbnail:", error);
        }
      }

      await storage.deleteReferenceImage(id);
      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Generate design sketch
  app.post("/api/generate-design", memoryUpload.single('styleOverride'), async (req, res) => {
    try {
      // Parse form data
      const category = req.body.category;
      const theme = req.body.theme;
      let motifs: string[] = [];
      try {
        motifs = req.body.motifs ? JSON.parse(req.body.motifs) : [];
      } catch {
        motifs = [];
      }
      let stones: string[] = [];
      try {
        stones = req.body.stones ? JSON.parse(req.body.stones) : [];
      } catch {
        stones = [];
      }
      const materialRatio = req.body.materialRatio;
      const customNotes = req.body.customNotes || undefined;
      const styleOverrideFile = req.file;

      const validatedData = designProjectInputSchema.parse({
        category,
        theme,
        motifs,
        stones,
        materialRatio,
        customNotes
      });

      let similarDesigns: any[] = [];
      let styleOverrideAnalysis: any = null;

      // Extract theme code from theme name for filtering (e.g., "WRO" from "Wearable Occasional")
      const themeMapping = THEME_CODES.find(t => t.name === validatedData.theme);
      const themeCode = themeMapping?.code || null;

      // If style override is provided, analyze it and use it as the primary style reference
      if (styleOverrideFile) {
        const base64Image = styleOverrideFile.buffer.toString('base64');
        styleOverrideAnalysis = await analyzeReferenceImage(base64Image);
      } else {
        // Otherwise, search for similar designs from Reference Library (filtered by theme)
        const queryText = `${validatedData.category} ${validatedData.theme} ${validatedData.motifs.join(' ')} ${validatedData.customNotes || ''}`;
        const queryEmbedding = await generateTextEmbedding(queryText);
        const similarResults = await searchSimilarVectors(queryEmbedding, 3, themeCode || undefined);
        similarDesigns = similarResults.map(result => result.metadata);
      }

      // Build context with brand rules and similar designs
      const context: DesignContext = {
        category: validatedData.category,
        theme: validatedData.theme,
        motifs: validatedData.motifs,
        stones: validatedData.stones || [],
        materialRatio: validatedData.materialRatio,
        customNotes: validatedData.customNotes ?? undefined,
        similarDesigns: styleOverrideAnalysis ? [styleOverrideAnalysis] : similarDesigns
      };

      const fullContext = buildDesignContext(context, BRAND_RULES);

      // Generate sketch plan (detailed, for display)
      let sketchPlan = `Create a design for a **${validatedData.category}** following the **${validatedData.theme}** theme.\n\n`;
      sketchPlan += `**Structure & Layout:**\n`;
      if (validatedData.category.toLowerCase().includes('necklace') || validatedData.category.toLowerCase().includes('choker')) {
        sketchPlan += `- Ensure the piece sits naturally on the neck curve (2D front view).\n`;
        sketchPlan += `- Maintain symmetry unless specified otherwise.\n`;
      }
      sketchPlan += `- Use ${validatedData.materialRatio} layout style.\n`;
      sketchPlan += `\n**Motifs & Elements:**\n`;
      sketchPlan += `- Integrate the following motifs: ${validatedData.motifs.join(', ')}.\n`;
      
      if (styleOverrideAnalysis) {
        sketchPlan += `\n**Using user-provided style override reference**\n`;
        sketchPlan += `Style reference: ${styleOverrideAnalysis.description}\n`;
      } else if (similarDesigns.length > 0) {
        sketchPlan += `\n**Informed by ${similarDesigns.length} similar reference design(s) from library**\n`;
      }

      // Generate condensed image prompt for Gemini (under 4000 chars)
      const imagePrompt = buildImagePrompt(context);

      // Generate the actual image using Gemini
      const generatedImageUrl = await generateJewellerySketch(imagePrompt);

      // Save to database
      const designProject = await storage.createDesignProject({
        ...validatedData,
        sketchPlan,
        imagePrompt,
        generatedImageUrl,
      });

      res.json({
        id: designProject.id,
        sketchPlan,
        imagePrompt,
        generatedImageUrl,
        usedReferences: styleOverrideAnalysis ? 1 : similarDesigns.length
      });
    } catch (error: any) {
      console.error("Error generating design:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // Generate comparison - two designs: with references and without references
  app.post("/api/generate-comparison", async (req, res) => {
    try {
      const { category, theme, motifs, stones, materialRatio, customNotes } = req.body;

      const validatedData = designProjectInputSchema.parse({
        category,
        theme,
        motifs: motifs || [],
        stones: stones || [],
        materialRatio,
        customNotes
      });

      // Extract theme code for filtering
      const themeMapping = THEME_CODES.find(t => t.name === validatedData.theme);
      const themeCode = themeMapping?.code || null;

      // Search for similar designs from Reference Library
      const queryText = `${validatedData.category} ${validatedData.theme} ${validatedData.motifs.join(' ')} ${validatedData.customNotes || ''}`;
      const queryEmbedding = await generateTextEmbedding(queryText);
      const similarResults = await searchSimilarVectors(queryEmbedding, 3, themeCode || undefined);
      const similarDesigns = similarResults.map(result => ({
        ...result.metadata,
        similarity: Math.round(result.similarity * 100)
      }));

      // Context WITH references
      const contextWithRefs: DesignContext = {
        category: validatedData.category,
        theme: validatedData.theme,
        motifs: validatedData.motifs,
        stones: validatedData.stones || [],
        materialRatio: validatedData.materialRatio,
        customNotes: validatedData.customNotes ?? undefined,
        similarDesigns: similarDesigns
      };

      // Context WITHOUT references (empty similarDesigns = uses defaults)
      const contextWithoutRefs: DesignContext = {
        category: validatedData.category,
        theme: validatedData.theme,
        motifs: validatedData.motifs,
        stones: validatedData.stones || [],
        materialRatio: validatedData.materialRatio,
        customNotes: validatedData.customNotes ?? undefined,
        similarDesigns: []
      };

      // Build prompts for both
      const promptWithRefs = buildImagePrompt(contextWithRefs);
      const promptWithoutRefs = buildImagePrompt(contextWithoutRefs);

      // Generate both images in parallel
      const [imageWithRefs, imageWithoutRefs] = await Promise.all([
        generateJewellerySketch(promptWithRefs),
        generateJewellerySketch(promptWithoutRefs)
      ]);

      res.json({
        withReferences: {
          imageUrl: imageWithRefs,
          prompt: promptWithRefs,
          referencesUsed: similarDesigns.length,
          references: similarDesigns.map(ref => ({
            description: ref.description?.substring(0, 100) + '...',
            similarity: ref.similarity,
            lineStyle: ref.lineStyle,
            coloringTechnique: ref.coloringTechnique
          }))
        },
        withoutReferences: {
          imageUrl: imageWithoutRefs,
          prompt: promptWithoutRefs,
          referencesUsed: 0
        }
      });
    } catch (error: any) {
      console.error("Error generating comparison:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // Get all design projects
  app.get("/api/design-projects", async (req, res) => {
    try {
      const projects = await storage.getAllDesignProjects();
      res.json(projects);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Get single design project
  app.get("/api/design-projects/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const project = await storage.getDesignProject(id);
      
      if (!project) {
        return res.status(404).json({ error: "Design project not found" });
      }

      res.json(project);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Edit a design - create new iteration with edits
  app.post("/api/design-projects/:id/edit", async (req, res) => {
    try {
      const { id } = req.params;
      const { editPrompt } = req.body;

      if (!editPrompt || typeof editPrompt !== 'string' || editPrompt.trim().length === 0) {
        return res.status(400).json({ error: "Edit prompt is required" });
      }

      // Get the design project
      const project = await storage.getDesignProject(id);
      if (!project) {
        return res.status(404).json({ error: "Design project not found" });
      }

      // Get the latest iteration or use original image
      const iterations = await storage.getDesignIterations(id);
      const sourceImageUrl = iterations.length > 0 
        ? iterations[iterations.length - 1].resultImageUrl 
        : project.generatedImageUrl;

      if (!sourceImageUrl) {
        return res.status(400).json({ error: "No source image available for editing" });
      }

      // Generate edited image
      const editedImageUrl = await editJewellerySketch(sourceImageUrl, editPrompt.trim());

      // Save the iteration
      const iteration = await storage.createDesignIteration({
        designProjectId: id,
        iterationNumber: iterations.length + 1,
        editPrompt: editPrompt.trim(),
        sourceImageUrl,
        resultImageUrl: editedImageUrl,
      });

      res.json({
        id: iteration.id,
        iterationNumber: iteration.iterationNumber,
        editPrompt: iteration.editPrompt,
        sourceImageUrl: iteration.sourceImageUrl,
        resultImageUrl: iteration.resultImageUrl,
      });
    } catch (error: any) {
      console.error("Error editing design:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // Get design iterations
  app.get("/api/design-projects/:id/iterations", async (req, res) => {
    try {
      const { id } = req.params;
      const iterations = await storage.getDesignIterations(id);
      res.json(iterations);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Save design to organized folder structure: designs/{category}/{theme}/
  app.post("/api/design-projects/:id/save", async (req, res) => {
    try {
      const { id } = req.params;
      const { iterationIndex } = req.body; // Optional: which iteration to save (0 = original)
      
      // Get the design project to get category and theme
      const project = await storage.getDesignProject(id);
      if (!project) {
        return res.status(404).json({ error: "Design project not found" });
      }

      // Get the correct image URL from server-side data (not from client)
      let sourceUrl = project.generatedImageUrl;
      if (typeof iterationIndex === 'number' && iterationIndex > 0) {
        const iterations = await storage.getDesignIterations(id);
        const iteration = iterations[iterationIndex - 1]; // iterationIndex 1 = first edit
        if (iteration) {
          sourceUrl = iteration.resultImageUrl;
        }
      }

      if (!sourceUrl) {
        return res.status(400).json({ error: "No image to save" });
      }

      // Security: Validate that source is within uploads directory
      const normalizedSource = path.normalize(sourceUrl.startsWith('/') ? `.${sourceUrl}` : sourceUrl);
      if (!normalizedSource.startsWith('uploads/') && !normalizedSource.startsWith('./uploads/')) {
        return res.status(400).json({ error: "Invalid image path" });
      }

      // Sanitize category and theme for folder names (remove special chars, replace spaces)
      const sanitize = (str: string) => str.replace(/[^a-zA-Z0-9\s]/g, '').replace(/\s+/g, '_');
      const categoryFolder = sanitize(project.category);
      const themeFolder = sanitize(project.theme);

      // Create folder structure: designs/{category}/{theme}/
      const designsDir = path.join("designs", categoryFolder, themeFolder);
      await fs.mkdir(designsDir, { recursive: true });

      // Generate unique filename
      const timestamp = Date.now();
      const filename = `design_${timestamp}.png`;
      const destPath = path.join(designsDir, filename);

      // Copy the image from uploads to designs folder
      await fs.copyFile(normalizedSource, destPath);

      res.json({
        success: true,
        savedPath: `/${destPath}`,
        folder: `designs/${categoryFolder}/${themeFolder}`,
        filename
      });
    } catch (error: any) {
      console.error("Error saving design:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // Import images from Google Drive folder
  app.post("/api/import-from-drive", async (req, res) => {
    try {
      // Validate request body
      const parseResult = driveImportRequestSchema.safeParse(req.body);
      if (!parseResult.success) {
        return res.status(400).json({ error: parseResult.error.errors[0]?.message || "Invalid request" });
      }
      
      const { folderUrl, themeCode } = parseResult.data;

      // Extract folder ID from URL
      const folderId = extractFolderId(folderUrl);

      // List images in folder
      const files = await listImagesInFolder(folderId);
      
      if (files.length === 0) {
        return res.status(400).json({ error: "No images found in the folder" });
      }

      const results: { filename: string; success: boolean; error?: string }[] = [];
      let processed = 0;

      // Process each image
      for (const file of files) {
        try {
          // Download image from Drive
          const imageBuffer = await downloadImage(file.id);
          const base64Image = imageBuffer.toString('base64');

          // Analyze the image using Gemini Vision
          const analysis = await analyzeReferenceImage(base64Image);

          // Generate multimodal embedding for similarity search (using image directly)
          const embedding = await generateImageEmbedding(base64Image);

          // Save to uploads folder
          const uploadPath = `uploads/${Date.now()}_${file.name}`;
          await fs.writeFile(uploadPath, imageBuffer);

          // Generate thumbnail
          const thumbnailFilename = `thumb_${path.basename(uploadPath)}`;
          const thumbnailPath = path.join('uploads', thumbnailFilename);
          await sharp(imageBuffer)
            .resize(300, 300, { fit: 'cover', position: 'center' })
            .jpeg({ quality: 80 })
            .toFile(thumbnailPath);

          // Store in database
          const referenceImage = await storage.createReferenceImage({
            filename: file.name,
            filepath: uploadPath,
            thumbnailPath: thumbnailPath,
            metadata: analysis,
            embedding: embedding as any,
            themeCode: themeCode,
          });

          // Add to vector store for similarity search (include themeCode in metadata)
          await addVector(referenceImage.id, embedding, { ...analysis, themeCode });

          results.push({ filename: file.name, success: true });
        } catch (error: any) {
          console.error(`Error processing ${file.name}:`, error);
          results.push({ filename: file.name, success: false, error: error.message });
        }
        processed++;
      }

      const successCount = results.filter(r => r.success).length;
      const failCount = results.filter(r => !r.success).length;

      res.json({
        total: files.length,
        success: successCount,
        failed: failCount,
        results
      });
    } catch (error: any) {
      console.error("Error importing from Drive:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // Re-analyze and re-embed all reference images with enhanced style metadata
  app.post("/api/reembed-references", async (req, res) => {
    try {
      // Get all reference images
      const images = await storage.getAllReferenceImages();
      
      if (images.length === 0) {
        return res.json({ message: "No reference images to re-embed", total: 0, success: 0, failed: 0 });
      }

      // Clear existing vectors
      await clearVectorStore();

      const results: { id: string; filename: string; success: boolean; error?: string }[] = [];

      // Re-analyze and re-embed each image with enhanced style extraction
      for (const image of images) {
        try {
          // Read the image file
          const fileBuffer = await fs.readFile(image.filepath);
          const base64Image = fileBuffer.toString('base64');

          // Re-analyze image with enhanced style metadata extraction
          const analysis = await analyzeReferenceImage(base64Image);
          
          // Generate new embedding from the analysis description
          const embedding = await generateImageEmbedding(base64Image);

          // Merge new analysis into existing metadata to preserve any custom fields
          // Also ensure themeCode is set (from column or existing metadata)
          const existingMetadata = (image.metadata as Record<string, any>) || {};
          const themeCode = image.themeCode || existingMetadata.themeCode || null;
          const updatedMetadata = { 
            ...existingMetadata, // preserve any existing custom fields
            ...analysis, // add/update with new vision analysis
            themeCode // ensure themeCode is preserved
          };

          // Update the reference image metadata in database (including pgvector column)
          await db.update(referenceImages)
            .set({ 
              metadata: updatedMetadata,
              embedding: embedding as any,
              embeddingVector: embedding // pgvector column
            })
            .where(eq(referenceImages.id, image.id));

          results.push({ id: image.id, filename: image.filename, success: true });
        } catch (error: any) {
          console.error(`Error re-embedding ${image.filename}:`, error);
          results.push({ id: image.id, filename: image.filename, success: false, error: error.message });
        }
      }

      const successCount = results.filter(r => r.success).length;
      const failCount = results.filter(r => !r.success).length;

      res.json({
        message: "Re-embedding complete with enhanced style metadata",
        total: images.length,
        success: successCount,
        failed: failCount,
        results
      });
    } catch (error: any) {
      console.error("Error re-embedding references:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // Migrate existing JSON embeddings to pgvector column
  app.post("/api/migrate-vectors", async (req, res) => {
    try {
      const migrated = await migrateJsonToVector();
      res.json({
        message: `Migrated ${migrated} embeddings from JSON to pgvector`,
        migrated
      });
    } catch (error: any) {
      console.error("Error migrating vectors:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // Generate thumbnails for existing images that don't have them
  app.post("/api/generate-thumbnails", async (req, res) => {
    try {
      const images = await storage.getAllReferenceImages();
      const results: { id: string; filename: string; success: boolean; error?: string }[] = [];

      for (const image of images) {
        try {
          // Skip if already has thumbnail
          if (image.thumbnailPath) {
            results.push({ id: image.id, filename: image.filename, success: true });
            continue;
          }

          // Check if original file exists
          try {
            await fs.access(image.filepath);
          } catch {
            results.push({ id: image.id, filename: image.filename, success: false, error: 'Original file not found' });
            continue;
          }

          // Generate thumbnail
          const fileBuffer = await fs.readFile(image.filepath);
          const thumbnailFilename = `thumb_${path.basename(image.filepath)}`;
          const thumbnailPath = path.join('uploads', thumbnailFilename);
          
          await sharp(fileBuffer)
            .resize(300, 300, { fit: 'cover', position: 'center' })
            .jpeg({ quality: 80 })
            .toFile(thumbnailPath);

          // Update database with thumbnail path
          await db.update(referenceImages)
            .set({ thumbnailPath })
            .where(eq(referenceImages.id, image.id));

          console.log(`Generated thumbnail for ${image.filename}`);
          results.push({ id: image.id, filename: image.filename, success: true });
        } catch (error: any) {
          console.error(`Error generating thumbnail for ${image.filename}:`, error);
          results.push({ id: image.id, filename: image.filename, success: false, error: error.message });
        }
      }

      const successCount = results.filter(r => r.success).length;
      const failCount = results.filter(r => !r.success).length;

      res.json({
        message: "Thumbnail generation complete",
        total: images.length,
        success: successCount,
        failed: failCount,
        results
      });
    } catch (error: any) {
      console.error("Error generating thumbnails:", error);
      res.status(500).json({ error: error.message });
    }
  });

  return httpServer;
}
