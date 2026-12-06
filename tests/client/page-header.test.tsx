import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { AdminPage, PageHeader } from "@/ui";

afterEach(cleanup);

describe("PageHeader", () => {
  it("titles the page with its only h1, a one-line fact and the primary action", () => {
    render(
      <PageHeader
        title="Members"
        description="Five people live here."
        action={<button type="button">Add member</button>}
      />
    );
    expect(screen.getByRole("heading", { level: 1, name: "Members" })).toHaveClass("text-2xl");
    expect(screen.getByText("Five people live here.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add member" })).toBeInTheDocument();
  });

  it("leaves out the fact and the action when a page has none", () => {
    const { container } = render(<PageHeader title="Logs" />);
    expect(container.querySelectorAll("p, button")).toHaveLength(0);
  });
});

describe("AdminPage", () => {
  it("is a region named by its page header, with the page content below it", () => {
    render(
      <AdminPage title="Backups" description="Kept for 30 days." data-testid="backups">
        <p>Latest backup</p>
      </AdminPage>
    );
    const region = screen.getByRole("region", { name: "Backups" });
    expect(region).toHaveAttribute("data-testid", "backups");
    expect(region).toContainElement(screen.getByRole("heading", { level: 1, name: "Backups" }));
    expect(region).toHaveTextContent("Latest backup");
    // The admin shell sets the one page inset; the frame adds none of its own.
    expect(region.className).not.toMatch(/\bp-\d/);
  });
});
