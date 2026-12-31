import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-semibold transition-all cursor-pointer disabled:pointer-events-none disabled:opacity-45 active:scale-[0.985]",
  {
    variants: {
      variant: {
        default: "bg-[#00873e] text-white hover:bg-[#006b31] shadow-xs",
        success: "bg-emerald-600 text-white hover:bg-emerald-700 shadow-xs",
        warning: "bg-amber-100 text-amber-900 border border-amber-300 hover:bg-amber-200",
        manager: "bg-amber-700 text-white hover:bg-amber-800 shadow-xs",
        outline: "border border-[#d8e7de] bg-white text-[#0f2419] hover:bg-[#f3f8f5]",
        ghost: "text-[#0f2419] hover:bg-[#e6f5ec]",
        ghostDark: "bg-white/10 text-white border border-white/15 hover:bg-white/20",
        destructive: "border border-red-200 text-red-600 bg-transparent hover:bg-red-50",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-8 rounded-md px-3 text-xs",
        lg: "h-12 rounded-lg px-6 text-base",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => (
    <button
      ref={ref}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
);
Button.displayName = "Button";
