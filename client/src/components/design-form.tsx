import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Loader2, Wand2, Upload, X, Image as ImageIcon, FolderOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { 
  CATEGORIES, 
  THEMES, 
  MOTIFS, 
  MATERIAL_RATIOS, 
  DesignRequest 
} from "@/lib/jewellery-logic";
import { uploadReferenceImage, getReferenceImages, deleteReferenceImage, importFromDrive, type ReferenceImage } from "@/lib/api";
import { useToast } from "@/hooks/use-toast";
import { useEffect } from "react";

const formSchema = z.object({
  category: z.string().min(1, "Please select a category"),
  customCategory: z.string().optional(),
  theme: z.string().min(1, "Please select a theme"),
  customTheme: z.string().optional(),
  motifs: z.array(z.string()).min(1, "Select at least one motif"),
  materialRatio: z.string().min(1, "Please select a material ratio"),
  customMaterialRatio: z.string().optional(),
  customNotes: z.string().optional(),
});

interface DesignFormProps {
  onSubmit: (data: DesignRequest) => void;
  isGenerating: boolean;
}

export function DesignForm({ onSubmit, isGenerating }: DesignFormProps) {
  const [references, setReferences] = useState<ReferenceImage[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [isDriveImporting, setIsDriveImporting] = useState(false);
  const [driveDialogOpen, setDriveDialogOpen] = useState(false);
  const [driveFolderUrl, setDriveFolderUrl] = useState("");
  const { toast } = useToast();

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      category: "",
      customCategory: "",
      theme: "",
      customTheme: "",
      motifs: [],
      materialRatio: "",
      customMaterialRatio: "",
      customNotes: "",
    },
  });

  const category = form.watch("category");
  const theme = form.watch("theme");
  const materialRatio = form.watch("materialRatio");

  useEffect(() => {
    loadReferenceImages();
  }, []);

  const loadReferenceImages = async () => {
    try {
      const images = await getReferenceImages();
      setReferences(images);
    } catch (error: any) {
      console.error("Failed to load reference images:", error);
    }
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast({
        title: "Invalid file",
        description: "Please upload an image file (JPEG or PNG).",
        variant: "destructive",
      });
      return;
    }

    setIsUploading(true);
    try {
      const uploaded = await uploadReferenceImage(file);
      setReferences([...references, uploaded]);
      toast({
        title: "Reference Uploaded",
        description: "AI analyzed your reference image successfully.",
      });
    } catch (error: any) {
      toast({
        title: "Upload Failed",
        description: error.message || "Failed to upload reference image.",
        variant: "destructive",
      });
    } finally {
      setIsUploading(false);
      event.target.value = '';
    }
  };

  const handleDeleteReference = async (id: string) => {
    try {
      await deleteReferenceImage(id);
      setReferences(references.filter(ref => ref.id !== id));
      toast({
        title: "Reference Removed",
        description: "Reference image deleted successfully.",
      });
    } catch (error: any) {
      toast({
        title: "Delete Failed",
        description: error.message || "Failed to delete reference image.",
        variant: "destructive",
      });
    }
  };

  const handleDriveImport = async () => {
    if (!driveFolderUrl.trim()) {
      toast({
        title: "Missing URL",
        description: "Please enter a Google Drive folder URL.",
        variant: "destructive",
      });
      return;
    }

    setIsDriveImporting(true);
    try {
      const result = await importFromDrive(driveFolderUrl);
      
      if (result.success > 0) {
        await loadReferenceImages();
        toast({
          title: "Import Complete",
          description: `Successfully imported ${result.success} of ${result.total} images.`,
        });
      }
      
      if (result.failed > 0) {
        toast({
          title: "Some imports failed",
          description: `${result.failed} images could not be imported.`,
          variant: "destructive",
        });
      }
      
      setDriveDialogOpen(false);
      setDriveFolderUrl("");
    } catch (error: any) {
      toast({
        title: "Import Failed",
        description: error.message || "Failed to import from Google Drive.",
        variant: "destructive",
      });
    } finally {
      setIsDriveImporting(false);
    }
  };

  function handleSubmit(values: z.infer<typeof formSchema>) {
    const finalData: DesignRequest = {
      category: values.category === "Other" ? values.customCategory || "Custom Category" : values.category,
      theme: values.theme === "Other" ? values.customTheme || "Custom Theme" : values.theme,
      motifs: values.motifs,
      materialRatio: values.materialRatio === "Other" ? values.customMaterialRatio || "Custom Ratio" : values.materialRatio,
      customNotes: values.customNotes
    };
    onSubmit(finalData);
  }

  return (
    <Card className="border-border/60 shadow-sm bg-white/60 backdrop-blur-sm">
      <CardHeader>
        <CardTitle className="font-serif text-2xl text-foreground">Design Parameters</CardTitle>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-6">
            
            <FormField
              control={form.control}
              name="category"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="font-serif text-lg">Category</FormLabel>
                  <Select onValueChange={field.onChange} defaultValue={field.value}>
                    <FormControl>
                      <SelectTrigger className="bg-white/80 border-border/60 h-10">
                        <SelectValue placeholder="Select jewellery type" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {CATEGORIES.map((cat) => (
                        <SelectItem key={cat} value={cat}>{cat}</SelectItem>
                      ))}
                      <SelectItem value="Other">Other</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            {category === "Other" && (
              <FormField
                control={form.control}
                name="customCategory"
                render={({ field }) => (
                  <FormItem className="animate-in fade-in slide-in-from-top-2 duration-300">
                     <FormControl>
                      <Input placeholder="Enter custom category..." {...field} className="bg-white/80" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            <FormField
              control={form.control}
              name="theme"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="font-serif text-lg">Theme</FormLabel>
                  <Select onValueChange={field.onChange} defaultValue={field.value}>
                    <FormControl>
                      <SelectTrigger className="bg-white/80 border-border/60 h-10">
                        <SelectValue placeholder="Select design theme" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {THEMES.map((theme) => (
                        <SelectItem key={theme} value={theme}>{theme}</SelectItem>
                      ))}
                      <SelectItem value="Other">Other</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            {theme === "Other" && (
              <FormField
                control={form.control}
                name="customTheme"
                render={({ field }) => (
                  <FormItem className="animate-in fade-in slide-in-from-top-2 duration-300">
                     <FormControl>
                      <Input placeholder="Enter custom theme..." {...field} className="bg-white/80" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            <FormField
              control={form.control}
              name="materialRatio"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="font-serif text-lg">Material Ratio</FormLabel>
                  <Select onValueChange={field.onChange} defaultValue={field.value}>
                    <FormControl>
                      <SelectTrigger className="bg-white/80 border-border/60 h-10">
                        <SelectValue placeholder="Select density style" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {MATERIAL_RATIOS.map((ratio) => (
                        <SelectItem key={ratio} value={ratio}>{ratio}</SelectItem>
                      ))}
                      <SelectItem value="Other">Other</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            {materialRatio === "Other" && (
              <FormField
                control={form.control}
                name="customMaterialRatio"
                render={({ field }) => (
                  <FormItem className="animate-in fade-in slide-in-from-top-2 duration-300">
                     <FormControl>
                      <Input placeholder="Enter custom ratio..." {...field} className="bg-white/80" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            <FormField
              control={form.control}
              name="motifs"
              render={() => (
                <FormItem>
                  <FormLabel className="font-serif text-lg mb-2 block">Motifs</FormLabel>
                  <div className="grid grid-cols-2 gap-2 max-h-48 overflow-y-auto p-2 border border-border/40 rounded-md bg-white/40">
                    {MOTIFS.map((motif) => (
                      <FormField
                        key={motif}
                        control={form.control}
                        name="motifs"
                        render={({ field }) => {
                          return (
                            <FormItem
                              key={motif}
                              className="flex flex-row items-start space-x-2 space-y-0 rounded-md border border-transparent hover:bg-secondary/20 p-2 transition-colors cursor-pointer"
                            >
                              <FormControl>
                                <Checkbox
                                  checked={field.value?.includes(motif)}
                                  onCheckedChange={(checked) => {
                                    return checked
                                      ? field.onChange([...field.value, motif])
                                      : field.onChange(
                                          field.value?.filter(
                                            (value) => value !== motif
                                          )
                                        );
                                  }}
                                  className="border-primary/40 data-[state=checked]:bg-primary data-[state=checked]:border-primary"
                                />
                              </FormControl>
                              <FormLabel className="font-normal cursor-pointer text-sm">
                                {motif}
                              </FormLabel>
                            </FormItem>
                          );
                        }}
                      />
                    ))}
                  </div>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="customNotes"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="font-serif text-lg">Custom Instructions</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="E.g., Make the pendant slightly larger, add emerald drops..."
                      className="bg-white/80 border-border/60 min-h-[100px] resize-none"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="space-y-3">
              <label className="font-serif text-lg font-medium block">Reference Images (Optional)</label>
              <div className="border border-dashed border-border/60 rounded-lg p-4 bg-white/40">
                <div className="flex flex-col items-center gap-3 py-3">
                  <label htmlFor="reference-upload" className="cursor-pointer w-full">
                    <div className="flex flex-col items-center gap-2">
                      <Upload className="w-6 h-6 text-muted-foreground" />
                      <p className="text-sm text-muted-foreground text-center">
                        {isUploading ? "Uploading and analyzing..." : "Upload reference designs for AI inspiration"}
                      </p>
                      {isUploading && <Loader2 className="w-4 h-4 animate-spin text-primary" />}
                    </div>
                    <input
                      id="reference-upload"
                      type="file"
                      accept="image/jpeg,image/png,image/jpg"
                      className="hidden"
                      onChange={handleFileUpload}
                      disabled={isUploading || isGenerating || isDriveImporting}
                      data-testid="input-reference-upload"
                    />
                  </label>

                  <div className="flex items-center gap-2 text-muted-foreground text-sm">
                    <span className="h-px w-8 bg-border/60"></span>
                    <span>or</span>
                    <span className="h-px w-8 bg-border/60"></span>
                  </div>

                  <Dialog open={driveDialogOpen} onOpenChange={setDriveDialogOpen}>
                    <DialogTrigger asChild>
                      <Button
                        type="button"
                        variant="outline"
                        className="gap-2"
                        disabled={isUploading || isGenerating || isDriveImporting}
                        data-testid="button-import-drive"
                      >
                        <FolderOpen className="w-4 h-4" />
                        Import from Google Drive
                      </Button>
                    </DialogTrigger>
                    <DialogContent className="sm:max-w-md">
                      <DialogHeader>
                        <DialogTitle>Import from Google Drive</DialogTitle>
                        <DialogDescription>
                          Paste the link to a Google Drive folder containing your reference images. All images in the folder will be analyzed and added.
                        </DialogDescription>
                      </DialogHeader>
                      <div className="space-y-4 py-4">
                        <Input
                          placeholder="https://drive.google.com/drive/folders/..."
                          value={driveFolderUrl}
                          onChange={(e) => setDriveFolderUrl(e.target.value)}
                          disabled={isDriveImporting}
                          data-testid="input-drive-url"
                        />
                        {isDriveImporting && (
                          <div className="space-y-2">
                            <div className="flex items-center gap-2 text-sm text-muted-foreground">
                              <Loader2 className="w-4 h-4 animate-spin" />
                              <span>Importing images... This may take a few minutes.</span>
                            </div>
                          </div>
                        )}
                      </div>
                      <DialogFooter>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => setDriveDialogOpen(false)}
                          disabled={isDriveImporting}
                        >
                          Cancel
                        </Button>
                        <Button
                          type="button"
                          onClick={handleDriveImport}
                          disabled={isDriveImporting || !driveFolderUrl.trim()}
                          data-testid="button-start-import"
                        >
                          {isDriveImporting ? (
                            <>
                              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                              Importing...
                            </>
                          ) : (
                            "Start Import"
                          )}
                        </Button>
                      </DialogFooter>
                    </DialogContent>
                  </Dialog>
                </div>
                
                {references.length > 0 && (
                  <div className="mt-4 space-y-2">
                    <p className="text-xs text-muted-foreground mb-2">{references.length} reference image(s) loaded</p>
                    {references.map((ref) => (
                      <div 
                        key={ref.id} 
                        className="flex items-center gap-3 p-2 bg-white/60 rounded border border-border/40"
                        data-testid={`reference-item-${ref.id}`}
                      >
                        <ImageIcon className="w-4 h-4 text-primary" />
                        <span className="text-sm flex-1 truncate">{ref.filename}</span>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-6 w-6"
                          onClick={() => handleDeleteReference(ref.id)}
                          disabled={isGenerating}
                          data-testid={`button-delete-reference-${ref.id}`}
                        >
                          <X className="w-3 h-3" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
            
            <div className="pt-2">
              <Button 
                type="submit" 
                className="w-full h-12 text-lg font-serif bg-primary hover:bg-primary/90 text-primary-foreground shadow-lg shadow-primary/20 transition-all hover:scale-[1.01]"
                disabled={isGenerating}
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                    Generating Sketch...
                  </>
                ) : (
                  <>
                    <Wand2 className="mr-2 h-5 w-5" />
                    Generate Design
                  </>
                )}
              </Button>
            </div>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
