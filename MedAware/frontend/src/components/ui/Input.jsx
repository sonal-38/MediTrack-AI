import React, { useId } from "react";
import { cn } from "../../utils/cn";

export const Input = React.forwardRef(function Input(
  {
    label,
    error,
    helperText,
    leftIcon,
    rightElement,
    className = "",
    id: providedId,
    required = false,
    ...props
  },
  ref
) {
  const generatedId = useId();
  const id = providedId || generatedId;
  const errorId = `${id}-error`;
  const helperId = `${id}-helper`;

  return (
    <div className="w-full">
      {label && (
        <label
          htmlFor={id}
          className="block text-sm font-medium text-[#0F172A] mb-1.5"
        >
          {label}
          {required && (
            <span className="text-[#EF4444] ml-0.5" aria-hidden="true">
              *
            </span>
          )}
        </label>
      )}

      <div className="relative flex items-center">
        {leftIcon && (
          <span className="pointer-events-none absolute left-3.5 text-[#64748B] flex items-center">
            {leftIcon}
          </span>
        )}

        <input
          ref={ref}
          id={id}
          required={required}
          aria-invalid={Boolean(error)}
          aria-describedby={
            error ? errorId : helperText ? helperId : undefined
          }
          className={cn(
            "w-full h-11 rounded-xl border bg-white text-sm text-[#0F172A] placeholder:text-slate-400 transition-colors focus:outline-none focus:ring-2",
            leftIcon ? "pl-10" : "pl-3.5",
            rightElement ? "pr-11" : "pr-3.5",
            error
              ? "border-[#EF4444] focus:border-[#EF4444] focus:ring-red-100"
              : "border-slate-200 hover:border-slate-300 focus:border-[#0D9488] focus:ring-teal-100",
            className
          )}
          {...props}
        />

        {rightElement && (
          <span className="absolute right-3 flex items-center">
            {rightElement}
          </span>
        )}
      </div>

      {error ? (
        <p id={errorId} role="alert" className="mt-1.5 text-xs font-medium text-[#EF4444]">
          {error}
        </p>
      ) : (
        helperText && (
          <p id={helperId} className="mt-1.5 text-xs text-[#64748B]">
            {helperText}
          </p>
        )
      )}
    </div>
  );
});
