import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Loader2, Wand2, Upload, X, Image as ImageIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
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
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { 
  CATEGORIES, 
  THEMES, 
  MOTIF_GROUPS,
  MATERIAL_RATIOS,
  STONES,
  DesignRequest,
  getThemePromptValue,
  getPriceRangePromptValue
} from "@/lib/jewellery-logic";
import { useToast } from "@/hooks/use-toast";

const formSchema = z.object({
  category: z.string().min(1, "Please select a category"),
  customCategory: z.string().optional(),
  theme: z.string().min(1, "Please select a theme"),
  customTheme: z.string().optional(),
  motifs: z.array(z.string()).min(1, "Select at least one motif"),
  stones: z.array(z.string()).min(1, "Select at least one stone type"),
  materialRatio: z.string().min(1, "Please select a material ratio"),
  customMaterialRatio: z.string().optional(),
  customNotes: z.string().optional(),
});

interface StyleOverrideImage {
  file: File;
  previewUrl: string;
}

interface DesignFormProps {
  onSubmit: (data: DesignRequest, styleOverride?: File) => void;
  isGenerating: boolean;
}

export function DesignForm({ onSubmit, isGenerating }: DesignFormProps) {
  const [styleOverride, setStyleOverride] = useState<StyleOverrideImage | null>(null);
  const { toast } = useToast();

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      category: "",
      customCategory: "",
      theme: "",
      customTheme: "",
      motifs: [],
      stones: [],
      materialRatio: "",
      customMaterialRatio: "",
      customNotes: "",
    },
  });

  const category = form.watch("category");
  const theme = form.watch("theme");
  const materialRatio = form.watch("materialRatio");

  const handleStyleOverrideUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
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

    const previewUrl = URL.createObjectURL(file);
    setStyleOverride({ file, previewUrl });
    event.target.value = '';
  };

  const removeStyleOverride = () => {
    if (styleOverride) {
      URL.revokeObjectURL(styleOverride.previewUrl);
      setStyleOverride(null);
    }
  };

  function handleSubmit(values: z.infer<typeof formSchema>) {
    // Convert theme display name to prompt-friendly value (without abbreviation)
    const themeValue = values.theme === "Other" 
      ? values.customTheme || "Custom Theme" 
      : getThemePromptValue(values.theme);
    
    // Convert price range to prompt-friendly value
    const priceRangeValue = values.materialRatio === "Other" 
      ? values.customMaterialRatio || "Custom Price Range" 
      : getPriceRangePromptValue(values.materialRatio);
    
    const finalData: DesignRequest = {
      category: values.category === "Other" ? values.customCategory || "Custom Category" : values.category,
      theme: themeValue,
      motifs: values.motifs,
      stones: values.stones,
      materialRatio: priceRangeValue,
      customNotes: values.customNotes
    };
    onSubmit(finalData, styleOverride?.file);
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
                    <SelectContent className="max-h-[200px]">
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
                    <SelectContent className="max-h-[200px]">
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
                  <FormLabel className="font-serif text-lg">Price Range</FormLabel>
                  <Select onValueChange={field.onChange} defaultValue={field.value}>
                    <FormControl>
                      <SelectTrigger className="bg-white/80 border-border/60 h-10">
                        <SelectValue placeholder="Select price range" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent className="max-h-[200px]">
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
                  <div className="space-y-4 max-h-64 overflow-y-auto p-3 border border-border/40 rounded-md bg-white/40">
                    {Object.entries(MOTIF_GROUPS).map(([groupName, motifs]) => (
                      <div key={groupName} className="space-y-2">
                        <h4 className="text-sm font-semibold text-foreground/80 border-b border-border/30 pb-1">
                          {groupName}
                        </h4>
                        <div className="grid grid-cols-2 gap-1">
                          {motifs.map((motif) => (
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
                                        data-testid={`checkbox-motif-${motif.toLowerCase().replace(/\s+/g, '-')}`}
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
                      </div>
                    ))}
                  </div>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="stones"
              render={() => (
                <FormItem>
                  <FormLabel className="font-serif text-lg mb-2 block">Stones</FormLabel>
                  <div className="grid grid-cols-2 gap-2 p-3 border border-border/40 rounded-md bg-white/40">
                    {STONES.map((stone) => (
                      <FormField
                        key={stone}
                        control={form.control}
                        name="stones"
                        render={({ field }) => {
                          return (
                            <FormItem
                              key={stone}
                              className="flex flex-row items-start space-x-2 space-y-0 rounded-md border border-transparent hover:bg-secondary/20 p-2 transition-colors cursor-pointer"
                            >
                              <FormControl>
                                <Checkbox
                                  checked={field.value?.includes(stone)}
                                  onCheckedChange={(checked) => {
                                    return checked
                                      ? field.onChange([...field.value, stone])
                                      : field.onChange(
                                          field.value?.filter(
                                            (value) => value !== stone
                                          )
                                        );
                                  }}
                                  className="border-primary/40 data-[state=checked]:bg-primary data-[state=checked]:border-primary"
                                  data-testid={`checkbox-stone-${stone.toLowerCase().replace(/\s+/g, '-')}`}
                                />
                              </FormControl>
                              <FormLabel className="font-normal cursor-pointer text-sm">
                                {stone}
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
              <label className="font-serif text-lg font-medium block">Style Override (Optional)</label>
              <p className="text-sm text-muted-foreground -mt-2">
                Upload an image to override the style. Otherwise, AI will use similar designs from your Reference Library.
              </p>
              <div className="border border-dashed border-border/60 rounded-lg p-4 bg-white/40">
                {styleOverride ? (
                  <div className="flex items-center gap-4">
                    <div className="w-20 h-20 rounded-lg overflow-hidden border border-border/40 flex-shrink-0">
                      <img 
                        src={styleOverride.previewUrl} 
                        alt="Style override" 
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{styleOverride.file.name}</p>
                      <p className="text-xs text-muted-foreground">This image will be used as the style reference</p>
                    </div>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8 flex-shrink-0"
                      onClick={removeStyleOverride}
                      disabled={isGenerating}
                      data-testid="button-remove-style-override"
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  </div>
                ) : (
                  <label htmlFor="style-override-upload" className="cursor-pointer block">
                    <div className="flex flex-col items-center gap-2 py-4">
                      <Upload className="w-6 h-6 text-muted-foreground" />
                      <p className="text-sm text-muted-foreground text-center">
                        Click to upload a reference image for style override
                      </p>
                    </div>
                    <input
                      id="style-override-upload"
                      type="file"
                      accept="image/jpeg,image/png,image/jpg"
                      className="hidden"
                      onChange={handleStyleOverrideUpload}
                      disabled={isGenerating}
                      data-testid="input-style-override"
                    />
                  </label>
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
