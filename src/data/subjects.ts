export interface Subtopic {
  id: string;
  name: string;
}

export interface Topic {
  id: string;
  name: string;
  subtopics: string[];
}

export interface Subject {
  name: string;
  icon: string;
  topics: Topic[];
}

export const subjects: Record<string, Subject> = {
  mathematics: {
    name: "Mathematics",
    icon: "📐",
    topics: [
      { id: "algebra", name: "Algebra", subtopics: ["Quadratic Equations", "Simultaneous Equations", "Inequalities", "Polynomials"] },
      { id: "calculus", name: "Calculus", subtopics: ["Differentiation", "Integration", "Limits", "Applications"] },
      { id: "geometry", name: "Geometry", subtopics: ["Circles", "Triangles", "Coordinate Geometry", "Vectors"] },
      { id: "statistics", name: "Statistics", subtopics: ["Probability", "Distributions", "Hypothesis Testing", "Data Representation"] },
    ],
  },
  physics: {
    name: "Physics",
    icon: "⚛️",
    topics: [
      { id: "mechanics", name: "Mechanics", subtopics: ["Kinematics", "Forces", "Energy", "Momentum"] },
      { id: "waves", name: "Waves", subtopics: ["Wave Properties", "Sound", "Light", "Electromagnetic Spectrum"] },
      { id: "electricity", name: "Electricity", subtopics: ["Circuits", "Current", "Resistance", "Electromagnetic Induction"] },
      { id: "nuclear", name: "Nuclear Physics", subtopics: ["Radioactivity", "Nuclear Fission", "Nuclear Fusion", "Particle Physics"] },
    ],
  },
  chemistry: {
    name: "Chemistry",
    icon: "🧪",
    topics: [
      { id: "organic", name: "Organic Chemistry", subtopics: ["Alkanes", "Alkenes", "Alcohols", "Carboxylic Acids"] },
      { id: "inorganic", name: "Inorganic Chemistry", subtopics: ["Periodic Table", "Group 2", "Group 17", "Transition Metals"] },
      { id: "physical", name: "Physical Chemistry", subtopics: ["Atomic Structure", "Bonding", "Energetics", "Kinetics"] },
    ],
  },
  biology: {
    name: "Biology",
    icon: "🧬",
    topics: [
      { id: "cells", name: "Cell Biology", subtopics: ["Cell Structure", "Cell Division", "Transport", "Enzymes"] },
      { id: "genetics", name: "Genetics", subtopics: ["DNA Structure", "Gene Expression", "Inheritance", "Mutations"] },
      { id: "ecology", name: "Ecology", subtopics: ["Ecosystems", "Biodiversity", "Population Dynamics", "Conservation"] },
    ],
  },
  computerScience: {
    name: "Computer Science",
    icon: "💻",
    topics: [
      { id: "programming", name: "Programming", subtopics: ["Data Types", "Control Structures", "Functions", "OOP"] },
      { id: "dataStructures", name: "Data Structures", subtopics: ["Arrays", "Linked Lists", "Trees", "Graphs"] },
      { id: "algorithms", name: "Algorithms", subtopics: ["Sorting", "Searching", "Recursion", "Dynamic Programming"] },
    ],
  },
};
