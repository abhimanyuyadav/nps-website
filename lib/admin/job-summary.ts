// Only fields displayed on the Jobs and AI screens may leave the record-reading layer.
const displayFields = [
  "_id",
  "_creationTime",
  "type",
  "status",
  "attempts",
  "maxAttempts",
  "runAt",
  "createdAt",
  "lastError",
  "resultSummary",
] as const;

export function jobSummary(row: Record<string, unknown>) {
  return Object.fromEntries(
    displayFields.filter((key) => row[key] !== undefined).map((key) => [key, row[key]]),
  );
}
