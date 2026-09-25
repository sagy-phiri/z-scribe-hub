import Seo from "@/components/Seo";
import LivingLayout from "@/components/LivingLayout";
import StudyTimetable from "@/components/StudyTimetable";

const Timetable = () => {
  return (
    <LivingLayout>
      <Seo title="LGCSE Study Timetable — Z-Scribe" description="Build a personalised LGCSE study timetable, planned by AI or set up your own way." path="/timetable" />
      <div className="space-y-6">
        <h2 className="text-2xl font-heading font-bold text-foreground">📅 Study Timetable</h2>
        <StudyTimetable />
      </div>
    </LivingLayout>
  );
};

export default Timetable;
