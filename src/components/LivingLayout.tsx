import { ReactNode } from "react";
import FloatingNav from "@/components/FloatingNav";
import AnimatedBackground from "@/components/AnimatedBackground";
import { useDailyTheme } from "@/hooks/useDailyTheme";
import PageTransition from "@/components/PageTransition";

const LivingLayout = ({ children }: { children: ReactNode }) => {
  useDailyTheme();

  return (
    <div className="min-h-screen bg-background relative overflow-hidden">
      <AnimatedBackground />
      <FloatingNav />

      {/* Main content */}
      <main className="relative z-10 min-h-screen">
        <PageTransition>
          {children}
        </PageTransition>
      </main>

      {/* Tiny footer */}
      <footer className="relative z-10 text-center py-3">
        <p className="text-[10px] text-muted-foreground/50">
          BY <span className="font-semibold text-muted-foreground/70">RETHABILE PHIRI</span> • Z-scribe
        </p>
      </footer>
    </div>
  );
};

export default LivingLayout;
