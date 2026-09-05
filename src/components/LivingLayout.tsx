import { ReactNode } from "react";
import FloatingNav from "@/components/FloatingNav";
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
      <FloatingNav />

      {/* Main content */}
      <main className="relative z-10 min-h-[100dvh] w-full px-3 pb-20 pt-3 sm:px-5 sm:pb-8 sm:pt-5 lg:px-8">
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
