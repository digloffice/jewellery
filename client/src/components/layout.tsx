import { ReactNode } from "react";
import { Sparkles, Diamond } from "lucide-react";

export function Layout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col font-sans bg-background text-foreground relative overflow-hidden">
      {/* Decorative background elements */}
      <div className="absolute top-0 left-0 w-full h-24 bg-gradient-to-b from-white to-transparent opacity-80 z-10 pointer-events-none" />
      <div className="fixed -top-[20%] -right-[10%] w-[50vw] h-[50vw] bg-secondary/20 rounded-full blur-[100px] pointer-events-none" />
      <div className="fixed top-[40%] -left-[10%] w-[30vw] h-[30vw] bg-accent/20 rounded-full blur-[80px] pointer-events-none" />

      <header className="border-b border-border/40 bg-white/50 backdrop-blur-sm sticky top-0 z-50">
        <div className="container mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-primary/10 rounded-full flex items-center justify-center border border-primary/20">
              <Diamond className="w-4 h-4 text-primary" />
            </div>
            <h1 className="text-xl font-serif font-semibold text-foreground tracking-wide">
              Jewellery<span className="text-primary">Design</span>Brain
            </h1>
          </div>
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-muted-foreground">
            <a href="#" className="hover:text-primary transition-colors">Archive</a>
            <a href="#" className="hover:text-primary transition-colors">Collections</a>
            <a href="#" className="hover:text-primary transition-colors">Settings</a>
          </nav>
        </div>
      </header>

      <main className="flex-1 container mx-auto px-4 py-8 relative z-0">
        {children}
      </main>

      <footer className="border-t border-border/40 bg-white/30 py-6 mt-12">
        <div className="container mx-auto px-4 text-center text-sm text-muted-foreground font-serif">
          <p>© 2025 Jewellery Design Brain. Crafted for Designers.</p>
        </div>
      </footer>
    </div>
  );
}
