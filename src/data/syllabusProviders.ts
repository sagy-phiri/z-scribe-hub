import { subjects, type Subject } from "@/data/subjects";

export interface SyllabusProvider {
  key: string;
  name: string;
  subjectKeys: string[];
  subjects: Record<string, Subject>;
}

const provider = (key: string, name: string, subjectKeys: string[]): SyllabusProvider => ({
  key,
  name,
  subjectKeys,
  subjects: Object.fromEntries(subjectKeys.flatMap((subjectKey) => {
    const subject = subjects[subjectKey];
    return subject ? [[subjectKey, subject]] : [];
  })),
});

export const syllabusProviders: SyllabusProvider[] = [
  provider("biology", "LGCSE Biology", ["biology"]),
  provider("physical-science", "Physical Science", ["LGCSE Physical Science (0181)"]),
  provider("mathematics", "LGCSE Mathematics", ["mathematics"]),
];

export const getSyllabusProvider = (key: string) => syllabusProviders.find((item) => item.key === key);