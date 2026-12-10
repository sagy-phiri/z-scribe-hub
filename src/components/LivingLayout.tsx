import { ReactNode } from "react";
import BottomNav from "@/components/BottomNav";
import AnimatedBackground from "@/components/AnimatedBackground";
import AiStatusBanner from "@/components/AiStatusBanner";
import { useDailyTheme } from "@/hooks/useDailyTheme";
import PageTransition from "@/components/PageTransition";
import { OfflineBanner } from "@/components/states/OfflineBanner";
import ZScribeLogo from "@/components/ZScribeLogo";

interface LivingLayoutProps {
  children: ReactNode;
  fullBleed?: boolean;
  showBrand?: boolean;
}

const LivingLayout = ({ children, fullBleed = false, showBrand = true }: LivingLayoutProps) => {
  useDailyTheme();

  if (fullBleed) {
    return (
      <div className="relative h-[100dvh] overflow-hidden bg-background">
        <OfflineBanner />
        <AnimatedBackground />
        <AiStatusBanner />
        <BottomNav />
        <main className="relative z-10 h-full w-full">{children}</main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background relative overflow-hidden">
      <OfflineBanner />
      <AnimatedBackground />
      <AiStatusBanner />
      <BottomNav />
      <main className="relative z-10 min-h-screen w-full mx-auto max-w-7xl px-3 pb-24 sm:px-6 lg:px-8">
        {showBrand && (
          <header className="flex items-center py-4">
            <ZScribeLogo size={36} withWordmark linkTo="/" />
          </header>
        )}
        <PageTransition>{children}</PageTransition>
      </main>
    </div>
  );
};

export default LivingLayout;
