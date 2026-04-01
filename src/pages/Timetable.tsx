import LivingLayout from "@/components/LivingLayout";
import StudyTimetable from "@/components/StudyTimetable";

const Timetable = () => {
  return (
    <Layout>
      <div className="space-y-6">
        <h2 className="text-2xl font-heading font-bold text-foreground">📅 Study Timetable</h2>
        <StudyTimetable />
      </div>
    </Layout>
  );
};

export default Timetable;
