import LivingLayout from "@/components/LivingLayout";
import FocusAreas from "@/components/FocusAreas";
import TimeTracker from "@/components/TimeTracker";
import StudentMastery from "@/components/StudentMastery";
import NextBestAssessments from "@/components/NextBestAssessments";
import ReadinessCard from "@/components/progress/ReadinessCard";
import ActivityStrip from "@/components/progress/ActivityStrip";
import SubjectBreakdown from "@/components/progress/SubjectBreakdown";
import CoachInsights from "@/components/progress/CoachInsights";
import { useProgressData } from "@/hooks/useProgressData";
import { Button } from "@/components/ui/button";
import { motion } from "framer-motion";
import { BarChart3, RefreshCw, AlertTriangle } from "lucide-react";
import Seo from "@/components/Seo";

const Progress = () => {
  const { overview, activity, subjectRows, loading, error, refetch } = useProgressData(14);

  return (
    <LivingLayout>
      <Seo
        title="Your Progress & Exam Readiness | Z-Scribe"
        description="See exactly how ready you are for your LGCSE exams: readiness score, accuracy, syllabus coverage, streaks and what to study next."
        path="/progress"
      />
      <div className="mx-auto w-full max-w-4xl xl:max-w-5xl space-y-5 px-0 sm:px-2 py-6">
        <motion.div
          className="flex items-center justify-between gap-3"
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
        >
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-stat-green/10 p-2.5">
              <BarChart3 className="h-5 w-5 text-stat-green" strokeWidth={1.75} />
            </div>
            <div>
              <h1 className="text-2xl font-heading font-bold text-foreground">Progress</h1>
              <p className="text-xs text-muted-foreground">What's working, what's not, and what to do next</p>
            </div>
          </div>
          <Button variant="ghost" size="icon" onClick={refetch} aria-label="Refresh progress">
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} strokeWidth={1.75} />
          </Button>
        </motion.div>

        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <div className="space-y-4">
            <div className="h-56 animate-pulse rounded-2xl bg-secondary/50" />
            <div className="h-40 animate-pulse rounded-2xl bg-secondary/50" />
            <div className="h-64 animate-pulse rounded-2xl bg-secondary/50" />
          </div>
        ) : (
          <>
            <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
              <ReadinessCard o={overview} />
            </motion.div>

            <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.03 }}>
              <CoachInsights o={overview} rows={subjectRows} />
            </motion.div>

            <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}>
              <ActivityStrip days={activity} />
            </motion.div>

            <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
              <SubjectBreakdown
                rows={[...subjectRows].sort((a, b) =>
                  (a.questions_attempted === 0 ? 101 : a.accuracy) - (b.questions_attempted === 0 ? 101 : b.accuracy))}
              />
            </motion.div>
          </>
        )}

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}>
            <StudentMastery />
          </motion.div>
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
            <NextBestAssessments />
          </motion.div>
        </div>

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }}>
          <FocusAreas />
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}>
          <TimeTracker />
        </motion.div>
      </div>
    </LivingLayout>
  );
};

export default Progress;
