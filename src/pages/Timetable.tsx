import Seo from "@/components/Seo";
import LivingLayout from "@/components/LivingLayout";
import StudyTimetable from "@/components/StudyTimetable";

const Timetable = () => {
  return (
    <LivingLayout>
      <Seo title="LGCSE Study Timetable — Z-Scribe" description="Build a personalised LGCSE study timetable, planned by AI or set up your own way." path="/timetable" />
      <StudyTimetable />
    </LivingLayout>
  );
};

export default Timetable;
