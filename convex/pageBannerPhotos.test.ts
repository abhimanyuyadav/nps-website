import { convexTest } from "convex-test";
import { makeFunctionReference } from "convex/server";
import { expect, it } from "vitest";
import schema from "./schema";
import { modules } from "./test.setup";
import { withoutBuilding } from "../lib/content/page-photos";
const save = makeFunctionReference<"mutation">("pageBannerPhotos:publish");
const read = makeFunctionReference<"query">("pageBannerPhotos:getPublished");
it("publishes and removes an approved banner on just the selected page", async () => {
  const t = convexTest(schema, modules);
  const actor = await t.run((ctx) =>
    ctx.db.insert("users", {
      clerkUserId: "banner-staff",
      name: "Editor",
      email: "editor@example.edu.np",
      roles: ["publisher"],
      status: "active",
      createdAt: 1,
      updatedAt: 1,
    }),
  );
  const staff = t.withIdentity({
    subject: "banner-staff",
    issuer: process.env.CLERK_JWT_ISSUER_DOMAIN!,
    email: "editor@example.edu.np",
  });
  const storageId = await t.run((ctx) => ctx.storage.store(new Blob(["sample"], { type: "image/webp" })));
  const path = "/news/a-story";
  await expect(t.mutation(save, { path, storageId })).rejects.toThrow();
  await expect(staff.mutation(save, { path, storageId })).rejects.toThrow();
  await t.run((ctx) =>
    ctx.db.insert("mediaAssets", {
      storageId,
      fileName: "school.webp",
      mimeType: "image/webp",
      size: 6,
      status: "ready",
      uploadedBy: actor,
      createdAt: 1,
      updatedAt: 1,
    }),
  );
  const side = "/campus-life/activities#side-photo";
  for (const key of [
    side,
    "/events",
    "/departments/science",
    "/teachers/test-teacher",
    "/admissions#feature-photo",
    "/admissions/eligibility#side-photo",
  ]) {
    await staff.mutation(save, { path: key, storageId });
    expect(await t.query(read, { path: key })).toBeTruthy();
  }
  expect(await t.query(read, { path: "/campus-life/activities" })).toBeNull();
  await expect(staff.mutation(save, { path: "/events#invalid", storageId })).rejects.toThrow();
  await staff.mutation(save, { path, storageId });
  expect(await t.query(read, { path })).toBeTruthy();
  expect(await t.query(read, { path: "/news/other" })).toBeNull();
  const replacement = await t.run(async (ctx) => {
    const id = await ctx.storage.store(new Blob(["second"], { type: "image/webp" }));
    await ctx.db.insert("mediaAssets", {
      storageId: id,
      fileName: "second.webp",
      mimeType: "image/webp",
      size: 6,
      status: "ready",
      uploadedBy: actor,
      createdAt: 2,
      updatedAt: 2,
    });
    return id;
  });
  await staff.mutation(save, { path, storageId: replacement });
  expect(await t.query(read, { path })).toBe(await t.run((ctx) => ctx.storage.getUrl(replacement)));
  await expect(t.mutation(save, { path, storageId: null })).rejects.toThrow();
  await staff.mutation(save, { path, storageId: null });
  expect(await t.query(read, { path })).toBeNull();
  expect(await t.query(read, { path: side })).toBeTruthy();
  expect(await t.run((ctx) => ctx.storage.getUrl(replacement))).toBeTruthy();
  expect(await t.run((ctx) => ctx.storage.getUrl(storageId))).toBeTruthy();
  const log = await t.run((ctx) => ctx.db.query("auditLogs").take(20));
  expect(log.filter((row) => row.entityId === path && row.actorId === actor).map((row) => row.action)).toEqual([
    "page.banner_published",
    "page.banner_published",
    "page.banner_removed",
  ]);
});
it("keeps chosen photos and omits the old building even from saved cover URLs", () => {
  expect(withoutBuilding("/media/campus-hero.png")).toBeUndefined();
  expect(withoutBuilding("https://nepalpoliceschool.vercel.app/media/campus-hero.png?v=2")).toBeUndefined();
  expect(withoutBuilding("/media/real.webp")).toBe("/media/real.webp");
});
