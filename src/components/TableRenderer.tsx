import type { ParsedTable } from "@/lib/questionParse";

/** Mobile-friendly table for stems / answer prompts. Dark-theme compatible. */
const TableRenderer = ({ table, caption }: { table: ParsedTable; caption?: string }) => {
  if (!table || !table.columns?.length) return null;
  return (
    <div className="rounded-2xl border border-border/40 bg-background/40 overflow-hidden">
      {caption && <div className="px-3 py-2 text-xs text-muted-foreground border-b border-border/30">{caption}</div>}
      <div className="overflow-x-auto">
        <table className="w-full text-xs sm:text-sm border-collapse">
          <thead className="bg-primary/10">
            <tr>
              {table.columns.map((c, i) => (
                <th key={i} className="text-left font-semibold px-3 py-2 text-foreground whitespace-nowrap">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((r, ri) => (
              <tr key={ri} className="odd:bg-background/20 even:bg-background/40 border-t border-border/20">
                {table.columns.map((_, ci) => (
                  <td key={ci} className="px-3 py-2 align-top text-foreground/90">
                    {r[ci] ?? ""}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default TableRenderer;
