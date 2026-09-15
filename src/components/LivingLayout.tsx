import { ReactNode } from "react";
import BottomNav from "@/components/BottomNav";
import AnimatedBackground from "@/components/AnimatedBackground";
import AiStatusBanner from "@/components/AiStatusBanner";
import { useDailyTheme } from "@/hooks/useDailyTheme";
import PageTransition from "@/components/PageTransition";

const LivingLayout = ({ children }: { children: ReactNode }) => {
  useDailyTheme();

  return (
    <div className="min-h-screen bg-background relative overflow-hidden">
      <AnimatedBackground />
      <AiStatusBanner />
      <BottomNav />

      {/* Main content */}
      <main className="relative z-10 min-h-screen w-full mx-auto max-w-7xl px-3 pb-24 sm:px-6 lg:px-8">
        <PageTransition>
          {children}
        </PageTransition>
      </main>

      {/* Tiny footer */}
      <footer className="relative z-10 text-center py-3">
        <p className="text-[10px] text-muted-foreground/50">
        </p>
      </footer>
    </div>
  );
};

export default LivingLayout;
