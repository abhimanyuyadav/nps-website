import { convexTest } from "convex-test";
import { expect, it } from "vitest";
import { api, internal } from "./_generated/api";
import schema from "./schema";
import { modules } from "./test.setup";
import { formTemplates } from "../lib/admin/school-form-templates";

it("keeps a published link and original answers through edits, closure and archiving", async () => {
  const t = convexTest(schema, modules);
  const admin = t.withIdentity({ subject: "teacher" });
  await t.run((ctx) =>
    ctx.db.insert("users", {
      clerkUserId: "teacher",
      name: "Test teacher",
      email: "teacher@example.test",
      roles: ["admin"],
      status: "active",
      createdAt: 1,
      updatedAt: 1,
    }),
  );
  const template = formTemplates.club;
  const id = await admin.mutation(api.schoolForms.saveDraft, { ...template, publish: true });
  const send = (revision: number, submissionId: string, answers: string[]) =>
    t.mutation(internal.schoolForms.record, {
      id,
      revision,
      submissionId,
      email: "student@example.test",
      fingerprint: "fixture",
      answers,
    });
  await send(1, "first", ["Student One", "8", "Art", ""]);
  // Simulate a response saved by the earlier version, before labels were captured.
  await t.run(async (ctx) => {
    const old = await ctx.db.query("schoolResponses").unique();
    await ctx.db.patch("schoolResponses", old!._id, { questionLabels: undefined });
  });
  const fields = [{ ...template.fields[2], label: "Club for next term" }, template.fields[0]];
  const edited = { ...template, id, revision: 1, fields };
  await expect(t.mutation(api.schoolForms.saveDraft, edited)).rejects.toThrow();
  expect(await admin.mutation(api.schoolForms.saveDraft, edited)).toBe(id);
  await expect(admin.mutation(api.schoolForms.saveDraft, edited)).rejects.toThrow();
  await expect(send(1, "stale", ["Student", "8", "Science", ""])).rejects.toThrow();
  const live = await t.query(api.schoolForms.publicForm, { id });
  expect(live).toMatchObject({ _id: id, revision: 2, fields });
  expect(live).not.toHaveProperty("originalLabels");
  await send(2, "second", ["Science", "Student Two"]);
  await expect(admin.mutation(api.schoolForms.remove, { id, revision: 2, action: "delete" })).rejects.toThrow(
    /answers/,
  );
  await admin.mutation(api.schoolForms.setStatus, { id, revision: 2, status: "closed" });
  await expect(send(3, "closed", ["Science", "Student Three"])).rejects.toThrow();
  await admin.mutation(api.schoolForms.remove, { id, revision: 3, action: "archive" });
  expect(await t.query(api.schoolForms.publicForm, { id })).toBeNull();
  expect(await t.query(api.schoolForms.openForms, {})).toEqual([]);
  await expect(
    admin.mutation(api.schoolForms.setStatus, { id, revision: 4, status: "open" }),
  ).rejects.toThrow();
  const form = (
    await admin.query(api.schoolForms.staffList, { paginationOpts: { cursor: null, numItems: 10 } })
  ).page[0];
  expect(form.status).toBe("archived");
  const answers = (
    await admin.query(internal.schoolForms.responses, { id, paginationOpts: { cursor: null, numItems: 10 } })
  ).page;
  expect(answers).toHaveLength(2);
  expect(
    answers.map((row) => (row.questionLabels ?? form.originalLabels)!.map((q, i) => [q, row.answers[i]])),
  ).toEqual([
    [
      ["Club for next term", "Science"],
      ["Student name", "Student Two"],
    ],
    [
      ["Student name", "Student One"],
      ["Class", "8"],
      ["Choose a club", "Art"],
      ["Why would you like to join?", ""],
    ],
  ]);
});

it("lets only approved admins delete empty forms; drafts stay private", async () => {
  const t = convexTest(schema, modules);
  const admin = t.withIdentity({ subject: "head" });
  const editor = t.withIdentity({ subject: "editor" });
  await t.run(async (ctx) => {
    for (const role of ["admin", "editor"] as const)
      await ctx.db.insert("users", {
        clerkUserId: role === "admin" ? "head" : "editor",
        name: "Test",
        email: "test@example.test",
        status: "active",
        roles: [role],
        createdAt: 1,
        updatedAt: 1,
      });
  });
  for (const template of [
    formTemplates.leave,
    formTemplates.trip,
    {
      ...formTemplates.blank,
      title: "Library",
      fields: [{ ...formTemplates.blank.fields[0], label: "Book title" }],
    },
  ]) {
    const id = await admin.mutation(api.schoolForms.saveDraft, template);
    expect(await t.query(api.schoolForms.publicForm, { id })).toBeNull();
    await admin.mutation(api.schoolForms.saveDraft, { ...template, id, revision: 1, publish: true });
    expect(await admin.query(api.schoolForms.hasResponses, { id })).toBe(false);
    for (const caller of [t, editor]) {
      await expect(
        caller.mutation(api.schoolForms.remove, { id, revision: 2, action: "delete" }),
      ).rejects.toThrow();
      await expect(
        caller.mutation(api.schoolForms.saveDraft, { ...template, id, revision: 2 }),
      ).rejects.toThrow();
    }
    await admin.mutation(api.schoolForms.remove, { id, revision: 2, action: "delete" });
    expect(await t.run((ctx) => ctx.db.get("schoolForms", id))).toBeNull();
  }
});
