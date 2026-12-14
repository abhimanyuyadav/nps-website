import betterAuthTest from "@convex-dev/better-auth/test";
import { convexTest } from "convex-test";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api, components, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";
import { modules } from "./test.setup";

const studentIssuer = "https://student-auth.convex.site";

function setup() {
  const t = convexTest(schema, modules);
  betterAuthTest.register(t);
  return t;
}

async function studentIdentity(t: ReturnType<typeof setup>, email: string, name: string) {
  const now = Date.now();
  const authUser = await t.run(
    async (ctx) =>
      await ctx.runMutation(components.betterAuth.adapter.create, {
        input: {
          model: "user",
          data: { email, emailVerified: false, name, createdAt: now, updatedAt: now },
        },
      }),
  );
  const session = await t.run(
    async (ctx) =>
      await ctx.runMutation(components.betterAuth.adapter.create, {
        input: {
          model: "session",
          data: {
            userId: authUser._id,
            token: `session-${authUser._id}`,
            expiresAt: now + 60 * 60 * 1000,
            createdAt: now,
            updatedAt: now,
          },
        },
      }),
  );
  return {
    authUserId: authUser._id as string,
    client: t.withIdentity({
      subject: authUser._id,
      issuer: studentIssuer,
      tokenIdentifier: `${studentIssuer}|${authUser._id}`,
      sessionId: session._id,
      email,
      name,
    }),
  };
}

async function staffIdentity(
  t: ReturnType<typeof setup>,
  role: "admin" | "publisher",
  subjectOverride?: string,
) {
  const subject = subjectOverride ?? `${role}-article-reviewer`;
  const now = Date.now();
  await t.run(async (ctx) => {
    await ctx.db.insert("users", {
      clerkUserId: subject,
      email: `${role}@example.edu.np`,
      name: role === "admin" ? "Administrator" : "Publisher",
      roles: [role],
      status: "active",
      createdAt: now,
      updatedAt: now,
    });
  });
  return t.withIdentity({
    subject,
    issuer: process.env.CLERK_JWT_ISSUER_DOMAIN!,
    email: `${role}@example.edu.np`,
  });
}

async function reviewVersion(t: ReturnType<typeof setup>, id: Id<"articles">) {
  return (await t.run((ctx) => ctx.db.get("articles", id)))!.updatedAt;
}

const draftInput = {
  title: "Learning through community service",
  excerpt:
    "A student reflection on how service activities strengthen responsibility, cooperation, and care for others.",
  body: "Community service gives students a practical way to learn responsibility. Working together on a useful project asks us to listen, plan, and solve problems respectfully. It also shows that small actions matter when a group shares a clear purpose. Through this experience, I learned that service is not only about helping others; it also builds patience, confidence, and teamwork in the students who take part.",
  category: "Student reflections",
  tags: ["service", "teamwork"],
};

describe("student article publishing", () => {
  beforeEach(() => {
    process.env.CLERK_JWT_ISSUER_DOMAIN = "https://convex.test";
  });

  it("reviews private author edits in place and protects later admin changes", async () => {
    const t = setup();
    const { client: student } = await studentIdentity(t, "writer@example.com", "Student Writer");
    const { client: other } = await studentIdentity(t, "other@example.com", "Other Student");
    const admin = await staffIdentity(t, "admin");
    const publisher = await staffIdentity(t, "publisher");
    const { _id: articleId } = await student.mutation(api.articles.saveDraft, { article: draftInput });
    const sent = await student.mutation(api.articles.submitForReview, { articleId });
    await admin.mutation(api.articleAdmin.approve, { id: articleId, expectedUpdatedAt: sent.updatedAt });
    const paginationOpts = { numItems: 20, cursor: null };
    const live = async () => (await t.query(api.articles.listPublished, { paginationOpts })).page;
    const [original] = await live();
    await expect(other.mutation(api.articles.startRevision, { articleId })).rejects.toThrow();
    const start = () => student.mutation(api.articles.startRevision, { articleId });
    const id = await start();
    expect(await start()).toBe(id);
    const submit = async (revision: typeof id, title: string) => {
      await student.mutation(api.articles.saveDraft, { articleId: revision, article: { ...draftInput, title } });
      const row = await student.mutation(api.articles.submitForReview, { articleId: revision });
      return { id: revision, expectedUpdatedAt: row.updatedAt };
    };
    const edit = await submit(id, "Revised student article");
    const queue = (revisionsOnly: boolean) => admin.query(internal.articleAdmin.listArticles, {
      status: "submitted", revisionsOnly, paginationOpts,
    });
    expect((await queue(true)).page[0].revisionOf).toBe(articleId);
    expect((await queue(false)).page).toHaveLength(0);
    expect(await live()).toEqual([original]);
    await expect(publisher.mutation(api.articleAdmin.approve, edit)).rejects.toThrow();
    await admin.mutation(api.articleAdmin.reject, { ...edit, note: "Please check the title." });
    expect(await live()).toEqual([original]);
    const retry = await submit(id, "A new title for my article");
    const blob = new Blob(["synthetic image"], { type: "image/webp" });
    const storageId = await t.run(ctx => ctx.storage.store(blob));
    await admin.mutation(internal.uploadGate.record, { storageId, inputSize: blob.size, mimeType: "image/webp" });
    const cover = { storageId, size: blob.size, alt: "Updated artwork" };
    await admin.mutation(api.articleAdmin.approve, { ...retry, cover });
    expect(await live()).toMatchObject([{ slug: original.slug, publishedAt: original.publishedAt,
      title: "A new title for my article", featuredImageAlt: cover.alt }]);
    expect(await student.query(api.articles.getMine, { articleId: id })).toBeNull();
    const next = await submit(await start(), "Another change by the author");
    expect((await admin.query(internal.articleAdmin.getArticle, { id: next.id }))?.featuredImageAlt).toBe(cover.alt);
    await admin.mutation(api.articleAdmin.approve, next);
    expect(await live()).toMatchObject([{ title: "Another change by the author", featuredImageAlt: cover.alt }]);
    const stale = await submit(await start(), "A conflicting change");
    await admin.mutation(api.articleAdmin.editContent, {
      id: articleId, expectedUpdatedAt: await reviewVersion(t, articleId), content: draftInput,
    });
    await expect(admin.mutation(api.articleAdmin.approve, stale)).rejects.toThrow(/changed/);
    expect(await live()).toMatchObject([{ title: draftInput.title }]);
  });

  it("requires verification for earlier student sessions when email is activated",async()=>{
    const t=setup();
    const {client}=await studentIdentity(t,"previous@example.test","Test Writer");
    await client.mutation(api.articles.saveDraft,{article:draftInput});
    vi.stubEnv("STUDENT_EMAIL_READY","true");
    try{
      expect(await client.query(api.studentProfiles.getCurrent,{})).toBeNull();
      await expect(client.mutation(api.articles.saveDraft,{article:draftInput})).rejects.toThrow();
    }finally{vi.unstubAllEnvs();}
  });

  it("allows only the author to set and remove their public byline photo",{timeout:15000},async()=>{
    const t=setup();
    const {client:author}=await studentIdentity(t,"photo@example.com","Photo Author");
    const {client:other}=await studentIdentity(t,"other-photo@example.com","Other");
    const draft=await author.mutation(api.articles.saveDraft,{article:draftInput});
    const profile=await author.query(api.studentProfiles.getCurrent,{});
    const data={profileId:profile!.id,photo:"c2FtcGxl"};
    await expect(other.mutation(internal.studentProfiles.setAuthorPhoto,data)).rejects.toThrow();
    await author.mutation(internal.studentProfiles.setAuthorPhoto,data);
    expect(await author.query(api.studentProfiles.myAuthorPhoto,{})).toBe(data.photo);
    expect(await other.query(api.studentProfiles.myAuthorPhoto,{})).toBeNull();
    const admin=await staffIdentity(t,"admin");
    await author.mutation(api.articles.submitForReview,{articleId:draft._id});
    await admin.mutation(api.articleAdmin.approve,{id:draft._id,expectedUpdatedAt:await reviewVersion(t,draft._id)});
    const row=await t.run(ctx=>ctx.db.get("articles",draft._id));
    const getPublic=()=>t.query(api.articles.getPublished,{slug:row!.slug!});
    expect((await getPublic())?.authorPhoto).toBeUndefined();
    await expect(other.query(api.studentProfiles.pendingPhotos,{})).rejects.toThrow();
    const pending=async()=> (await admin.query(api.studentProfiles.pendingPhotos,{}))[0];
    const first=await pending();
    const approve={id:first.id,reviewId:first.reviewId,approve:true};
    await expect(author.mutation(api.studentProfiles.reviewPhoto,approve)).rejects.toThrow();
    await admin.mutation(api.studentProfiles.reviewPhoto,approve);
    expect((await getPublic())?.authorPhoto).toBe(data.photo);
    await author.mutation(internal.studentProfiles.setAuthorPhoto,{...data,photo:"bmV3"});
    expect((await getPublic())?.authorPhoto).toBe(data.photo);
    await expect(admin.mutation(api.studentProfiles.reviewPhoto,approve)).rejects.toThrow();
    await admin.mutation(api.studentProfiles.reviewPhoto,{...approve,reviewId:(await pending()).reviewId,approve:false});
    expect((await getPublic())?.authorPhoto).toBe(data.photo);
    await author.mutation(internal.studentProfiles.setAuthorPhoto,{...data,photo:"cGVuZGluZw=="});
    const stale=(await pending()).reviewId;
    await author.mutation(internal.studentProfiles.setAuthorPhoto,{...data,photo:""});
    expect((await getPublic())?.authorPhoto).toBeUndefined();
    await expect(admin.mutation(api.studentProfiles.reviewPhoto,{...approve,reviewId:stale})).rejects.toThrow();
  });
  it(
    "keeps drafts private, enforces ownership, and allows only an admin to publish",
    { timeout: 15_000 },
    async () => {
      const t = setup();
      const { client: student } = await studentIdentity(t, "writer@example.com", "Student Writer");
      const { client: otherStudent } = await studentIdentity(t, "other@example.com", "Other Student");
      const admin = await staffIdentity(t, "admin");
      const publisher = await staffIdentity(t, "publisher");

      const transient = await student.query(api.articles.currentStudent, {});
      expect(transient).toMatchObject({ name: "Student Writer", email: "writer@example.com" });

      const draft = await student.mutation(api.articles.saveDraft, { article: draftInput });
      expect(draft.status).toBe("draft");
      expect(await otherStudent.query(api.articles.getMine, { articleId: draft._id })).toBeNull();
      await expect(
        otherStudent.mutation(api.articles.saveDraft, {
          articleId: draft._id,
          article: { ...draftInput, title: "An unauthorized edit" },
        }),
      ).rejects.toThrow(/not found/i);

      const privateDetail = await admin.query(internal.articleAdmin.getArticle, { id: draft._id });
      expect(privateDetail).toBeNull();
      const publicBeforeReview = await t.query(api.articles.listPublished, {
        paginationOpts: { numItems: 20, cursor: null },
      });
      expect(publicBeforeReview.page).toHaveLength(0);

      const submitted = await student.mutation(api.articles.submitForReview, { articleId: draft._id });
      expect(submitted.status).toBe("submitted");
      const queue = await admin.query(internal.articleAdmin.listArticles, {
        status: "submitted",
        paginationOpts: { numItems: 20, cursor: null },
      });
      expect(queue.page).toHaveLength(1);
      expect(queue.page[0]).not.toHaveProperty("body");

      await expect(publisher.mutation(api.articleAdmin.approve, { id: draft._id, expectedUpdatedAt: await reviewVersion(t, draft._id) })).rejects.toThrow(/admin/i);
      const approved = await admin.mutation(api.articleAdmin.approve, { id: draft._id, expectedUpdatedAt: await reviewVersion(t, draft._id) });
      expect(approved.status).toBe("published");

      const publicAfterApproval = await t.query(api.articles.listPublished, {
        paginationOpts: { numItems: 20, cursor: null },
      });
      expect(publicAfterApproval.page).toHaveLength(1);
      expect(publicAfterApproval.page[0]).not.toHaveProperty("body");
      const publicDetail = await t.query(api.articles.getPublished, {
        slug: publicAfterApproval.page[0]!.slug,
      });
      expect(publicDetail?.body).toBe(draftInput.body);
      expect(publicDetail?.authorName).toBe("Student Writer");
      expect(publicAfterApproval.page[0]).not.toHaveProperty("authorId");
      expect(publicAfterApproval.page[0]).not.toHaveProperty("_id");
      expect(publicAfterApproval.page[0]).not.toHaveProperty("_creationTime");
      expect(publicAfterApproval.page[0]).not.toHaveProperty("email");
      expect(publicAfterApproval.page[0]).not.toHaveProperty("reviewNote");
      expect(publicDetail).not.toHaveProperty("authUserId");
      expect(publicDetail).not.toHaveProperty("_id");
      expect(publicDetail).not.toHaveProperty("_creationTime");
      expect(publicDetail).not.toHaveProperty("email");
      expect(publicDetail).not.toHaveProperty("reviewNote");
    },
  );

  it("edits a published article at its stable URL, republishes and permanently deletes it with admin authorization", async () => {
    const t = setup();
    const { client: student } = await studentIdentity(t, "edit@example.com", "School Writer");
    const admin = await staffIdentity(t, "admin"),
      other = await staffIdentity(t, "publisher");
    const draft = await student.mutation(api.articles.saveDraft, { article: draftInput });
    const id = draft._id;
    await student.mutation(api.articles.submitForReview, { articleId: id });
    await admin.mutation(api.articleAdmin.approve, { id, expectedUpdatedAt: await reviewVersion(t, id) });
    const published = (await admin.query(internal.articleAdmin.getArticle, { id }))!;
    const content = { ...draftInput, title: "A revised story about community service" };
    const edit = { id, expectedUpdatedAt: published.updatedAt, content };
    await expect(other.mutation(api.articleAdmin.editContent, edit)).rejects.toThrow();
    await admin.mutation(api.articleAdmin.editContent, edit);
    await expect(admin.mutation(api.articleAdmin.editContent, edit)).rejects.toThrow(/changed/);
    expect((await t.query(api.articles.getPublished, { slug: published.slug! }))?.title).toBe(content.title);
    await admin.mutation(api.articleAdmin.archive, { id, expectedUpdatedAt: await reviewVersion(t, id) });
    expect(await t.query(api.articles.getPublished, { slug: published.slug! })).toBeNull();
    await admin.mutation(api.articleAdmin.approve, { id, expectedUpdatedAt: await reviewVersion(t, id) });
    const edited = (await admin.query(internal.articleAdmin.getArticle, { id }))!;
    const deletion = { id, expectedUpdatedAt: edited.updatedAt };
    const proposal = { image: "test-bytes", alt: "School activity", version: "test-revision" };
    await t.run(async (ctx) => ctx.db.insert("articleCoverDrafts", { articleId: id, ...proposal }));
    await expect(other.mutation(api.articleAdmin.remove, deletion)).rejects.toThrow();
    expect(await t.query(internal.articleCoverDrafts.read, { articleId: id })).toEqual(proposal);
    await admin.mutation(api.articleAdmin.remove, deletion);
    expect(await t.query(internal.articleCoverDrafts.read, { articleId: id })).toBeNull();
    expect(await t.query(api.articles.getPublished, { slug: published.slug! })).toBeNull();
    expect(
      (await t.query(api.articles.listPublished, { paginationOpts: { numItems: 10, cursor: null } })).page,
    ).toHaveLength(0);
    expect(await student.query(api.articles.getMine, { articleId: id })).toBeNull();
  });
  it("requires the reviewed revision and registers staged covers only when publication succeeds", async () => {
    const t = setup();
    const { client: student } = await studentIdentity(t, "review@example.test", "School Writer");
    const admin = await staffIdentity(t, "admin");
    const { _id: id } = await student.mutation(api.articles.saveDraft, { article: draftInput });
    const reviewed = await student.mutation(api.articles.submitForReview, { articleId: id });
    await student.mutation(api.articles.withdrawSubmission, { articleId: id });
    await student.mutation(api.articles.saveDraft, { articleId: id, article: { ...draftInput, title: "An updated reflection" } });
    const current = await student.mutation(api.articles.submitForReview, { articleId: id });
    const blob = new Blob(["synthetic image"], { type: "image/webp" });
    const storageId = await t.run((ctx) => ctx.storage.store(blob));
    await expect(admin.mutation(api.media.finalizeUpload, {storageId, size:blob.size, mimeType:"image/webp",fileName:"photo.webp"})).rejects.toThrow();
    await admin.mutation(internal.uploadGate.record, {storageId,inputSize:blob.size,mimeType:"image/webp"});
    const cover = { storageId, size: blob.size, alt: "Student artwork" };
    const stale = { id, expectedUpdatedAt: reviewed.updatedAt };
    await expect(admin.mutation(api.articleAdmin.reject, { ...stale, note: "Earlier review" })).rejects.toThrow(/changed/);
    await expect(admin.mutation(api.articleAdmin.approve, stale)).rejects.toThrow(/changed/);
    await expect(admin.mutation(api.articleAdmin.approve, { ...stale, cover })).rejects.toThrow(/changed/);
    const files = () => t.run((ctx) => ctx.db.system.query("_storage").collect());
    const media = () => t.run((ctx) => ctx.db.query("mediaAssets").collect());
    expect(await files()).toHaveLength(1);
    expect(await media()).toHaveLength(0);
    await admin.mutation(api.articleAdmin.approve, { id, expectedUpdatedAt: current.updatedAt, cover });
    expect(await files()).toHaveLength(1);
    expect(await media()).toHaveLength(1);
    const published = (await admin.query(internal.articleAdmin.getArticle, { id }))!;
    expect(published.featuredImageAlt).toBe(cover.alt);
    await expect(admin.mutation(api.articleAdmin.archive, stale)).rejects.toThrow(/changed/);
    await expect(admin.mutation(api.articleAdmin.replacePublishedCover, { id, expectedUpdatedAt: current.updatedAt, cover })).rejects.toThrow(/changed/);
    expect(await files()).toHaveLength(1);
    await admin.mutation(api.articleAdmin.replacePublishedCover, { id, expectedUpdatedAt: published.updatedAt, cover: { ...cover, alt: "Replacement artwork" } });
    expect((await admin.query(internal.articleAdmin.getArticle, { id }))?.featuredImageAlt).toBe("Replacement artwork");
  });

  it("deletes only the draft's pending cover and rejects a late upload after deletion", async () => {
    const t = setup();
    const { client: student } = await studentIdentity(t, "cover@example.test", "Student");
    const first = await student.mutation(api.articles.saveDraft, { article: draftInput });
    const second = await student.mutation(api.articles.saveDraft, { article: draftInput });
    const proposal = { image: "test-bytes", alt: "Club project", version: "test-revision" };
    await expect(t.query(internal.articleCoverDrafts.read, { articleId: second._id, checkPrimary: true }))
      .resolves.toBe("legacy");
    for (const articleId of [first._id, second._id]) {
      await student.mutation(internal.articleCoverDrafts.write, { articleId, ...proposal });
    }
    const { client: other } = await studentIdentity(t, "different@example.test", "Other");
    await other.mutation(api.articles.saveDraft, { article: draftInput });
    await expect(other.mutation(internal.articleCoverDrafts.write, { articleId: first._id, ...proposal }))
      .rejects.toThrow("Only the author");
    await student.mutation(api.articles.deleteDraft, { articleId: first._id });
    await expect(student.mutation(internal.articleCoverDrafts.write, {
      articleId: first._id, ...proposal,
    })).rejects.toThrow("existing editable article");
    expect(await t.query(internal.articleCoverDrafts.read, { articleId: first._id })).toBeNull();
    expect(await t.query(internal.articleCoverDrafts.read, { articleId: second._id })).toEqual(proposal);
    await expect(other.mutation(internal.articleCoverDrafts.clear, {
      articleId: second._id, version: proposal.version, authorOnly: true, primary: true,
    })).rejects.toThrow("Only the author");
    await student.mutation(internal.articleCoverDrafts.clear, {
      articleId: second._id, version: proposal.version, authorOnly: true, primary: true,
    });
    for (const articleId of [first._id, second._id]) {
      expect(await t.query(internal.articleCoverDrafts.read, { articleId, checkPrimary: true })).toBeNull();
    }
  });

  it("refuses to publish an article owned by a suspended student", { timeout: 15_000 }, async () => {
    const t = setup();
    const { client: student } = await studentIdentity(t, "suspended@example.com", "Suspended Writer");
    const admin = await staffIdentity(t, "admin");
    const draft = await student.mutation(api.articles.saveDraft, { article: draftInput });
    await student.mutation(api.articles.submitForReview, { articleId: draft._id });

    await t.run(async (ctx) => {
      const article = await ctx.db.get("articles", draft._id);
      await ctx.db.patch("studentProfiles", article!.authorId as Id<"studentProfiles">, {
        status: "suspended",
        updatedAt: Date.now(),
      });
    });

    await expect(admin.mutation(api.articleAdmin.approve, { id: draft._id, expectedUpdatedAt: await reviewVersion(t, draft._id) })).rejects.toThrow(/suspended/i);
    expect(
      await t.query(api.articles.getPublished, { slug: "learning-through-community-service" }),
    ).toBeNull();
  });

  it("rejects unauthenticated writes and locks submitted content", { timeout: 15_000 }, async () => {
    const t = setup();
    await expect(t.mutation(api.articles.saveDraft, { article: draftInput })).rejects.toThrow(
      /unauthenticated|sign in/i,
    );

    const { client: student } = await studentIdentity(t, "locked@example.com", "Locked Writer");
    const draft = await student.mutation(api.articles.saveDraft, { article: draftInput });
    await student.mutation(api.articles.submitForReview, { articleId: draft._id });
    await expect(
      student.mutation(api.articles.saveDraft, {
        articleId: draft._id,
        article: { ...draftInput, title: "Changed after submission" },
      }),
    ).rejects.toThrow(/only draft or rejected articles/i);
  });

  it(
    "returns rejection feedback only to the owner, then makes revisions private",
    { timeout: 15_000 },
    async () => {
      const t = setup();
      const { client: student } = await studentIdentity(t, "revision@example.com", "Revision Writer");
      const { client: otherStudent } = await studentIdentity(t, "viewer@example.com", "Other Writer");
      const admin = await staffIdentity(t, "admin");
      const draft = await student.mutation(api.articles.saveDraft, { article: draftInput });
      await student.mutation(api.articles.submitForReview, { articleId: draft._id });

      await expect(admin.mutation(api.articleAdmin.reject, { id: draft._id, expectedUpdatedAt: await reviewVersion(t, draft._id), note: "no" })).rejects.toThrow(
        /between 3 and 1000/i,
      );
      await admin.mutation(api.articleAdmin.reject, {
        id: draft._id, expectedUpdatedAt: await reviewVersion(t, draft._id),
        note: "Please add one concrete example from the service activity.",
      });
      expect((await student.query(api.articles.getMine, { articleId: draft._id }))?.reviewNote).toMatch(
        /concrete example/i,
      );
      expect(await otherStudent.query(api.articles.getMine, { articleId: draft._id })).toBeNull();
      expect(
        await t.query(api.articles.getPublished, { slug: "learning-through-community-service" }),
      ).toBeNull();

      const revised = await student.mutation(api.articles.saveDraft, {
        articleId: draft._id,
        article: {
          ...draftInput,
          body: `${draftInput.body}\n\nFor example, our group divided the cleanup work into small teams and checked one another's progress.`,
        },
      });
      expect(revised.status).toBe("draft");
      expect(await admin.query(internal.articleAdmin.getArticle, { id: draft._id })).toBeNull();

      const resubmitted = await student.mutation(api.articles.submitForReview, { articleId: draft._id });
      expect(resubmitted.status).toBe("submitted");
      expect(resubmitted.reviewNote).toBeUndefined();
    },
  );

  it("returns a withdrawn submission to a private draft", { timeout: 15_000 }, async () => {
    const t = setup();
    const { client: student } = await studentIdentity(t, "withdraw@example.com", "Withdraw Writer");
    const admin = await staffIdentity(t, "admin");
    const draft = await student.mutation(api.articles.saveDraft, { article: draftInput });
    await student.mutation(api.articles.submitForReview, { articleId: draft._id });
    expect(await admin.query(internal.articleAdmin.getArticle, { id: draft._id })).not.toBeNull();

    const withdrawn = await student.mutation(api.articles.withdrawSubmission, { articleId: draft._id });
    expect(withdrawn.status).toBe("draft");
    expect(await admin.query(internal.articleAdmin.getArticle, { id: draft._id })).toBeNull();
    const queue = await admin.query(internal.articleAdmin.listArticles, {
      status: "submitted",
      paginationOpts: { numItems: 20, cursor: null },
    });
    expect(queue.page).toHaveLength(0);
  });

  it("generates stable unique public slugs for colliding titles", { timeout: 20_000 }, async () => {
    const t = setup();
    const { client: firstStudent } = await studentIdentity(t, "first@example.com", "First Writer");
    const { client: secondStudent } = await studentIdentity(t, "second@example.com", "Second Writer");
    const admin = await staffIdentity(t, "admin");
    const first = await firstStudent.mutation(api.articles.saveDraft, { article: draftInput });
    const second = await secondStudent.mutation(api.articles.saveDraft, { article: draftInput });
    await firstStudent.mutation(api.articles.submitForReview, { articleId: first._id });
    await secondStudent.mutation(api.articles.submitForReview, { articleId: second._id });
    await admin.mutation(api.articleAdmin.approve, { id: first._id, expectedUpdatedAt: await reviewVersion(t, first._id) });
    await admin.mutation(api.articleAdmin.approve, { id: second._id, expectedUpdatedAt: await reviewVersion(t, second._id) });

    const published = await t.query(api.articles.listPublished, {
      paginationOpts: { numItems: 20, cursor: null },
    });
    expect(published.page).toHaveLength(2);
    const slugs = published.page.map((article) => article.slug);
    expect(new Set(slugs).size).toBe(2);
    expect(slugs).toContain("learning-through-community-service");
    await Promise.all(
      slugs.map(async (slug) => expect(await t.query(api.articles.getPublished, { slug })).not.toBeNull()),
    );
  });

  it(
    "does not treat a Better Auth identity as Clerk staff even when subjects collide",
    { timeout: 15_000 },
    async () => {
      const t = setup();
      const { client: student, authUserId } = await studentIdentity(
        t,
        "collision@example.com",
        "Collision Student",
      );
      await staffIdentity(t, "admin", authUserId);

      await expect(
        student.query(internal.articleAdmin.listArticles, {
          status: "submitted",
          paginationOpts: { numItems: 20, cursor: null },
        }),
      ).rejects.toThrow(/sign in is required/i);
    },
  );

  it(
    "does not treat a Clerk identity as a student even when subjects collide",
    { timeout: 15_000 },
    async () => {
      const t = setup();
      const { authUserId } = await studentIdentity(t, "clerk-collision@example.com", "Student Account");
      const clerkAdmin = await staffIdentity(t, "admin", authUserId);

      expect(await clerkAdmin.query(api.articles.currentStudent, {})).toBeNull();
      await expect(clerkAdmin.mutation(api.articles.saveDraft, { article: draftInput })).rejects.toThrow(
        /student sign in is required/i,
      );
    },
  );
});

it.each([
  ["my-journey-as-a-young-developer", "/media/article-young-developer.webp"],
  ["a-day-of-learning-and-teamwork-43963", "/media/facility-classrooms.webp"],
])("keeps the existing editorial cover after renaming the migrated article %s", async (slug, url) => {
  const t = setup();
  const id = await t.run(async (ctx) => {
    const authorId = await ctx.db.insert("studentProfiles", {
      authUserId: "fixture",
      name: "Fixture",
      email: "fixture@example.test",
      status: "active",
      createdAt: 1,
      updatedAt: 1,
    });
    return ctx.db.insert("articles", {
      authorId,
      slug,
      ...draftInput,
      status: "published",
      featured: false,
      seo: {},
      publishedAt: 1,
      createdAt: 1,
      updatedAt: 1,
    });
  });
  const args = { id, expectedSlug: slug, expectedUpdatedAt: 1 };
  await expect(
    t.mutation(internal.articleAdmin.attachLegacyEditorialCover, { ...args, expectedUpdatedAt: 0 }),
  ).rejects.toThrow(/revision/);
  await expect(t.mutation(internal.articleAdmin.attachLegacyEditorialCover, args)).resolves.toBe("attached");
  await expect(t.mutation(internal.articleAdmin.attachLegacyEditorialCover, args)).resolves.toBe(
    "already-set",
  );
  await t.run((ctx) => ctx.db.patch("articles", id, { slug: "changed-address" }));
  const page = await t.query(api.articles.listPublished, { paginationOpts: { numItems: 10, cursor: null } });
  expect(page.page[0]).toMatchObject({ slug: "changed-address", featuredImageUrl: url });
});
