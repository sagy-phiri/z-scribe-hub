import { Navigate, Link } from "react-router-dom";
import { useAdminAccess } from "@/hooks/useAdminAccess";
import LivingLayout from "@/components/LivingLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Image as ImageIcon } from "lucide-react";

const VisualsStudio = () => {
  const { isSuperAdmin, hasPermission, loading } = useAdminAccess();
  if (loading) return null;
  if (!isSuperAdmin && !hasPermission("visuals_studio.view")) return <Navigate to="/" replace />;
  return (
    <LivingLayout>
      <div className="max-w-4xl mx-auto space-y-6">
        <h1 className="text-3xl font-bold flex items-center gap-2"><ImageIcon className="h-6 w-6 text-primary" /> Visuals & Diagrams Studio</h1>
        <Card>
          <CardHeader><CardTitle className="text-base">Bulk generate, approve & publish</CardTitle></CardHeader>
          <CardContent className="text-sm space-y-2">
            <p>Use <Link to="/admin/subject-builder" className="text-primary underline">Subject Builder</Link> to bulk-generate SVG diagrams for a whole subject.</p>
            <p>Per-visual SVG editor is available inside <Link to="/admin/summary-studio" className="text-primary underline">Summary Studio</Link> for each subtopic.</p>
          </CardContent>
        </Card>
      </div>
    </LivingLayout>
  );
};
export default VisualsStudio;
