/** Renders an SVG string or an image URL safely. Hides obvious placeholder/
 *  base64-text junk so students never see raw markdown image syntax. */
const VisualRenderer = ({
  svg,
  imageUrl,
  alt = "Question visual",
}: {
  svg?: string | null;
  imageUrl?: string | null;
  alt?: string;
}) => {
  const cleanSvg = (svg || "").trim();
  const looksLikeRealSvg = cleanSvg.startsWith("<svg") && cleanSvg.includes("</svg>");

  if (looksLikeRealSvg) {
    return (
      <div className="rounded-2xl border border-border/30 bg-white p-2 sm:p-3 overflow-auto max-h-[60vh]">
        <div className="w-full" dangerouslySetInnerHTML={{ __html: cleanSvg }} />
      </div>
    );
  }

  if (imageUrl && /^https?:\/\//i.test(imageUrl)) {
    return (
      <img
        src={imageUrl}
        alt={alt}
        className="rounded-2xl border border-border/30 bg-white w-full object-contain max-h-[60vh]"
        loading="lazy"
      />
    );
  }

  return null;
};

export default VisualRenderer;
