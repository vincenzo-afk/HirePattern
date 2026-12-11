const R: Record<string, string> = {
  "Aptitude": "https://www.indiabix.com/aptitude/questions-and-answers/",
  "Logical Reasoning": "https://www.indiabix.com/logical-reasoning/questions-and-answers/",
  "Basic Coding": "https://www.geeksforgeeks.org/explore?category=Arrays&difficulty=Basic",
  "OOP": "https://www.geeksforgeeks.org/object-oriented-programming-oops-concept-in-java/",
  "DBMS & SQL": "https://sqlbolt.com/",
  "Operating Systems": "https://www.geeksforgeeks.org/operating-systems/",
  "Pseudocode & Output Prediction": "https://www.geeksforgeeks.org/quiz-corner-gq/",
  "DSA": "https://neetcode.io/roadmap",
  "Communication": "https://www.coursera.org/learn/communication-skills",
  "C & Pointers": "https://www.geeksforgeeks.org/pointers-in-c-and-c-set-1-introduction-arithmetic-and-array/",
  "Problem Solving (Patterns/Strings)": "https://www.geeksforgeeks.org/pattern-programs-in-c/",
  "Low-Level Design": "https://github.com/ashishps1/awesome-low-level-design",
  "Puzzles": "https://www.geeksforgeeks.org/puzzles/",
  "Memory Management": "https://www.geeksforgeeks.org/dynamic-memory-allocation-in-c-using-malloc-calloc-free-and-realloc/",
  "Written Communication": "https://www.grammarly.com/blog/category/handbook/",
  "Computer Networks": "https://www.geeksforgeeks.org/computer-network-tutorials/",
  "Debugging (Automata Fix)": "https://www.geeksforgeeks.org/debugging-in-c/",
  "Web Fundamentals": "https://developer.mozilla.org/en-US/docs/Learn",
  "Cloud Fundamentals": "https://learn.microsoft.com/en-us/training/paths/microsoft-azure-fundamentals-describe-cloud-concepts/",
  "Leadership Principles": "https://www.amazon.jobs/content/en/our-workplace/leadership-principles",
  "System Design Basics": "https://github.com/donnemartin/system-design-primer",
  "Probability & Puzzles": "https://www.geeksforgeeks.org/engineering-mathematics/probability-gq/",
  "Project Depth": "https://github.com/topics/final-year-project",
};
export function resourceFor(skill: string): string {
  return R[skill] ?? `https://www.geeksforgeeks.org/search?gq=${encodeURIComponent(skill)}`;
}
