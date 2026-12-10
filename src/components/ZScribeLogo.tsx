import { Link } from "react-router-dom";
import { useState } from "react";

interface ZScribeLogoProps {
  size?: number;
  className?: string;
  withWordmark?: boolean;
  /** Where tapping the logo goes. Defaults to AI chat; pass null for a static logo. */
  linkTo?: string | null;
}

const ZScribeLogo = ({ size = 36, className = "", withWordmark = false, linkTo = "/chat" }: ZScribeLogoProps) => {
  const [iconFailed, setIconFailed] = useState(false);
  const content = (
    <>
      {iconFailed ? (
        <span
          role="img"
          aria-label="Z-Scribe Study Hub"
          className="grid shrink-0 place-items-center rounded-[28%] bg-gradient-to-br from-blue-500 via-cyan-400 to-violet-500 font-heading font-bold leading-none text-white"
          style={{ width: size, height: size, fontSize: size * 0.68 }}
        >
          Z
        </span>
      ) : (
        <img
          src="/app-icon.png"
          alt="Z-Scribe Study Hub"
          width={size}
          height={size}
          loading="eager"
          onError={() => setIconFailed(true)}
          className="shrink-0 object-contain drop-shadow-[0_4px_12px_hsl(var(--glow-primary)/.35)]"
          style={{ width: size, height: size }}
        />
      )}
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
