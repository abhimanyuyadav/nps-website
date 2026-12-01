import type { SchoolField } from "../../convex/lib/schoolFormFields";

function question(
  label: string,
  kind: SchoolField["kind"] = "text",
  options: string[] = [],
  required = true,
): SchoolField {
  return { label, kind, options, required };
}

export const formTemplates = {
  blank: { title: "", description: "", fields: [question("")] },
  leave: {
    title: "Student leave request",
    description: "Tell us when the student will be away.",
    fields: [
      question("Student name"),
      question("Class"),
      question("From", "date"),
      question("To", "date"),
      question("Reason for leave", "paragraph"),
    ],
  },
  trip: {
    title: "School trip permission",
    description: "A parent or guardian should fill out this form.",
    fields: [
      question("Student name"),
      question("Class"),
      question("Parent or guardian name"),
      question("May your child join the trip?", "choice", ["Yes", "No"]),
    ],
  },
  club: {
    title: "Club sign-up",
    description: "Choose the club you would like to join.",
    fields: [
      question("Student name"),
      question("Class"),
      question("Choose a club", "choice", ["Art", "Science", "Sports"]),
      question("Why would you like to join?", "paragraph", [], false),
    ],
  },
};
export type FormTemplate = keyof typeof formTemplates;
