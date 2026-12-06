import { convexTest } from "convex-test";
import { expect, it } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";
import { modules } from "./test.setup";

it("keeps the bar off by default and limits saves to active publishers and admins", async () => {
  const t = convexTest(schema, modules);
  const user = t.withIdentity({ subject: "bar", email: "bar@example.test", emailVerified: true });
  const id = await user.mutation(api.users.syncCurrent, {});
  const c = api.content;
  const off = { enabled: false, entries: [], revision: 0 };
  expect(await t.query(c.homepageNoticeBar, {})).toEqual([]);
  await expect(t.query(c.noticeBarSettings, {})).rejects.toThrow();
  for (const role of ["editor", "admissions", "admin", "publisher"] as const) {
    await t.run((ctx) => ctx.db.patch("users", id, { status: "active", roles: [role] }));
    if (role === "editor" || role === "admissions") {
      await expect(user.mutation(c.saveNoticeBar, off)).rejects.toThrow();
    } else expect(await user.query(c.noticeBarSettings, {})).toMatchObject(off);
  }
  const ids = await t.run(async (ctx) => {
    const ids = [];
    for (const slug of ["first", "second", "private"])
      ids.push(
        await ctx.db.insert("notices", {
          slug,
          title: slug,
          body: "body",
          priority: "normal",
          audiences: [],
          seo: {},
          status: slug === "private" ? "draft" : "published",
          createdAt: 0,
          updatedAt: 0,
          createdBy: id,
          updatedBy: id,
        }),
      );
    return ids;
  });
  const [a, b, draft] = ids.map((id) => ({ id, headline: "" }));
  expect(
    (await user.query(c.noticeBarChoices, { paginationOpts: { numItems: 40, cursor: null } })).page,
  ).toHaveLength(2);
  for (const entries of [[a, a], [draft], [{ ...a, headline: "x".repeat(101) }]]) {
    await expect(user.mutation(c.saveNoticeBar, { ...off, entries })).rejects.toThrow();
  }
  await user.mutation(c.saveNoticeBar, { ...off, entries: [a, b] });
  expect(await t.query(c.homepageNoticeBar, {})).toEqual([]);
  await expect(user.mutation(c.saveNoticeBar, off)).rejects.toThrow();
  await user.mutation(c.saveNoticeBar, {
    enabled: true,
    revision: 1,
    entries: [{ ...b, headline: "सूचना" }, a],
  });
  expect(await t.query(c.homepageNoticeBar, {})).toEqual([
    { slug: "second", title: "second", headline: "सूचना" },
    { slug: "first", title: "first", headline: "" },
  ]);
  await t.run((ctx) => ctx.db.patch("notices", a.id, { status: "draft" }));
  expect(await t.query(c.homepageNoticeBar, {})).toHaveLength(1);
  await t.run((ctx) => ctx.db.patch("notices", b.id, { expireAt: 1 }));
  expect(await t.query(c.homepageNoticeBar, {})).toEqual([]);
  await user.mutation(c.saveNoticeBar, { ...off, revision: 2, entries: [b, a] });
  expect((await user.query(c.noticeBarSettings, {})).entries).toEqual([b, a]);
  await t.run((ctx) => ctx.db.patch("users", id, { status: "suspended" }));
  await expect(user.mutation(c.saveNoticeBar, { ...off, revision: 3 })).rejects.toThrow();
});
