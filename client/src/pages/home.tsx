import { useState } from "react";
import { Layout } from "@/components/layout";
import { DesignForm } from "@/components/design-form";
import { ResultDisplay } from "@/components/result-display";
import { DesignRequest } from "@/lib/jewellery-logic";
import { useToast } from "@/hooks/use-toast";
import { generateDesign, type DesignGenerationResponse } from "@/lib/api";

export default function Home() {
  const [isGenerating, setIsGenerating] = useState(false);
  const [result, setResult] = useState<DesignGenerationResponse | null>(null);
  const [lastCategory, setLastCategory] = useState<string>("");
  const { toast } = useToast();

  const handleGenerate = async (data: DesignRequest, styleOverride?: File) => {
    setIsGenerating(true);
    setLastCategory(data.category);

    try {
      const generated = await generateDesign(data, styleOverride);
      setResult(generated);
      toast({
        title: "Design Generated",
        description: styleOverride 
          ? "Your custom jewellery sketch is ready using your uploaded style reference."
          : `Your custom jewellery sketch is ready${generated.usedReferences > 0 ? ` (informed by ${generated.usedReferences} reference${generated.usedReferences > 1 ? 's' : ''})` : ''}.`,
      });
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to generate design. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <Layout>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 max-w-7xl mx-auto">
        
        {/* Left Column: Input */}
        <div className="lg:col-span-5 space-y-6">
          <div className="space-y-2 mb-6">
            <h2 className="text-3xl font-serif text-foreground">Design Studio</h2>
            <p className="text-muted-foreground">
              Define your jewellery concept using our curated design parameters.
            </p>
          </div>
          <DesignForm onSubmit={handleGenerate} isGenerating={isGenerating} />
        </div>

        {/* Right Column: Output */}
        <div className="lg:col-span-7">
           <div className="space-y-2 mb-6 lg:text-right">
            <h2 className="text-3xl font-serif text-foreground">Sketchpad</h2>
            <p className="text-muted-foreground">
              Visualized output and technical generation details.
            </p>
          </div>
          <ResultDisplay result={result} category={lastCategory} />
        </div>
      </div>
    </Layout>
  );
}
