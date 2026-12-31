'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';

import { cn } from '@/lib/utils';

export interface TooltipProps extends Omit<React.HTMLAttributes<HTMLElement>, 'content'> {
  content: React.ReactNode;
  children: React.ReactElement<Record<string, unknown>>;
  side?: 'top' | 'bottom';
  delayMs?: number;
  disabled?: boolean;
  className?: string;
}

interface TooltipCoords {
  top: number;
  left: number;
  resolvedSide: 'top' | 'bottom';
}

function mergeRefs<T>(...refs: Array<React.Ref<T> | undefined>): React.RefCallback<T> {
  return (node) => {
    for (const ref of refs) {
      if (!ref) continue;
      if (typeof ref === 'function') {
        ref(node);
      } else {
        (ref as React.MutableRefObject<T | null>).current = node;
      }
    }
  };
}

/**
 * Theme-aware Tooltip matching Souvenir's popover/border tokens across light, dark, and accent themes.
 * Uses a body portal so tooltips are never clipped by toolbar overflow containers.
 */
export const Tooltip = React.forwardRef<HTMLElement, TooltipProps>(function Tooltip(
  {
    content,
    children,
    side = 'top',
    delayMs = 180,
    disabled = false,
    className,
    onMouseEnter,
    onMouseLeave,
    onFocus,
    onBlur,
    onPointerDown,
    ...restProps
  },
  forwardedRef,
) {
  const triggerRef = React.useRef<HTMLElement | null>(null);
  const timerRef = React.useRef<number | null>(null);
  const [open, setOpen] = React.useState(false);
  const [coords, setCoords] = React.useState<TooltipCoords | null>(null);
  const [mounted, setMounted] = React.useState(false);
  const tooltipId = React.useId();

  React.useEffect(() => {
    setMounted(true);
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const clearTimer = React.useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const updatePosition = React.useCallback(() => {
    const el = triggerRef.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    const gap = 8;
    const spaceAbove = rect.top;
    const spaceBelow = window.innerHeight - rect.bottom;

    let resolvedSide: 'top' | 'bottom' = side;
    if (side === 'top' && spaceAbove < 42 && spaceBelow > spaceAbove) {
      resolvedSide = 'bottom';
    } else if (side === 'bottom' && spaceBelow < 42 && spaceAbove > spaceBelow) {
      resolvedSide = 'top';
    }

    const centerX = rect.left + rect.width / 2;
    const clampedLeft = Math.max(12, Math.min(window.innerWidth - 12, centerX));
    const top = resolvedSide === 'top' ? rect.top - gap : rect.bottom + gap;

    setCoords({ top, left: clampedLeft, resolvedSide });
  }, [side]);

  const show = React.useCallback(
    (immediate = false) => {
      if (disabled || !content) return;
      clearTimer();
      if (immediate || delayMs <= 0) {
        updatePosition();
        setOpen(true);
        return;
      }
      timerRef.current = window.setTimeout(() => {
        updatePosition();
        setOpen(true);
      }, delayMs);
    },
    [clearTimer, content, delayMs, disabled, updatePosition],
  );

  const hide = React.useCallback(() => {
    clearTimer();
    setOpen(false);
  }, [clearTimer]);

  React.useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        hide();
      }
    };
    const handleScrollOrResize = () => {
      updatePosition();
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [hide, open, updatePosition]);

  const childProps = children.props as Record<string, unknown>;
  const isChildDisabled = Boolean(childProps.disabled);

  const callHandler = <E,>(
    handlerA: ((e: E) => void) | undefined,
    handlerB: ((e: E) => void) | undefined,
    event: E,
  ) => {
    handlerA?.(event);
    handlerB?.(event);
  };

  const handleMouseEnter = (event: React.MouseEvent<HTMLElement>) => {
    callHandler(
      onMouseEnter as ((e: React.MouseEvent<HTMLElement>) => void) | undefined,
      childProps.onMouseEnter as ((e: React.MouseEvent<HTMLElement>) => void) | undefined,
      event,
    );
    show(false);
  };

  const handleMouseLeave = (event: React.MouseEvent<HTMLElement>) => {
    callHandler(
      onMouseLeave as ((e: React.MouseEvent<HTMLElement>) => void) | undefined,
      childProps.onMouseLeave as ((e: React.MouseEvent<HTMLElement>) => void) | undefined,
      event,
    );
    hide();
  };

  const handleFocus = (event: React.FocusEvent<HTMLElement>) => {
    callHandler(
      onFocus as ((e: React.FocusEvent<HTMLElement>) => void) | undefined,
      childProps.onFocus as ((e: React.FocusEvent<HTMLElement>) => void) | undefined,
      event,
    );
    show(true);
  };

  const handleBlur = (event: React.FocusEvent<HTMLElement>) => {
    callHandler(
      onBlur as ((e: React.FocusEvent<HTMLElement>) => void) | undefined,
      childProps.onBlur as ((e: React.FocusEvent<HTMLElement>) => void) | undefined,
      event,
    );
    hide();
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLElement>) => {
    callHandler(
      onPointerDown as ((e: React.PointerEvent<HTMLElement>) => void) | undefined,
      childProps.onPointerDown as ((e: React.PointerEvent<HTMLElement>) => void) | undefined,
      event,
    );
    hide();
  };

  const childRef = (children as unknown as { ref?: React.Ref<HTMLElement> }).ref;

  const triggerNode = isChildDisabled ? (
    <span
      ref={mergeRefs(triggerRef, forwardedRef)}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onPointerDown={handlePointerDown}
      className="inline-flex shrink-0"
    >
      {React.cloneElement(children, {
        ...restProps,
        'aria-describedby': open ? tooltipId : childProps['aria-describedby'],
      })}
    </span>
  ) : (
    React.cloneElement(children, {
      ...restProps,
      ref: mergeRefs(triggerRef, forwardedRef, childRef),
      onMouseEnter: handleMouseEnter,
      onMouseLeave: handleMouseLeave,
      onFocus: handleFocus,
      onBlur: handleBlur,
      onPointerDown: handlePointerDown,
      'aria-describedby': open ? tooltipId : childProps['aria-describedby'],
    })
  );

  return (
    <>
      {triggerNode}
      {mounted && open && coords && content
        ? createPortal(
            <div
              id={tooltipId}
              role="tooltip"
              style={{
                top: coords.top,
                left: coords.left,
                transform:
                  coords.resolvedSide === 'top' ? 'translate(-50%, -100%)' : 'translate(-50%, 0)',
              }}
              className={cn(
                'pointer-events-none fixed z-[70] max-w-xs rounded-md border border-border bg-popover px-2.5 py-1 text-[11px] font-medium leading-tight text-popover-foreground shadow-md',
                className,
              )}
            >
              {content}
            </div>,
            document.body,
          )
        : null}
    </>
  );
});
