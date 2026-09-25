import { useState } from "react";
import { motion } from "framer-motion";
import LivingLayout from "@/components/LivingLayout";
import { syllabi } from "@/data/syllabi";
import { BookMarked, Download, Search, ExternalLink } from "lucide-react";
import { Input } from "@/components/ui/input";
import Seo from "@/components/Seo";

const Syllabi = () => {
  const [search, setSearch] = useState("");

  const filtered = syllabi.filter(
    (s) =>
      s.subject_name.toLowerCase().includes(search.toLowerCase()) ||
      s.subject_code.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <LivingLayout>
      <Seo
        title="LGCSE Syllabi — Z-Scribe Study Hub"
        description="Official LGCSE syllabus documents from the Examinations Council of Lesotho (ECoL), in one place."
        path="/syllabi"
        jsonLd={{
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          name: "LGCSE Syllabi",
          description: "Official LGCSE syllabus documents collected for Basotho students.",
          isPartOf: { "@type": "WebSite", name: "Z-Scribe Study Hub", url: "https://z-scribe-hub.lovable.app" },
          hasPart: syllabi.map((s) => ({
            "@type": "CreativeWork",
            name: `${s.subject_name} (${s.subject_code})`,
          })),
        }}
      />
      <div className="max-w-4xl mx-auto space-y-5">
        <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
          <div className="flex items-center gap-3 mb-1">
            <div className="bg-primary/10 rounded-xl p-2.5">
              <BookMarked className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h1 className="text-2xl font-heading font-bold text-foreground">LGCSE Syllabi</h1>
              <p className="text-xs text-muted-foreground">
                Official LGCSE syllabus documents from the Examinations Council of Lesotho (ECoL).
              </p>
            </div>
          </div>
        </motion.div>

        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by subject name or code..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {filtered.map((s, i) => (
            <motion.div
              key={s.id}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.03 }}
            >
              <div className="bg-card border border-border rounded-xl p-4 hover:shadow-md hover:border-primary/30 transition-all group">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="font-heading font-bold text-foreground text-sm group-hover:text-primary transition-colors">
                      {s.subject_name}
                    </h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Code: {s.subject_code} • {s.year_range}
                    </p>
                  </div>
                  <a
                    href={s.download_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:text-primary/80 bg-primary/10 hover:bg-primary/20 px-3 py-1.5 rounded-lg transition-colors shrink-0"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    ECoL
                  </a>
                </div>
              </div>
            </motion.div>
          ))}
        </div>

        {filtered.length === 0 && (
          <div className="text-center py-12">
            <p className="text-muted-foreground text-sm">No syllabi match your search</p>
          </div>
        )}
      </div>
    </LivingLayout>
  );
};

export default Syllabi;
