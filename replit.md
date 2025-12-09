# Jewellery Design Brain

## Overview

Jewellery Design Brain is an AI-powered web application that generates jewellery design sketches based on user-defined parameters. The application allows designers to specify categories (chokers, necklaces, earrings, etc.), themes (bridal, modern, festive), motifs (lotus, peacock, geometric), and material ratios to generate custom jewellery sketches in a specific hand-drawn artistic style.

The system uses OpenAI's vision and image generation capabilities to analyze reference images, find similar designs through vector similarity search, and generate new sketches that follow strict brand design rules and artistic style guidelines.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture
- **Framework**: React with TypeScript using Vite as the build tool
- **Routing**: Wouter for lightweight client-side routing
- **State Management**: TanStack React Query for server state and caching
- **UI Components**: shadcn/ui component library built on Radix UI primitives
- **Styling**: Tailwind CSS with a custom jewellery-themed design system featuring antique gold, pastel pink, and soft sage green colors
- **Typography**: Cormorant Garamond (serif) and Montserrat (sans-serif) fonts

### Backend Architecture
- **Framework**: Express.js with TypeScript
- **API Structure**: RESTful endpoints under `/api/` prefix
- **File Uploads**: Multer middleware for handling image uploads (10MB limit, JPEG/PNG only)
- **Build Process**: Custom esbuild script that bundles server dependencies for faster cold starts

### Data Storage
- **Database**: PostgreSQL via Drizzle ORM
- **Schema**: Three main tables - users, reference_images, and design_projects
- **Vector Storage**: JSON file-based vector store for embedding similarity search (located at `data/vectors.json`)
- **File Storage**: Uploaded images stored in `uploads/` directory

### AI Integration
- **OpenAI**: Used for vision analysis (analyzing reference images), generating embeddings for similarity search, and generating jewellery sketch images
- **Design Context Building**: Combines user parameters with similar reference designs to create rich prompts

### External Integrations
- **Google Drive**: Integration via Replit Connectors for importing reference images from Drive folders
- **Token Management**: Automatic OAuth token refresh every 30 minutes

### Key Design Patterns
- **Shared Schema**: Database schema and Zod validation schemas shared between frontend and backend via `@shared/` path alias
- **Vector Similarity Search**: Cosine similarity calculation for finding related reference designs
- **Brand Rules Enforcement**: Strict design rules encoded in prompts (e.g., no animals in CLO designs, specific artistic style requirements)

## External Dependencies

### Third-Party Services
- **OpenAI API**: GPT-5 for vision analysis and chat completions, embeddings API for vector generation, image generation for sketches
- **Google Drive API**: For importing reference images from Google Drive folders via Replit Connectors

### Database
- **PostgreSQL**: Primary data store, connection via `DATABASE_URL` environment variable
- **Drizzle ORM**: Type-safe database queries with automatic schema migrations via `drizzle-kit push`

### Key NPM Packages
- `@tanstack/react-query`: Server state management
- `drizzle-orm` / `drizzle-zod`: Database ORM and schema validation
- `openai`: OpenAI API client
- `googleapis`: Google Drive API access
- `multer`: File upload handling
- `framer-motion`: Animation library for result display

### Environment Variables Required
- `DATABASE_URL`: PostgreSQL connection string
- `OPENAI_API_KEY`: OpenAI API authentication
- Replit-specific variables for Google Drive connector (`REPLIT_CONNECTORS_HOSTNAME`, `REPL_IDENTITY`)