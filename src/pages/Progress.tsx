import LivingLayout from "@/components/LivingLayout";
import DynamicProgress from "@/components/DynamicProgress";
import FocusAreas from "@/components/FocusAreas";
import TimeTracker from "@/components/TimeTracker";
import StudentMastery from "@/components/StudentMastery";
import NextBestAssessments from "@/components/NextBestAssessments";
import { motion } from "framer-motion";
import { BarChart3 } from "lucide-react";

const Progress = () => {
  return (
    <LivingLayout>
      <div className="max-w-4xl mx-auto px-4 py-6 space-y-6">
        <motion.div
          className="flex items-center gap-3"
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
        >
          <div className="bg-stat-green/10 rounded-xl p-2.5">
            <BarChart3 className="h-5 w-5 text-stat-green" />
          </div>
          <h2 className="text-2xl font-heading font-bold text-foreground">Progress & Tracking</h2>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
            <StudentMastery />
          </motion.div>
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}>
            <NextBestAssessments />
          </motion.div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
            <DynamicProgress />
          </motion.div>
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }}>
            <FocusAreas />
          </motion.div>
        </div>

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}>
          <TimeTracker />
        </motion.div>
      </div>
    </LivingLayout>
  );
};

export default Progress;
