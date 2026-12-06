import * as React from "react";
import * as SwitchPrimitive from "@radix-ui/react-switch";

import { cn } from "@/lib/utils";

// Vendored shadcn `switch` primitive (new-york), sized for touch: the root is the hit area at the
// active control height and carries the control text size, so density checks see a full control;
// the visible track and thumb sit inside it. Turns one item on or off (pattern contract K-2).

function Switch({ className, ...props }: React.ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        "group/switch inline-flex h-[var(--control-height)] shrink-0 items-center text-control outline-none disabled:cursor-not-allowed disabled:opacity-50",
        className
      )}
      {...props}
    >
      <span
        aria-hidden="true"
        className="bg-input group-data-[state=checked]/switch:bg-success group-focus-visible/switch:ring-ring/50 relative inline-flex h-6 w-11 items-center rounded-full transition-colors group-focus-visible/switch:ring-[3px]"
      >
        <SwitchPrimitive.Thumb
          data-slot="switch-thumb"
          className="bg-card pointer-events-none block size-5 translate-x-0.5 rounded-full shadow-sm transition-transform data-[state=checked]:translate-x-[1.375rem]"
        />
      </span>
    </SwitchPrimitive.Root>
  );
}

export { Switch };
