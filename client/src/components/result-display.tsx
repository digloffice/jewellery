import { motion } from "framer-motion";
import { Download, Copy, Maximize2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { DesignResponse } from "@/lib/jewellery-logic";

// Import generated assets
import sketchBg from "@assets/generated_images/elegant_jewellery_sketch_background_texture.png";
import sketch1 from "@assets/generated_images/bridal_necklace_sketch_in_soft_pencil_style.png";
import sketch2 from "@assets/generated_images/chandbali_earrings_sketch_in_soft_pencil_style.png";

interface ResultDisplayProps {
  result: DesignResponse | null;
  category: string;
}

export function ResultDisplay({ result, category }: ResultDisplayProps) {
  if (!result) {
    return (
      <div className="h-full min-h-[600px] flex items-center justify-center border-2 border-dashed border-border/60 rounded-xl bg-white/40 p-8">
        <div className="text-center space-y-4 max-w-md">
          <div className="w-64 h-64 mx-auto opacity-50 mb-6 rounded-full overflow-hidden border-4 border-white shadow-inner">
            <img src={sketchBg} alt="Placeholder" className="w-full h-full object-cover" />
          </div>
          <h3 className="font-serif text-2xl text-muted-foreground">Ready to Design</h3>
          <p className="text-muted-foreground/80">
            Select your parameters on the left to generate a bespoke jewellery design sketch.
          </p>
        </div>
      </div>
    );
  }

  // Determine which image to show based on category (simple logic for prototype)
  const displayImage = category.toLowerCase().includes("earring") ? sketch2 : sketch1;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
      className="space-y-6"
    >
      <div className="bg-white border border-border/60 shadow-lg rounded-xl overflow-hidden">
        <div className="aspect-square w-full relative group bg-[#FDFBF7]">
          <img 
            src={displayImage} 
            alt="Generated Sketch" 
            className="w-full h-full object-contain p-8 mix-blend-multiply transition-transform duration-700 group-hover:scale-105" 
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
          
          <div className="absolute bottom-4 right-4 flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity translate-y-2 group-hover:translate-y-0 duration-300">
            <Button size="icon" variant="secondary" className="bg-white/90 shadow-sm hover:bg-white">
              <Download className="w-4 h-4 text-foreground" />
            </Button>
            <Button size="icon" variant="secondary" className="bg-white/90 shadow-sm hover:bg-white">
              <Maximize2 className="w-4 h-4 text-foreground" />
            </Button>
          </div>

          <div className="absolute top-4 left-4">
             <Badge variant="secondary" className="bg-white/80 backdrop-blur-sm border-border/50 text-foreground font-serif tracking-wide px-3 py-1">
               AI Generated Sketch
             </Badge>
          </div>
        </div>
      </div>

      <Tabs defaultValue="plan" className="w-full">
        <TabsList className="w-full grid grid-cols-2 bg-white/60 border border-border/40">
          <TabsTrigger value="plan" className="font-serif">Design Plan</TabsTrigger>
          <TabsTrigger value="prompt" className="font-serif">Generation Prompt</TabsTrigger>
        </TabsList>
        <TabsContent value="plan" className="mt-4">
          <div className="bg-white/60 border border-border/40 rounded-lg p-6 font-mono text-sm leading-relaxed whitespace-pre-wrap text-muted-foreground shadow-sm">
            {result.sketchPlan}
          </div>
        </TabsContent>
        <TabsContent value="prompt" className="mt-4">
          <div className="bg-slate-900 text-slate-300 border border-slate-800 rounded-lg p-6 font-mono text-xs leading-relaxed shadow-inner relative group">
            {result.imagePrompt}
            <Button 
              size="icon" 
              className="absolute top-2 right-2 h-8 w-8 bg-slate-800 hover:bg-slate-700 text-slate-300"
              onClick={() => navigator.clipboard.writeText(result.imagePrompt)}
            >
              <Copy className="w-3 h-3" />
            </Button>
          </div>
        </TabsContent>
      </Tabs>
    </motion.div>
  );
}
