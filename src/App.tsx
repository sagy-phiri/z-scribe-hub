import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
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
import ExamSimulator from "./pages/ExamSimulator.tsx";
import Leaderboards from "./pages/Leaderboards.tsx";
import Buddies from "./pages/Buddies.tsx";
import BuddyInvite from "./pages/BuddyInvite.tsx";
import Pilot from "./pages/Pilot.tsx";
import AdminVideos from "./pages/AdminVideos.tsx";
import AdminAI from "./pages/AdminAI.tsx";
import AdminExaminer from "./pages/AdminExaminer.tsx";
import SummaryStudio from "./pages/SummaryStudio.tsx";
import SubjectBuilder from "./pages/SubjectBuilder.tsx";
import QuestionsStudio from "./pages/QuestionsStudio.tsx";
import VisualsStudio from "./pages/VisualsStudio.tsx";
import UsersRoles from "./pages/UsersRoles.tsx";
import NotFound from "./pages/NotFound.tsx";
import OAuthConsent from "./pages/OAuthConsent.tsx";
import AdminDashboard from "./pages/AdminDashboard.tsx";
import SetupPasskey from "./pages/SetupPasskey.tsx";
import PasskeyGate from "./components/PasskeyGate.tsx";
import PaperPractice from "./pages/PaperPractice.tsx";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <PasskeyGate>
          <Routes>
            <Route path="/" element={<RootRedirect />} />
            <Route path="/landing" element={<Landing />} />
            <Route path="/dashboard" element={<Index />} />
            <Route path="/auth" element={<Auth />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/setup-passkey" element={<SetupPasskey />} />
            <Route path="/onboarding" element={<Onboarding />} />
            <Route path="/subjects" element={<Subjects />} />
            <Route path="/progress" element={<Progress />} />
            <Route path="/timetable" element={<Timetable />} />
            <Route path="/reports" element={<Reports />} />
            <Route path="/syllabi" element={<Syllabi />} />
            <Route path="/videos" element={<Videos />} />
            <Route path="/chat" element={<Chat />} />
            <Route path="/chat/:threadId" element={<Chat />} />
            <Route path="/scanner" element={<Scanner />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/exam" element={<ExamSimulator />} />
            <Route path="/paper-practice" element={<PaperPractice />} />
            <Route path="/papers" element={<PaperPractice />} />
            <Route path="/leaderboards" element={<Leaderboards />} />
            <Route path="/buddies" element={<Buddies />} />
            <Route path="/buddy/:code" element={<BuddyInvite />} />
            <Route path="/pilot" element={<Pilot />} />
            <Route path="/admin" element={<AdminDashboard />} />
            <Route path="/admin/videos" element={<AdminVideos />} />
            <Route path="/admin/ai" element={<AdminAI />} />
            <Route path="/admin/examiner" element={<AdminExaminer />} />
            <Route path="/admin/summary-studio" element={<SummaryStudio />} />
            <Route path="/admin/subject-builder" element={<SubjectBuilder />} />
            <Route path="/admin/questions-studio" element={<QuestionsStudio />} />
            <Route path="/admin/visuals-studio" element={<VisualsStudio />} />
            <Route path="/admin/users-roles" element={<UsersRoles />} />
            <Route path="/.lovable/oauth/consent" element={<OAuthConsent />} />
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
