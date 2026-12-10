import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { subjects } from "@/data/subjects";

vi.mock("framer-motion", () => ({
  motion: {
    div: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  },
  useReducedMotion: () => false,
}));

import WorkbookShowcase from "./WorkbookShowcase";

describe("WorkbookShowcase", () => {
  const onStart = vi.fn();
  const workbookSubjects = [subjects.mathematics, subjects.biology];

  beforeEach(() => {
    vi.useFakeTimers();
    onStart.mockClear();
  });

  afterEach(() => {
    cleanup();
    vi.clearAllTimers();
    vi.useRealTimers();
  });

  it("uses the live topic count and completes the staged page sequence before Escape closes it", async () => {
    render(<WorkbookShowcase subjects={workbookSubjects} onStart={onStart} />);
    const book = screen.getByRole("button", { name: "Open Mathematics workbook" });
    expect(screen.getByText("7 topics")).toBeTruthy();
    expect(screen.queryByText("84%")).toBeNull();
    book.focus();

    fireEvent.click(book);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(15_000);
    });

    const stage = screen.getByRole("dialog", { name: "Mathematics workbook preview" });
    expect(stage).toBeTruthy();
    expect(document.body.style.overflow).toBe("hidden");
    expect(stage.querySelectorAll(".workbook-leaf")).toHaveLength(7);
    expect([...stage.querySelectorAll<HTMLElement>(".workbook-leaf")].filter(
      (leaf) => leaf.style.transform.includes("rotateY(-180deg)"),
    )).toHaveLength(6);
    expect(screen.getAllByText("Number").length).toBeGreaterThan(0);
    expect(screen.getByText("Start studying Mathematics")).toBeTruthy();

    fireEvent.keyDown(document, { key: "Escape" });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4_000);
    });

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.body.style.overflow).not.toBe("hidden");
    expect(document.activeElement).toBe(book);
  });

  it("keeps the stage open when its study action is used and closes on an overlay click", async () => {
    render(<WorkbookShowcase subjects={workbookSubjects} onStart={onStart} />);
    fireEvent.click(screen.getByRole("button", { name: "Open Biology workbook" }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(40);
    });

    const stage = screen.getByRole("dialog", { name: "Biology workbook preview" });
    fireEvent.click(screen.getByRole("button", { name: "Start studying Biology" }));
    expect(onStart).toHaveBeenCalledOnce();
    expect(stage).toBeTruthy();

    fireEvent.click(stage);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3_000);
    });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("uses a concise display name on the cover and preview pages while keeping the full accessible name", async () => {
    const subject = subjects["LGCSE Physical Science (0181)"];
    render(<WorkbookShowcase subjects={[subject, subjects.designTechnology]} onStart={onStart} />);

    const openButtons = screen.getAllByRole("button", { name: "Open LGCSE Physical Science (0181) workbook" });
    const coverTitle = document.querySelector(".workbook-cover-title h3");
    expect(coverTitle?.textContent).toBe("Physical Science");
    expect(document.querySelector(".workbook-cover-title h3.is-long")?.textContent).toBe("Design & Technology");

    fireEvent.click(openButtons[0]);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(40);
    });

    const stage = screen.getByRole("dialog", { name: "LGCSE Physical Science (0181) workbook preview" });
    expect(stage.querySelector(".workbook-title-page h1")?.textContent).toBe("Physical Science");
    expect(stage.querySelector(".workbook-page-header span:last-child")?.textContent).toBe("Physical Science");
    expect(document.querySelector(".workbook-spine > span")?.textContent).toBe("Physical Science");
  });
});
