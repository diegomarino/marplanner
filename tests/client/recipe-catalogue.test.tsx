import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { RecipeCatalogue } from "@/meals/RecipeCatalogue";
import type { Recipe } from "../../src/shared";

const recipe: Recipe = {
  id: "recipe-1",
  name: "Steamed Hams",
  ingredients: ["patties"],
  instructions: "Grill.",
  slots: ["lunch", "dinner"],
  createdAt: 0,
  updatedAt: 0,
};

afterEach(cleanup);

describe("RecipeCatalogue", () => {
  it("lists recipes plainly: the name, the meals it suits in quiet text, and one action", () => {
    const onSearch = vi.fn();
    render(
      <RecipeCatalogue recipes={[recipe]} onSearch={onSearch} onCreate={vi.fn()} onEdit={vi.fn()} />
    );
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "ham" } });
    expect(onSearch).toHaveBeenCalledWith("ham");
    // Beside the week on a wide screen, under it below 1280px.
    expect(screen.getByTestId("recipe-catalogue")).toHaveClass("xl:border-l");
    expect(screen.getByTestId("recipe-search-icon")).toBeInTheDocument();
    const row = screen.getByTestId("recipe-card-recipe-1");
    expect(row.tagName).toBe("LI");
    expect(within(row).getByTestId("recipe-slots")).toHaveTextContent("Lunch · Dinner");
    expect(within(row).getByTestId("recipe-slots")).toHaveClass("text-muted-foreground");
    expect(screen.getByRole("button", { name: "Add recipe" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Delete Recipe" })).not.toBeInTheDocument();
  });

  it("says once that a recipe with no stored slots suits every meal", () => {
    render(
      <RecipeCatalogue
        recipes={[{ ...recipe, slots: null }]}
        onSearch={vi.fn()}
        onCreate={vi.fn()}
        onEdit={vi.fn()}
      />
    );

    expect(screen.getByTestId("recipe-slots")).toHaveTextContent(/^All meals$/);
  });

  it("opens the editable recipe from its row", () => {
    render(
      <RecipeCatalogue recipes={[recipe]} onSearch={vi.fn()} onCreate={vi.fn()} onEdit={vi.fn()} />
    );

    // The whole row is the one control, named after the recipe.
    const open = screen.getByRole("button", { name: "Details: Steamed Hams" });
    expect(open).toHaveAttribute("title", "Details");
    expect(screen.getAllByRole("button")).toHaveLength(2); // "Add recipe" and the row.
    fireEvent.click(open);

    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByLabelText("Name")).toHaveValue("Steamed Hams");
    expect(dialog.getByLabelText("Instructions")).toHaveValue("Grill.");
    expect(dialog.getByRole("checkbox", { name: "Lunch" })).toBeChecked();
    expect(dialog.getByRole("checkbox", { name: "Breakfast" })).not.toBeChecked();
  });
});
