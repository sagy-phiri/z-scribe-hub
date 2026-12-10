import { Link } from "react-router-dom";
import logo from "@/assets/zscribe-logo.png.asset.json";

interface ZScribeLogoProps {
  size?: number;
  className?: string;
  withWordmark?: boolean;
  /** Where tapping the logo goes. Defaults to AI chat; pass null for a static logo. */
  linkTo?: string | null;
}

const ZScribeLogo = ({ size = 36, className = "", withWordmark = false, linkTo = "/chat" }: ZScribeLogoProps) => {
  const content = (
    <>
      <img
        src={logo.url}
        alt="Z-Scribe Study Hub"
        width={size}
        height={size}
        loading="eager"
        className="object-contain drop-shadow-[0_4px_12px_hsl(var(--glow-primary)/.35)]"
        style={{ width: size, height: size }}
      />
      {withWordmark && (
        <span className="font-heading font-bold text-foreground text-base sm:text-lg tracking-tight">
          Z-Scribe-Study-Hub
        </span>
      )}
    </>
  );
  if (!linkTo) return <div className={`inline-flex items-center gap-2 ${className}`}>{content}</div>;
  return (
    <Link to={linkTo} aria-label="Open AI chat" className={`inline-flex items-center gap-2 transition-transform hover:scale-105 ${className}`}>
      {content}
    </Link>
  );
};

export default ZScribeLogo;
