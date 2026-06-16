import logo from "@/assets/zscribe-logo.png.asset.json";

interface ZScribeLogoProps {
  size?: number;
  className?: string;
  withWordmark?: boolean;
}

const ZScribeLogo = ({ size = 36, className = "", withWordmark = false }: ZScribeLogoProps) => {
  return (
    <div className={`inline-flex items-center gap-2 ${className}`}>
      <img
        src={logo.url}
        alt="Z-Scribe Study Hub"
        width={size}
        height={size}
        loading="eager"
        className="object-contain drop-shadow-[0_4px_12px_rgba(99,102,241,0.35)]"
        style={{ width: size, height: size }}
      />
      {withWordmark && (
        <span className="font-heading font-bold text-foreground text-base sm:text-lg tracking-tight">
          Z-Scribe-Study-Hub
        </span>
      )}
    </div>
  );
};

export default ZScribeLogo;
