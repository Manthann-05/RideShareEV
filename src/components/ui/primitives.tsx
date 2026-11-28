"use client";

import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import * as TabsPrimitive from "@radix-ui/react-tabs";
import { X } from "lucide-react";
import { cn } from "@/lib/utils/cn";

export function Card({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "min-w-0 rounded-2xl border border-[#E2E8F0]/90 bg-white shadow-[0_3px_12px_rgba(16,24,39,0.035)]",
        className
      )}
      {...props}
    />
  );
}

export function CardHeader({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("flex flex-col space-y-1.5 border-b border-[#E2E8F0]/70 px-5 py-5 sm:px-6", className)}
      {...props}
    />
  );
}

export function CardTitle({
  className,
  ...props
}: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3
      className={cn("text-[15px] font-semibold tracking-tight text-[#172033] sm:text-base", className)}
      {...props}
    />
  );
}

export function CardDescription({
  className,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p     className={cn("text-[13px] leading-relaxed text-[#64748B]", className)} {...props} />
  );
}

export function CardContent({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("p-5 sm:p-6", className)} {...props} />;
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "outline" | "ghost" | "danger" | "emerald";
  size?: "sm" | "md" | "lg";
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "primary", size = "md", ...props }, ref) => {
    const variants: Record<NonNullable<ButtonProps["variant"]>, string> = {
      primary:
        "bg-[#101827] text-white hover:bg-[#1e293b] shadow-xs disabled:bg-slate-300",
      emerald:
        "bg-[#16A34A] text-white hover:bg-[#15803d] shadow-xs disabled:bg-emerald-300",
      secondary:
        "bg-slate-100 text-[#172033] hover:bg-slate-200 disabled:bg-slate-100",
      outline:
        "border border-[#E2E8F0] bg-white text-[#172033] hover:bg-slate-50 disabled:text-slate-400",
      ghost:
        "text-[#64748B] hover:bg-slate-100 hover:text-[#172033]",
      danger:
        "bg-red-600 text-white hover:bg-red-700 shadow-xs disabled:bg-red-300",
    };

    const sizes: Record<NonNullable<ButtonProps["size"]>, string> = {
      sm: "h-8 px-3 text-xs rounded-lg",
      md: "h-9 px-4 text-sm rounded-lg",
      lg: "h-10 px-5 text-sm rounded-lg",
    };

    return (
      <button
        ref={ref}
        className={cn(
          "inline-flex items-center justify-center gap-2 font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0EA5E9] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-60 cursor-pointer active:translate-y-px",
          variants[variant],
          sizes[size],
          className
        )}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: "default" | "success" | "info" | "warning" | "danger" | "neutral";
}

export function Badge({ className, variant = "default", ...props }: BadgeProps) {
  const styles: Record<NonNullable<BadgeProps["variant"]>, string> = {
    default: "bg-slate-100 text-[#172033] border-slate-200",
    success: "bg-emerald-50 text-[#16A34A] border-emerald-200",
    info: "bg-sky-50 text-[#0EA5E9] border-sky-200",
    warning: "bg-amber-50 text-amber-700 border-amber-200",
    danger: "bg-red-50 text-red-700 border-red-200",
    neutral: "bg-slate-50 text-[#64748B] border-slate-200",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium",
        styles[variant],
        className
      )}
      {...props}
    />
  );
}

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, ...props }, ref) => (
  <input
    ref={ref}
    className={cn(
      "flex h-10 w-full rounded-xl border border-[#D8E1EC] bg-white px-3.5 py-2 text-sm text-[#172033] shadow-[0_1px_2px_rgba(16,24,39,0.025)] placeholder:text-[#94A3B8] focus:border-[#0EA5E9] focus:outline-none focus:ring-4 focus:ring-[#0EA5E9]/10 disabled:cursor-not-allowed disabled:bg-slate-50",
      className
    )}
    {...props}
  />
));
Input.displayName = "Input";

export const SelectInput = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(({ className, ...props }, ref) => (
  <select
    ref={ref}
    className={cn(
      "flex h-10 w-full rounded-xl border border-[#D8E1EC] bg-white px-3.5 py-2 text-sm text-[#172033] shadow-[0_1px_2px_rgba(16,24,39,0.025)] focus:border-[#0EA5E9] focus:outline-none focus:ring-4 focus:ring-[#0EA5E9]/10 disabled:cursor-not-allowed disabled:bg-slate-50",
      className
    )}
    {...props}
  />
));
SelectInput.displayName = "SelectInput";

export function Label({
  className,
  ...props
}: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      className={cn("mb-2 block text-[13px] font-medium text-[#334155]", className)}
      {...props}
    />
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-lg bg-slate-200/70", className)} />;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#D5DFEA] bg-slate-50/70 px-6 py-14 text-center">
      {icon && (
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#E2E8F0] bg-white text-[#64748B] shadow-sm">
          {icon}
        </div>
      )}
      <h4 className="text-sm font-semibold text-[#172033]">{title}</h4>
      <p className="mt-1.5 max-w-md text-[13px] leading-relaxed text-[#64748B]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

// Accessible Dialog wrapper
export const Modal = DialogPrimitive.Root;
export const ModalTrigger = DialogPrimitive.Trigger;

export function ModalContent({
  title,
  description,
  children,
  className,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-sm" />
      <DialogPrimitive.Content
        className={cn(
          "fixed left-1/2 top-1/2 z-50 max-h-[90dvh] w-[95vw] max-w-xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-[0_24px_70px_rgba(15,23,42,0.22)] focus:outline-none sm:p-7",
          className
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#E2E8F0] pb-3 mb-4">
          <div>
            <DialogPrimitive.Title className="text-base font-semibold text-[#172033]">
              {title}
            </DialogPrimitive.Title>
            {description && (
              <DialogPrimitive.Description className="mt-0.5 text-xs text-[#64748B]">
                {description}
              </DialogPrimitive.Description>
            )}
          </div>
          <DialogPrimitive.Close className="rounded-lg p-1 text-[#64748B] hover:bg-slate-100 hover:text-[#172033] cursor-pointer">
            <X className="h-4 w-4" />
          </DialogPrimitive.Close>
        </div>
        {children}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

// Tabs wrapper
export const Tabs = TabsPrimitive.Root;

export function TabsList({
  className,
  ...props
}: React.ComponentPropsWithoutRef<typeof TabsPrimitive.List>) {
  return (
    <TabsPrimitive.List
      className={cn(
        "inline-flex flex-wrap items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-slate-100/80 p-1.5",
        className
      )}
      {...props}
    />
  );
}

export function TabsTrigger({
  className,
  ...props
}: React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      className={cn(
        "inline-flex min-h-9 items-center justify-center rounded-lg px-3.5 py-2 text-xs font-medium text-[#64748B] transition-all cursor-pointer data-[state=active]:bg-white data-[state=active]:text-[#101827] data-[state=active]:shadow-[0_1px_3px_rgba(16,24,39,0.12)]",
        className
      )}
      {...props}
    />
  );
}

export const TabsContent = TabsPrimitive.Content;
