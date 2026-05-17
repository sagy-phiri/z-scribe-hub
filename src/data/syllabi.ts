export interface Syllabus {
  id: string;
  subject_name: string;
  subject_code: string;
  year_range: string;
  download_url: string;
}

// LGCSE syllabi are published by the Examinations Council of Lesotho (ECoL).
// We link to the official ECoL syllabus library; per-subject deep links can be
// swapped in here as ECoL publishes stable URLs. Codes follow ECoL's LGCSE
// numbering, not Cambridge.
const ECOL_LIBRARY = "https://www.examscouncil.org.ls/syllabi";

const subjects: Array<Omit<Syllabus, "id" | "download_url"> & { url?: string }> = [
  { subject_name: "English Language", subject_code: "0175", year_range: "Current LGCSE" },
  { subject_name: "English Literature", subject_code: "0173", year_range: "Current LGCSE" },
  { subject_name: "Mathematics", subject_code: "0180", year_range: "Current LGCSE" },
  { subject_name: "Additional Mathematics", subject_code: "0181", year_range: "Current LGCSE" },
  { subject_name: "Physics", subject_code: "0182", year_range: "Current LGCSE" },
  { subject_name: "Chemistry", subject_code: "0183", year_range: "Current LGCSE" },
  { subject_name: "Biology", subject_code: "0184", year_range: "Current LGCSE" },
  { subject_name: "Combined Science", subject_code: "0185", year_range: "Current LGCSE" },
  { subject_name: "Geography", subject_code: "0186", year_range: "Current LGCSE" },
  { subject_name: "History", subject_code: "0187", year_range: "Current LGCSE" },
  { subject_name: "Accounting", subject_code: "0188", year_range: "Current LGCSE" },
  { subject_name: "Business Studies", subject_code: "0189", year_range: "Current LGCSE" },
  { subject_name: "Economics", subject_code: "0190", year_range: "Current LGCSE" },
  { subject_name: "Computer Science", subject_code: "0191", year_range: "Current LGCSE" },
  { subject_name: "ICT", subject_code: "0192", year_range: "Current LGCSE" },
  { subject_name: "Agriculture", subject_code: "0193", year_range: "Current LGCSE" },
  { subject_name: "Religious Studies", subject_code: "0194", year_range: "Current LGCSE" },
  { subject_name: "French", subject_code: "0195", year_range: "Current LGCSE" },
  { subject_name: "Sesotho", subject_code: "0178", year_range: "Current LGCSE" },
  { subject_name: "LBSE (Life Skills)", subject_code: "0196", year_range: "Current LGCSE" },
  { subject_name: "Development Studies", subject_code: "0197", year_range: "Current LGCSE" },
];

export const syllabi: Syllabus[] = subjects.map((s, i) => ({
  id: String(i + 1),
  subject_name: s.subject_name,
  subject_code: s.subject_code,
  year_range: s.year_range,
  download_url: s.url || ECOL_LIBRARY,
}));

export const ECOL_SYLLABUS_LIBRARY = ECOL_LIBRARY;
