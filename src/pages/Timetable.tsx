import LivingLayout from "@/components/LivingLayout";
import StudyTimetable from "@/components/StudyTimetable";

const Timetable = () => {
  return (
    <LivingLayout>
      <div className="space-y-6">
        <h2 className="text-2xl font-heading font-bold text-foreground">📅 Study Timetable</h2>
        <StudyTimetable />
      </div>
    </LivingLayout>
  );
};

export default Timetable;
