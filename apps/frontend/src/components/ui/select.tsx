'use client';

import * as React from 'react';
import * as DropdownMenuPrimitive from '@radix-ui/react-dropdown-menu';
import { Check, ChevronDown } from 'lucide-react';

import { Tooltip } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps {
  id?: string;
  name?: string;
  value: string;
  onValueChange: (value: string) => void;
  options: readonly SelectOption[];
  placeholder?: string;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  disabled?: boolean;
  className?: string;
  contentClassName?: string;
  align?: 'start' | 'center' | 'end';
  preserveEditorFocus?: boolean;
  title?: string;
  tooltip?: React.ReactNode;
}

/**
 * Theme-aware custom dropdown Select built on the existing Radix DropdownMenu primitive.
 * Matches Souvenir light/dark/accent tokens across all form fields and editor toolbars.
 */
export function Select({
  id,
  name,
  value,
  onValueChange,
  options,
  placeholder = 'Select…',
  ariaLabel,
  ariaLabelledBy,
  disabled = false,
  className,
  contentClassName,
  align = 'start',
  preserveEditorFocus = false,
  title,
  tooltip,
}: SelectProps) {
  const selected = options.find((opt) => opt.value === value);

  const triggerButton = (
    <button
      id={id}
      name={name}
      type="button"
      title={tooltip ? undefined : title}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      disabled={disabled}
      onMouseDown={preserveEditorFocus ? (event) => event.preventDefault() : undefined}
      className={cn(
        'inline-flex h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-md border border-input bg-background px-3 text-left text-sm text-foreground transition-colors',
        'hover:bg-accent/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
        'disabled:cursor-not-allowed disabled:opacity-50',
        'data-[state=open]:border-ring data-[state=open]:ring-1 data-[state=open]:ring-ring/40',
        className,
      )}
    >
      <span className={cn('min-w-0 truncate', !selected && 'text-muted-foreground')}>
        {selected ? selected.label : placeholder}
      </span>
      <ChevronDown
        className="size-3.5 shrink-0 text-muted-foreground transition-transform duration-150 [[data-state=open]_&]:rotate-180"
        aria-hidden="true"
      />
    </button>
  );

  return (
    <DropdownMenuPrimitive.Root>
      <DropdownMenuPrimitive.Trigger asChild disabled={disabled}>
        {tooltip ? <Tooltip content={tooltip}>{triggerButton}</Tooltip> : triggerButton}
      </DropdownMenuPrimitive.Trigger>

      <DropdownMenuPrimitive.Portal>
        <DropdownMenuPrimitive.Content
          align={align}
          sideOffset={6}
          onCloseAutoFocus={preserveEditorFocus ? (event) => event.preventDefault() : undefined}
          className={cn(
            'z-50 max-h-72 min-w-[var(--radix-dropdown-menu-trigger-width)] overflow-y-auto overflow-x-hidden rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-lg',
            'data-[state=open]:animate-in data-[state=closed]:animate-out',
            contentClassName,
          )}
        >
          <DropdownMenuPrimitive.RadioGroup value={value} onValueChange={onValueChange}>
            {options.map((opt) => (
              <DropdownMenuPrimitive.RadioItem
                key={opt.value === '' ? '__empty__' : opt.value}
                value={opt.value}
                disabled={opt.disabled}
                onMouseDown={preserveEditorFocus ? (event) => event.preventDefault() : undefined}
                className={cn(
                  'relative flex cursor-pointer select-none items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-sm outline-none transition-colors',
                  'focus:bg-accent focus:text-accent-foreground',
                  'data-[state=checked]:bg-accent/70 data-[state=checked]:font-medium data-[state=checked]:text-accent-foreground',
                  'data-[disabled]:pointer-events-none data-[disabled]:opacity-50',
                )}
              >
                <span className="truncate">{opt.label}</span>
                <DropdownMenuPrimitive.ItemIndicator className="shrink-0 text-primary">
                  <Check className="size-3.5" aria-hidden="true" />
                </DropdownMenuPrimitive.ItemIndicator>
              </DropdownMenuPrimitive.RadioItem>
            ))}
          </DropdownMenuPrimitive.RadioGroup>
        </DropdownMenuPrimitive.Content>
      </DropdownMenuPrimitive.Portal>
    </DropdownMenuPrimitive.Root>
  );
}
