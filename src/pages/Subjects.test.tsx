import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const mocks = vi.hoisted(() => ({
  auth: { user: { id: "student" }, loading: false },
  profile: { profile: null as null | { id: string; selected_subjects: string[] }, loading: true, error: null as string | null, refetch: vi.fn() },
  subjectCard: vi.fn(),
  button: vi.fn(),
}));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => mocks.auth }));
vi.mock("@/hooks/useProfile", () => ({ useProfile: () => mocks.profile }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("@/components/LivingLayout", () => ({ default: ({ children }: { children: React.ReactNode }) => children }));
vi.mock("@/components/Seo", () => ({ default: () => null }));
vi.mock("@/components/InteractiveSummary", () => ({ default: () => null }));
vi.mock("@/components/PracticeModal", () => ({ default: () => null }));
vi.mock("@/components/SubjectCard", () => ({ default: (props: unknown) => { mocks.subjectCard(props); return null; } }));
vi.mock("@/components/ui/button", () => ({ Button: (props: { onClick?: () => void }) => {
  mocks.button(props);
  return props.onClick ? <button aria-label="Retry subject loading" onClick={props.onClick} /> : null;
} }));
import Subjects from "./Subjects";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.auth.loading = false;
  mocks.profile.profile = null;
  mocks.profile.loading = true;
  mocks.profile.error = null;
});

describe("saved subjects loading", () => {
  it("waits for the saved profile before offering subject selection, then uses only saved subjects", () => {
    const view = render(<MemoryRouter><Subjects /></MemoryRouter>);
    expect(mocks.button).not.toHaveBeenCalled();
    expect(mocks.subjectCard).not.toHaveBeenCalled();
    mocks.profile.profile = { id: "student", selected_subjects: ["biology", "mathematics"] };
    mocks.profile.loading = false;
    view.rerender(<MemoryRouter><Subjects /></MemoryRouter>);
    expect(mocks.subjectCard.mock.calls.map(([props]) => props.subjectKey).sort()).toEqual(["biology", "mathematics"]);
    expect(mocks.button).not.toHaveBeenCalled();
  });

  it("does not offer selection while the sign-in session is still loading", () => {
    mocks.auth.loading = true;
    mocks.profile.loading = false;
    render(<MemoryRouter><Subjects /></MemoryRouter>);
    expect(mocks.button).not.toHaveBeenCalled();
  });

  it("offers selection only for a successfully loaded empty profile", () => {
    mocks.profile.loading = false;
    mocks.profile.profile = { id: "student", selected_subjects: [] };
    render(<MemoryRouter><Subjects /></MemoryRouter>);
    expect(mocks.button).toHaveBeenCalledOnce();
    expect(mocks.subjectCard).not.toHaveBeenCalled();
  });

  it("retries a failed profile read instead of treating it as missing selections", () => {
    mocks.profile.loading = false;
    mocks.profile.error = "Network unavailable";
    render(<MemoryRouter><Subjects /></MemoryRouter>);
    fireEvent.click(screen.getByRole("button", { name: "Retry subject loading" }));
    expect(mocks.profile.refetch).toHaveBeenCalledOnce();
    expect(mocks.subjectCard).not.toHaveBeenCalled();
  });
});