import Layout from "@/components/Layout";
import DynamicProgress from "@/components/DynamicProgress";
import FocusAreas from "@/components/FocusAreas";
import TimeTracker from "@/components/TimeTracker";

const Progress = () => {
  return (
    <Layout>
      <div className="space-y-6">
        <h2 className="text-2xl font-heading font-bold text-foreground">📊 Progress & Tracking</h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <DynamicProgress />
          <FocusAreas />
        </div>

        <TimeTracker />
      </div>
    </Layout>
  );
};

export default Progress;
