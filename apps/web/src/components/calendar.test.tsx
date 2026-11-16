import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, it, expect, vi } from "vitest";
import App from "../App";
// The full calendar is exercised in Playwright; this isolates React's selection behavior.
vi.mock("./WeeklyCalendar", () => ({
  USER_COLORS: ["#7a0019", "#397e7a", "#7863a9"],
  WeeklyCalendar: ({ selected }: { selected: string[] }) => (
    <div aria-label="Weekly calendar">{selected.join(",")}</div>
  ),
}));
describe("authenticated UI", () => {
  it("protects app pages when signed out", async () => {
    sessionStorage.clear();
    localStorage.clear();
    render(
      <MemoryRouter initialEntries={["/settings"]}>
        <App />
      </MemoryRouter>,
    );
    expect(
      await screen.findByRole("button", { name: "Continue with Google" }),
    ).toBeDisabled();
    expect(
      screen.queryByRole("heading", { name: "Your settings." }),
    ).not.toBeInTheDocument();
  });
  it("renders a week and toggles selected users locally", async () => {
    sessionStorage.clear();
    localStorage.clear();
    sessionStorage.setItem("gs-demo", "yes");
    render(
      <MemoryRouter initialEntries={["/calendar"]}>
        <App />
      </MemoryRouter>,
    );
    const calendar = await screen.findByLabelText("Weekly calendar");
    expect(calendar).toHaveTextContent("demo-nick");
    fireEvent.click(
      screen.getByRole("checkbox", { name: "Show Nick Chen schedule" }),
    );
    expect(calendar).not.toHaveTextContent("demo-nick");
    await waitFor(() =>
      expect(localStorage.getItem("gs-selected-demo-alex")).not.toContain(
        "demo-nick",
      ),
    );
    sessionStorage.clear();
  });
});
