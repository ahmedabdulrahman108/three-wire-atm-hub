import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Photo } from "@/lib/db";

const photos: Photo[] = [
  { id: "a", path: "a", url: "https://example.test/a.jpg", kind: "after", slot: 1, note: "" },
  { id: "b", path: "b", url: "https://example.test/b.jpg", kind: "before", slot: 1, note: "" },
  { id: "c", path: "c", url: "https://example.test/c.jpg", kind: "before", slot: 2, note: "" },
];

vi.mock("@/lib/db", async (original) => ({ ...(await original<typeof import("@/lib/db")>()), visitPhotos: async () => photos }));

import { PhotoStrip } from "@/components/threewire/VisitViews";

describe("enlarged visit photo", () => {
  it("steps to the next and previous photo without closing", async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <PhotoStrip visitId={1} canUpload={false} canDelete={false} large />
      </QueryClientProvider>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Open before photo 1" }));
    const shown = () => screen.getByAltText("Visit photo enlarged").getAttribute("src");
    expect(shown()).toBe("https://example.test/b.jpg");
    expect(screen.getByText("Photo 1 of 3")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Next photo" }));
    expect(shown()).toBe("https://example.test/c.jpg");
    fireEvent.click(screen.getByRole("button", { name: "Next photo" }));
    expect(shown()).toBe("https://example.test/a.jpg");
    expect(screen.getByText("Photo 3 of 3")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Next photo" }));
    expect(shown()).toBe("https://example.test/b.jpg");

    fireEvent.click(screen.getByRole("button", { name: "Zoom in" }));
    expect(screen.getByText("150%")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Zoom out" }));
    expect(screen.getByText("100%")).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "ArrowLeft" });
    expect(shown()).toBe("https://example.test/a.jpg");
    fireEvent.click(screen.getByRole("button", { name: "Previous photo" }));
    expect(shown()).toBe("https://example.test/c.jpg");
  });
});
