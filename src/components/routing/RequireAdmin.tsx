import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { useAdminAccess } from "@/hooks/useAdminAccess";
import { Button } from "@/components/ui/button";
import { PageLoader } from "@/components/states/PageLoader";
import LivingLayout from "@/components/LivingLayout";

export function RequireAdmin({ children }: { children: ReactNode }) {
  const { loading: authLoading } = useAuth();
  const { loading: adminLoading, isSuperAdmin, canSeeAdminMenu } = useAdminAccess();
  const navigate = useNavigate();

  if (authLoading || adminLoading) return <LivingLayout><PageLoader /></LivingLayout>;
  if (!isSuperAdmin && !canSeeAdminMenu) {
    return (
      <LivingLayout>
        <div className="mx-auto max-w-md py-16 text-center">
          <h1 className="text-2xl font-heading font-bold">This page is for Z-Scribe admins</h1>
          <p className="mt-2 text-muted-foreground">You don't have permission to open this page.</p>
          <Button className="mt-6" onClick={() => navigate("/dashboard")}>Back to home</Button>
        </div>
      </LivingLayout>
    );
  }
  return <>{children}</>;
}
