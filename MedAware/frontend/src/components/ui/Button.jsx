import React from "react";
import { Loader2 } from "lucide-react";
import { cn } from "../../utils/cn";

const VARIANT_CLASSES = {
  primary:
    "bg-[#0D9488] text-white hover:bg-[#0F766E] active:bg-[#115E59] shadow-sm focus-visible:ring-[#0D9488]",
  secondary:
    "bg-[#10B981] text-white hover:bg-[#059669] active:bg-[#047857] shadow-sm focus-visible:ring-[#10B981]",
  outline:
    "border border-slate-200 bg-white text-[#0F172A] hover:bg-slate-50 hover:border-slate-300 shadow-soft focus-visible:ring-[#0D9488]",
  subtle:
    "bg-[#F0FDFA] text-[#0F766E] hover:bg-[#CCFBF1] focus-visible:ring-[#0D9488]",
  ghost:
    "bg-transparent text-[#64748B] hover:text-[#0F172A] hover:bg-slate-100 focus-visible:ring-[#0D9488]",
  danger:
    "bg-[#EF4444] text-white hover:bg-red-600 shadow-sm focus-visible:ring-[#EF4444]",
};

const SIZE_CLASSES = {
  sm: "h-9 px-3.5 text-xs font-medium rounded-lg gap-1.5",
  md: "h-10 px-4 text-sm font-semibold rounded-xl gap-2",
  lg: "h-12 px-6 text-sm font-semibold rounded-xl gap-2",
};

export const Button = React.forwardRef(function Button(
  {
    children,
    variant = "primary",
    size = "md",
    isLoading = false,
    disabled = false,
    leftIcon = null,
    rightIcon = null,
    className = "",
    type = "button",
    ...props
  },
  ref
) {
  const isDisabled = disabled || isLoading;

  return (
    <button
      ref={ref}
      type={type}
      disabled={isDisabled}
      className={cn(
        "inline-flex items-center justify-center whitespace-nowrap transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:opacity-60 disabled:cursor-not-allowed",
        VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary,
        SIZE_CLASSES[size] || SIZE_CLASSES.md,
        className
      )}
      {...props}
    >
      {isLoading ? (
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
      ) : (
        leftIcon && <span className="inline-flex shrink-0">{leftIcon}</span>
      )}
      <span>{children}</span>
      {!isLoading && rightIcon && (
        <span className="inline-flex shrink-0">{rightIcon}</span>
      )}
    </button>
  );
});
