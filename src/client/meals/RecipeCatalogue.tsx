import { useState } from "react";
import { ChevronRight, Plus, Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ErrorNotice } from "@/components/ErrorNotice";
import { Input } from "@/components/ui/input";
import { useTranslation } from "@/i18n";
import type { Recipe, RecipeEditInput, RecipeInput, Slot } from "../../shared";
import { RecipeDialog } from "./RecipeDialog";

const SLOT_LABEL_KEYS = {
  breakfast: "meals.slot.breakfast",
  lunch: "meals.slot.lunch",
  snack: "meals.slot.snack",
  dinner: "meals.slot.dinner",
} as const satisfies Record<Slot, string>;

interface RecipeCatalogueProps {
  recipes: Recipe[];
  onSearch(query: string): void;
  onCreate(input: RecipeInput): Promise<boolean>;
  onEdit(id: string, input: RecipeEditInput): Promise<boolean>;
  error?: string | null;
  onRetry?: () => void;
}

export function RecipeCatalogue({
  recipes,
  onSearch,
  onCreate,
  onEdit,
  error,
  onRetry,
}: RecipeCatalogueProps) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState<Recipe | null>(null);
  const [creating, setCreating] = useState(false);
  return (
    <aside data-testid="recipe-catalogue" className="w-full min-w-0 space-y-4 xl:border-l xl:pl-6">
      <div className="flex flex-wrap items-center justify-between gap-3 px-1">
        <h2 className="text-2xl font-bold tracking-tight">{t("meals.recipes.title")}</h2>
        <Button type="button" className="gap-2" onClick={() => setCreating(true)}>
          <Plus aria-hidden="true" />
          {t("meals.recipes.new")}
        </Button>
      </div>
      <div className="relative">
        <Search
          aria-hidden="true"
          data-testid="recipe-search-icon"
          className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          type="search"
          role="searchbox"
          className="pl-10"
          aria-label={t("meals.recipes.searchPlaceholder")}
          placeholder={t("meals.recipes.searchPlaceholder")}
          onChange={(event) => onSearch(event.target.value)}
        />
      </div>
      {error && (
        <div className="space-y-2">
          <ErrorNotice message={error} />
          <Button type="button" variant="outline" onClick={onRetry}>
            {t("meals.week.retry")}
          </Button>
        </div>
      )}
      {/* A plain list: the name, and in quiet text the meals the recipe suits. */}
      <div className="max-h-[calc(100vh-16rem)] overflow-y-auto pr-1">
        {recipes.length === 0 ? (
          <p className="text-muted-foreground">{t("meals.recipes.noRecipes")}</p>
        ) : (
          <ul className="m-0 list-none divide-y border-y p-0">
            {recipes.map((recipe) => (
              <li key={recipe.id} data-testid={`recipe-card-${recipe.id}`}>
                <Button
                  type="button"
                  variant="ghost"
                  wrap
                  title={t("meals.recipes.openDetail")}
                  aria-label={`${t("meals.recipes.openDetail")}: ${recipe.name}`}
                  onClick={() => setEditing(recipe)}
                  className="w-full items-center justify-between gap-3 rounded-none px-1 py-2.5"
                >
                  <span className="min-w-0">
                    <span className="block font-semibold break-words">{recipe.name}</span>
                    <span
                      data-testid="recipe-slots"
                      className="text-muted-foreground block text-sm font-normal"
                    >
                      {recipe.slots?.length
                        ? recipe.slots.map((slot) => t(SLOT_LABEL_KEYS[slot])).join(" · ")
                        : // No slots stored means the recipe suits every meal: say so once.
                          t("meals.recipes.allSlots")}
                    </span>
                  </span>
                  <ChevronRight aria-hidden="true" className="text-muted-foreground shrink-0" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <RecipeDialog
        open={creating}
        mode="create"
        recipe={null}
        onClose={() => setCreating(false)}
        onSave={onCreate}
      />
      <RecipeDialog
        open={editing !== null}
        mode="edit"
        recipe={editing}
        onClose={() => setEditing(null)}
        onSave={(input) => (editing ? onEdit(editing.id, input) : Promise.resolve(false))}
      />
    </aside>
  );
}
