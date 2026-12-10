import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { lazy, Suspense, type ReactNode } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/hooks/useAuth";
import RootRedirect from "./components/RootRedirect.tsx";
import Index from "./pages/Index.tsx";
import Landing from "./pages/Landing.tsx";
import Auth from "./pages/Auth.tsx";
import ResetPassword from "./pages/ResetPassword.tsx";
import Onboarding from "./pages/Onboarding.tsx";
import Subjects from "./pages/Subjects.tsx";
import Progress from "./pages/Progress.tsx";
import Timetable from "./pages/Timetable.tsx";
import Reports from "./pages/Reports.tsx";
import Syllabi from "./pages/Syllabi.tsx";
import Videos from "./pages/Videos.tsx";
import Chat from "./pages/Chat.tsx";
import Scanner from "./pages/Scanner.tsx";
import Settings from "./pages/Settings.tsx";
import Leaderboards from "./pages/Leaderboards.tsx";
import Buddies from "./pages/Buddies.tsx";
import BuddyInvite from "./pages/BuddyInvite.tsx";
import Pilot from "./pages/Pilot.tsx";
import SubjectBuilder from "./pages/SubjectBuilder.tsx";
import UsersRoles from "./pages/UsersRoles.tsx";
import NotFound from "./pages/NotFound.tsx";
import AdminDashboard from "./pages/AdminDashboard.tsx";
import SetupPasskey from "./pages/SetupPasskey.tsx";
import PasskeyGate from "./components/PasskeyGate.tsx";
import { RequireAuth } from "@/components/routing/RequireAuth";
import { RequireAdmin } from "@/components/routing/RequireAdmin";
import { PageLoader } from "@/components/states/PageLoader";
import { AppStartupLoader } from "@/components/AppStartupLoader";
import LivingLayout from "@/components/LivingLayout";

const QuestionsStudio = lazy(() => import("./pages/QuestionsStudio.tsx"));
const SummaryStudio = lazy(() => import("./pages/SummaryStudio.tsx"));
const VisualsStudio = lazy(() => import("./pages/VisualsStudio.tsx"));
const AdminVideos = lazy(() => import("./pages/AdminVideos.tsx"));
const AdminAI = lazy(() => import("./pages/AdminAI.tsx"));
const AdminExaminer = lazy(() => import("./pages/AdminExaminer.tsx"));
const PaperPractice = lazy(() => import("./pages/PaperPractice.tsx"));
const ExamSimulator = lazy(() => import("./pages/ExamSimulator.tsx"));

const withGuard = (guard: "auth" | "admin", page: ReactNode) =>
  guard === "admin" ? <RequireAdmin>{page}</RequireAdmin> : <RequireAuth>{page}</RequireAuth>;

const withSuspense = (page: ReactNode) => (
  <Suspense fallback={<LivingLayoutFallback />}>{page}</Suspense>
);

const LivingLayoutFallback = () => (
  <LivingLayout>
    <PageLoader rows={6} />
  </LivingLayout>
);

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <AppStartupLoader />
        <BrowserRouter>
          <PasskeyGate>
          <Routes>
            <Route path="/" element={<RootRedirect />} />
            <Route path="/landing" element={<Landing />} />
            <Route path="/dashboard" element={withGuard("auth", <Index />)} />
            <Route path="/auth" element={<Auth />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/setup-passkey" element={withGuard("auth", <SetupPasskey />)} />
            <Route path="/onboarding" element={withGuard("auth", <Onboarding />)} />
            <Route path="/subjects" element={withGuard("auth", <Subjects />)} />
            <Route path="/progress" element={withGuard("auth", <Progress />)} />
            <Route path="/timetable" element={withGuard("auth", <Timetable />)} />
            <Route path="/reports" element={withGuard("auth", <Reports />)} />
            <Route path="/syllabi" element={withGuard("auth", <Syllabi />)} />
            <Route path="/videos" element={withGuard("auth", <Videos />)} />
            <Route path="/chat" element={withGuard("auth", <Chat />)} />
            <Route path="/chat/:threadId" element={withGuard("auth", <Chat />)} />
            <Route path="/scanner" element={withGuard("auth", <Scanner />)} />
            <Route path="/settings" element={withGuard("auth", <Settings />)} />
            <Route path="/exam" element={withGuard("auth", withSuspense(<ExamSimulator />))} />
            <Route path="/paper-practice" element={withGuard("auth", withSuspense(<PaperPractice />))} />
            <Route path="/papers" element={withGuard("auth", withSuspense(<PaperPractice />))} />
            <Route path="/leaderboards" element={withGuard("auth", <Leaderboards />)} />
            <Route path="/buddies" element={withGuard("auth", <Buddies />)} />
            <Route path="/buddy/:code" element={<BuddyInvite />} />
            <Route path="/pilot" element={withGuard("auth", <Pilot />)} />
            <Route path="/admin" element={withGuard("admin", <AdminDashboard />)} />
            <Route path="/admin/videos" element={withGuard("admin", withSuspense(<AdminVideos />))} />
            <Route path="/admin/ai" element={withGuard("admin", withSuspense(<AdminAI />))} />
            <Route path="/admin/examiner" element={withGuard("admin", withSuspense(<AdminExaminer />))} />
            <Route path="/admin/summary-studio" element={withGuard("admin", withSuspense(<SummaryStudio />))} />
            <Route path="/admin/subject-builder" element={withGuard("admin", <SubjectBuilder />)} />
            <Route path="/admin/questions-studio" element={withGuard("admin", withSuspense(<QuestionsStudio />))} />
            <Route path="/admin/visuals-studio" element={withGuard("admin", withSuspense(<VisualsStudio />))} />
            <Route path="/admin/users-roles" element={withGuard("admin", <UsersRoles />)} />
            {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
            <Route path="*" element={<NotFound />} />
          </Routes>
          </PasskeyGate>
        </BrowserRouter>
      </TooltipProvider>
    </AuthProvider>
  </QueryClientProvider>
);

export default App;
