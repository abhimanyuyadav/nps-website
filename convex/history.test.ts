import { convexTest } from "convex-test";
import { expect, it } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";
import { modules } from "./test.setup";
import { initialHistory } from "../lib/content/school-history";

async function setup(role: "admin" | "editor" | "publisher") {
  const t = convexTest(schema, modules);
  const staffId = await t.run((ctx) =>
    ctx.db.insert("users", {
      clerkUserId: "staff",
      name: "Staff",
      email: "staff@example.test",
      roles: [role],
      status: "active",
      createdAt: 1,
      updatedAt: 1,
    }),
  );
  return { t, staffId, staff: t.withIdentity({ subject: "staff" }) };
}
it("shows the initial school story and rejects publication by visitors and general editors", async () => {
  const { t, staff } = await setup("editor");
  expect(await t.query(api.history.published, {})).toMatchObject({ revision: 0, content: initialHistory });
  for (const client of [t, staff])
    await expect(
      client.mutation(api.history.publish, { revision: 0, content: initialHistory }),
    ).rejects.toThrow();
});
it("publishes ordered entries together and protects newer changes against stale updates", async () => {
  const { t, staff } = await setup("publisher");
  const content = {
    ...initialHistory,
    title: "Our school story",
    milestones: [...initialHistory.milestones].reverse(),
    principals: [{ label: "Test principal", detail: "Test term", photo: "" }],
  };
  expect(await staff.mutation(api.history.publish, { revision: 0, content })).toBe(1);
  await expect(staff.mutation(api.history.publish, { revision: 0, content: initialHistory })).rejects.toThrow(
    /Reload/,
  );
  expect(await t.query(api.history.published, {})).toMatchObject({ revision: 1, content });
  const next = { ...content, principals: [], gallery: [] };
  await staff.mutation(api.history.publish, { revision: 1, content: next });
  expect(await t.query(api.history.published, {})).toMatchObject({ revision: 2, content: next });
  expect(await t.run((ctx) => ctx.db.query("auditLogs").collect())).toHaveLength(2);
});
it("rejects an incomplete gallery entry and an unapproved image source without modifying the page", async () => {
  const { t, staff } = await setup("admin");
  for (const content of [
    { ...initialHistory, banner: "https://example.test/unknown.jpg" },
    { ...initialHistory, gallery: [{ label: "Archive", detail: "", photo: "" }] },
  ]) {
    await expect(staff.mutation(api.history.publish, { content, revision: 0 })).rejects.toThrow();
  }
  expect((await t.query(api.history.published, {})).revision).toBe(0);
});
it("serves a selected library photo and protects it from deletion until it is removed from History", async () => {
  const { t, staff, staffId } = await setup("admin");
  const storageId = await t.run((ctx) => ctx.storage.store(new Blob(["fixture"], { type: "image/png" })));
  const mediaId = await t.run((ctx) =>
    ctx.db.insert("mediaAssets", {
      storageId,
      fileName: "fixture.png",
      mimeType: "image/png",
      size: 7,
      status: "ready",
      uploadedBy: staffId,
      createdAt: 1,
      updatedAt: 1,
    }),
  );
  await staff.mutation(api.history.publish, {
    revision: 0,
    content: { ...initialHistory, journeyPhoto: storageId },
  });
  expect((await t.query(api.history.published, {})).images).toEqual([
    { id: storageId, url: expect.any(String) },
  ]);
  await expect(staff.mutation(api.media.deleteMedia, { mediaId })).rejects.toThrow();
  await staff.mutation(api.history.publish, { revision: 1, content: initialHistory });
  await staff.mutation(api.media.deleteMedia, { mediaId });
});
