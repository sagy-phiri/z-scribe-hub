import Seo from "@/components/Seo";
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import LivingLayout from "@/components/LivingLayout";
import { FileText, Download, Search, Filter } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

interface Report {
  id: string;
  subject_name: string;
  subject_code: string;
  year: number;
  title: string;
  download_url: string;
}

const Reports = () => {
  const { user } = useAuth();
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedYear, setSelectedYear] = useState<number | null>(null);

  useEffect(() => {
    const load = async () => {
      const { data } = await supabase
        .from("examiner_reports")
        .select("*")
        .order("subject_name")
        .order("year", { ascending: false });
      setReports(data || []);
      setLoading(false);
    };
    load();
  }, []);

  const years = [...new Set(reports.map((r) => r.year))].sort((a, b) => b - a);

  const filtered = reports.filter((r) => {
    const matchesSearch =
      r.subject_name.toLowerCase().includes(search.toLowerCase()) ||
      r.subject_code.includes(search);
    const matchesYear = selectedYear ? r.year === selectedYear : true;
    return matchesSearch && matchesYear;
  });

  // Group by subject
  const grouped = filtered.reduce<Record<string, Report[]>>((acc, r) => {
    if (!acc[r.subject_name]) acc[r.subject_name] = [];
    acc[r.subject_name].push(r);
    return acc;
  }, {});

  return (
    <LivingLayout>
      <Seo title="Study Reports — Z-Scribe" description="Weekly LGCSE study reports showing your progress, strengths and topics to revise." path="/reports" />
      <div className="space-y-5">
        <div>
          <h2 className="text-2xl font-heading font-bold text-foreground">📄 Examiner Reports</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Download official LGCSE examiner reports from ECoL
          </p>
        </div>

        {/* Filters */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search by subject name or code..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1">
            <Button
              variant={selectedYear === null ? "default" : "outline"}
              size="sm"
              onClick={() => setSelectedYear(null)}
            >
              All Years
            </Button>
            {years.map((y) => (
              <Button
                key={y}
                variant={selectedYear === y ? "default" : "outline"}
                size="sm"
                onClick={() => setSelectedYear(y)}
              >
                {y}
              </Button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center py-12">
            <div className="h-8 w-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
          </div>
        ) : Object.keys(grouped).length === 0 ? (
          <div className="text-center py-12">
            <Filter className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
            <p className="text-muted-foreground">No reports match your filters</p>
          </div>
        ) : (
          <div className="space-y-4">
            {Object.entries(grouped)
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([subject, subReports]) => (
                <div key={subject} className="bg-card rounded-xl border border-border overflow-hidden">
                  <div className="bg-gradient-to-r from-primary/10 to-transparent px-5 py-3 border-b border-border">
                    <h3 className="font-heading font-bold text-foreground flex items-center gap-2">
                      <FileText className="h-4 w-4 text-primary" />
                      {subject}
                      <span className="text-xs font-normal text-muted-foreground ml-auto">
                        {subReports[0].subject_code}
                      </span>
                    </h3>
                  </div>
                  <div className="divide-y divide-border">
                    {subReports
                      .sort((a, b) => b.year - a.year)
                      .map((report) => (
                        <div
                          key={report.id}
                          className="px-5 py-3 flex items-center justify-between hover:bg-secondary/30 transition-colors"
                        >
                          <div>
                            <p className="text-sm font-medium text-card-foreground">{report.title}</p>
                            <p className="text-xs text-muted-foreground">Year: {report.year}</p>
                          </div>
                          <a
                            href={report.download_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:text-primary/80 bg-primary/10 hover:bg-primary/20 px-3 py-1.5 rounded-lg transition-colors"
                          >
                            <Download className="h-3.5 w-3.5" />
                            Download
                          </a>
                        </div>
                      ))}
                  </div>
                </div>
              ))}
          </div>
        )}
      </div>
    </LivingLayout>
  );
};

export default Reports;
