import { Navigate } from "react-router-dom";
import { useAdminAccess } from "@/hooks/useAdminAccess";
import LivingLayout from "@/components/LivingLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { HelpCircle } from "lucide-react";
import { Link } from "react-router-dom";

const QuestionsStudio = () => {
  const { isSuperAdmin, hasPermission, loading } = useAdminAccess();
  if (loading) return null;
  if (!isSuperAdmin && !hasPermission("questions_studio.view")) return <Navigate to="/" replace />;
  return (
    <LivingLayout>
      <div className="max-w-4xl mx-auto space-y-6">
        <h1 className="text-3xl font-bold flex items-center gap-2"><HelpCircle className="h-6 w-6 text-primary" /> Questions Studio</h1>
        <Card>
          <CardHeader><CardTitle className="text-base">Bulk generate, approve & publish</CardTitle></CardHeader>
          <CardContent className="text-sm space-y-2">
            <p>Use <Link to="/admin/subject-builder" className="text-primary underline">Subject Builder</Link> to bulk-generate questions for a whole subject.</p>
            <p className="text-muted-foreground text-xs">Per-question editor is rolling out in the next pass. Generated questions land in <code>zscribe_questions</code> with status <code>needs_review</code> until you approve.</p>
          </CardContent>
        </Card>
      </div>
    </LivingLayout>
  );
};
export default QuestionsStudio;
