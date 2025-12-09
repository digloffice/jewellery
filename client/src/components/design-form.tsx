import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Loader2, Wand2, Upload } from "lucide-react";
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

const formSchema = z.object({
  category: z.string().min(1, "Please select a category"),
  theme: z.string().min(1, "Please select a theme"),
  motifs: z.array(z.string()).min(1, "Select at least one motif"),
  materialRatio: z.string().min(1, "Please select a material ratio"),
  customNotes: z.string().optional(),
});

interface DesignFormProps {
  onSubmit: (data: DesignRequest) => void;
  isGenerating: boolean;
}

export function DesignForm({ onSubmit, isGenerating }: DesignFormProps) {
  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      category: "",
      theme: "",
      motifs: [],
      materialRatio: "",
      customNotes: "",
    },
  });

  function handleSubmit(values: z.infer<typeof formSchema>) {
    onSubmit(values);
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
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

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
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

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
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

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
