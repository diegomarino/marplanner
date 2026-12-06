import * as React from "react";

import { cn } from "@/lib/utils";
import { PageHeader } from "./PageHeader";

/** L2 composed component: the frame of one admin page.
 * Admission test: *Wiring* and *Accessibility*: a region landmark named by the page's
 * `PageHeader` title, so every admin page has the same header and no inset of its own (the
 * admin shell sets the one page inset, pattern contract T-1 and T-3).
 */
export interface AdminPageProps {
  /** The page's own name: the same key as its sidebar entry (pattern contract N-4). */
  title: string;
  description?: string;
  /** The primary action, and any view control that belongs beside it. */
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  "data-testid"?: string;
}

export function AdminPage({
  title,
  description,
  actions,
  children,
  className,
  ...rest
}: AdminPageProps) {
  const headingId = `admin-page-${React.useId()}`;
  return (
    <section
      role="region"
      aria-labelledby={headingId}
      className={cn("flex w-full min-w-0 flex-col gap-4", className)}
      {...rest}
    >
      <PageHeader id={headingId} title={title} description={description} action={actions} />
      {children}
    </section>
  );
}
