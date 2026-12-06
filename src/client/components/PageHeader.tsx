import type * as React from "react";

import { cn } from "@/lib/utils";

/** L2 composed component: the top of a page (pattern contract T-1).
 * Admission test: *Wiring*: one heading level and one size for every page title, so a page
 * cannot invent its own, with the title, its one-line fact and at most one primary action laid
 * out the same way everywhere. The caller owns the strings and the action.
 */
export interface PageHeaderProps {
  /** Localized page title, rendered as the page's only `<h1>`. */
  title: string;
  /** One line stating a fact the title does not (pattern contract T-2). */
  description?: string;
  /** The page's primary action, and any view control that belongs beside it, aligned right. */
  action?: React.ReactNode;
  /** Id for the heading, so a landmark can be named by it. */
  id?: string;
  className?: string;
}

export function PageHeader({ title, description, action, id, className }: PageHeaderProps) {
  return (
    <div
      data-slot="page-header"
      className={cn("flex flex-wrap items-start justify-between gap-4", className)}
    >
      <div className="flex min-w-0 flex-col gap-1">
        <h1 id={id} className="text-2xl font-semibold">
          {title}
        </h1>
        {description && <p className="text-muted-foreground text-control">{description}</p>}
      </div>
      {action && <div className="flex flex-wrap items-center gap-2">{action}</div>}
    </div>
  );
}
