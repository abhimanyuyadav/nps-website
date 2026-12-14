import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";

const mocks = vi.hoisted(() => ({
  photos: vi.fn(),
  reviewPhoto: vi.fn(),
  approve: vi.fn(),
  reject: vi.fn(),
  archive: vi.fn(),
  remove: vi.fn(),
  usePaginatedQuery: vi.fn(),
  useQuery: vi.fn(),
}));

vi.mock("@/convex/_generated/api",()=>({api:{studentProfiles:{pendingPhotos:"pending",reviewPhoto:"review"}}}));
vi.mock("convex/server", () => ({ makeFunctionReference: (name: string) => name }));
vi.mock("@/components/admin/use-record-access", () => ({ useRecordPages: mocks.usePaginatedQuery, useRecordDetail: mocks.useQuery }));
vi.mock("convex/react", () => ({
  usePaginatedQuery: mocks.usePaginatedQuery,
  useQuery: mocks.photos,
  useMutation: (reference: string) => {
    if(reference==="review")return mocks.reviewPhoto;
    if (reference === "articleAdmin:remove") return mocks.remove;
    if (reference === "articleAdmin:approve") return mocks.approve;
    if (reference === "articleAdmin:reject") return mocks.reject;
    return mocks.archive;
  },
}));
vi.mock("@/components/admin/admin-gate", () => ({
  AdminFeatureGate: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("@/components/admin/content-manager", () => ({ formatDate: () => "9 August 2026" }));

import { ArticleReviewManager } from "@/components/admin/article-review-manager";

const detail = {
  _id: "article-1",
  _creationTime: 1,
  title: "Learning through service",
  excerpt: "A student reflection.",
  body: "This full body is loaded only when an administrator opens the review.",
  category: "Reflection",
  tags: ["service"],
  status: "submitted",
  author: { id: "student-1", name: "Student Writer", email: "student@example.com", status: "active" },
  submittedAt: 10,
  createdAt: 1,
  updatedAt: 10,
};

describe("student article moderation", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => null }));
    mocks.photos.mockReset().mockReturnValue([]);
    mocks.approve.mockReset().mockResolvedValue({ ok: true, status: "published", publishedAt: 20 });
    mocks.reject.mockReset().mockResolvedValue({ ok: true, status: "rejected" });
    mocks.archive.mockReset().mockResolvedValue({ ok: true, status: "archived" });
    mocks.usePaginatedQuery.mockReset().mockReturnValue({
      results: [
        {
          _id: "article-1",
          _creationTime: 1,
          title: "Learning through service",
          excerpt: "A student reflection.",
          category: "Reflection",
          status: "submitted",
          author: {
            id: "student-1",
            name: "Student Writer",
            email: "student@example.com",
            status: "active",
          },
          submittedAt: 10,
          createdAt: 1,
          updatedAt: 10,
        },
      ],
      status: "Exhausted",
      loadMore: vi.fn(),
    });
    mocks.useQuery
      .mockReset()
      .mockImplementation((_reference: string, args: unknown) => (args === "skip" ? undefined : detail));
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("approves the displayed photo version separately from article text",async()=>{
    mocks.photos.mockReturnValue([{id:"test-profile",name:"Test Author",reviewId:"photo-v2",photo:"YWJj"}]);
    render(<ArticleReviewManager/>);
    fireEvent.click(screen.getByRole("button",{name:"Approve photo"}));
    await waitFor(()=>expect(mocks.reviewPhoto).toHaveBeenCalledWith({id:"test-profile",reviewId:"photo-v2",approve:true}));
    expect(mocks.approve).not.toHaveBeenCalled();
  });
  it("requires explicit confirmation before deleting a published record", async () => {
    const published = {
      ...detail,
      status: "published",
      slug: "learning-through-service",
      canManageContent: true,
    };
    mocks.useQuery.mockImplementation((_r, args) => (args === "skip" ? undefined : published));
    mocks.usePaginatedQuery.mockReturnValue({ results: [published], status: "Exhausted", loadMore: vi.fn() });
    render(<ArticleReviewManager />);
    fireEvent.click(screen.getByRole("button", { name: "Approved & published" }));
    expect(screen.getByRole("link", { name: "View live article" })).toHaveAttribute(
      "href",
      "/articles/learning-through-service",
    );
    fireEvent.click(screen.getByRole("button", { name: "Review Learning through service" }));
    expect(screen.getByRole("button", { name: "Edit article" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Delete article" }));
    expect(mocks.remove).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Delete permanently" }));
    await waitFor(() =>
      expect(mocks.remove).toHaveBeenCalledWith({ id: detail._id, expectedUpdatedAt: detail.updatedAt }),
    );
  });
  it("separates edits from new submissions", () => {
    render(<ArticleReviewManager />);
    fireEvent.click(screen.getByRole("button", { name: "Student edits" }));
    expect(mocks.usePaginatedQuery).toHaveBeenCalledWith(
      "articleAdmin:listArticles", { status: "submitted", revisionsOnly: true }, { initialNumItems: 40 },
    );
  });

  it("loads the full article only after opening a summary row and confirms publication", async () => {
    render(<ArticleReviewManager />);

    expect(mocks.usePaginatedQuery).toHaveBeenCalledWith(
      "articleAdmin:listArticles",
      { status: "submitted", revisionsOnly: false },
      { initialNumItems: 40 },
    );
    expect(screen.queryByRole("option", { name: "Draft" })).not.toBeInTheDocument();
    expect(screen.queryByText(/full body is loaded only/i)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Review Learning through service" }));

    expect(mocks.useQuery).toHaveBeenLastCalledWith("articleAdmin:getArticle", { id: "article-1" });
    expect(screen.getByText(/full body is loaded only/i)).toBeInTheDocument();

    await waitFor(() => expect(screen.getByRole("button", { name: "Approve and publish" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Approve and publish" }));
    expect(screen.getByText("Publish this student article now?")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Confirm decision" }));

    await waitFor(() => expect(mocks.approve).toHaveBeenCalledWith({ id: "article-1", expectedUpdatedAt: detail.updatedAt }));
    expect(await screen.findByText(/is published in Student articles/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Approved & published" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });
});
