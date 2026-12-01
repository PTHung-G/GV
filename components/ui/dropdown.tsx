'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/utils';

const VIEWPORT_GUTTER = 8;
const TRIGGER_GAP = 5;
const ACTION_SELECTOR = 'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]';

type MenuPosition = { top: number; left: number; maxHeight: number; side: 'above' | 'below' };
type FocusEdge = 'first' | 'last';

/** Anchored dropdown for actions and other small popovers. */
export function Dropdown({
  trigger,
  children,
  align = 'start',
  placement = 'below',
  className,
}: {
  trigger: (props: { open: boolean; toggle: React.MouseEventHandler<HTMLButtonElement> }) => React.ReactElement<React.ComponentProps<'button'>>;
  children: (close: () => void) => React.ReactNode;
  align?: 'start' | 'end';
  placement?: 'below' | 'above';
  className?: string;
}) {
  const id = React.useId();
  const [open, setOpen] = React.useState(false);
  const [position, setPosition] = React.useState<MenuPosition | null>(null);
  const anchorRef = React.useRef<HTMLDivElement>(null);
  const panelRef = React.useRef<HTMLDivElement>(null);
  const focusOnOpen = React.useRef<FocusEdge | null>(null);
  const anchor = () => anchorRef.current?.querySelector('button');
  const actions = () => Array.from(panelRef.current?.querySelectorAll<HTMLElement>(ACTION_SELECTOR) ?? [])
    .filter(item => item.tabIndex >= 0 && !item.matches(':disabled, [aria-disabled="true"]') && item.getClientRects().length);

  const close = React.useCallback(() => {
    focusOnOpen.current = null;
    setOpen(false);
    setPosition(null);
  }, []);

  const place = React.useCallback(() => {
    const button = anchorRef.current?.querySelector('button');
    const panel = panelRef.current;
    if (!button || !panel) return;
    const rect = button.getBoundingClientRect();
    const viewportWidth = document.documentElement.clientWidth;
    const viewportHeight = document.documentElement.clientHeight;
    const below = Math.max(0, viewportHeight - rect.bottom - TRIGGER_GAP - VIEWPORT_GUTTER);
    const above = Math.max(0, rect.top - TRIGGER_GAP - VIEWPORT_GUTTER);
    const naturalHeight = panel.scrollHeight + panel.offsetHeight - panel.clientHeight;
    const preferBelow = placement === 'below';
    const useBelow = preferBelow
      ? below >= naturalHeight || below >= above
      : above < naturalHeight && below > above;
    const maxHeight = useBelow ? below : above;
    const height = Math.min(naturalHeight, maxHeight);
    const alignRight = (align === 'end') !== (getComputedStyle(button).direction === 'rtl');
    const idealLeft = alignRight ? rect.right - panel.offsetWidth : rect.left;
    const next: MenuPosition = {
      top: useBelow ? rect.bottom + TRIGGER_GAP : rect.top - TRIGGER_GAP - height,
      left: Math.max(VIEWPORT_GUTTER, Math.min(idealLeft, viewportWidth - panel.offsetWidth - VIEWPORT_GUTTER)),
      maxHeight,
      side: useBelow ? 'below' : 'above',
    };
    setPosition(previous => previous && previous.top === next.top && previous.left === next.left &&
      previous.maxHeight === next.maxHeight && previous.side === next.side ? previous : next);
  }, [align, placement]);

  React.useLayoutEffect(() => {
    if (open) place();
  }, [open, place]);

  React.useLayoutEffect(() => {
    if (!position || !focusOnOpen.current) return;
    const edge = focusOnOpen.current;
    focusOnOpen.current = null;
    const items = actions();
    (edge === 'last' ? items.at(-1) : items[0])?.focus();
  }, [position]);

  React.useEffect(() => {
    if (!open) return;
    const onPress = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!anchorRef.current?.contains(target) && !panelRef.current?.contains(target)) close();
    };
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      close();
      anchor()?.focus();
    };
    const onScroll = (event: Event) => {
      if (!(event.target instanceof Node) || !panelRef.current?.contains(event.target)) place();
    };
    const observer = new ResizeObserver(place);
    if (anchorRef.current) observer.observe(anchorRef.current);
    if (panelRef.current) observer.observe(panelRef.current);

    document.addEventListener('pointerdown', onPress);
    document.addEventListener('keydown', onEscape, true);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      observer.disconnect();
      document.removeEventListener('pointerdown', onPress);
      document.removeEventListener('keydown', onEscape, true);
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [open, close, place]);

  const button = trigger({
    open,
    toggle: event => {
      if (open) {
        close();
      } else {
        focusOnOpen.current = event.detail === 0 ? 'first' : null;
        setOpen(true);
      }
    },
  });
  const triggerId = button.props.id ?? `${id}-trigger`;

  return (
    <>
      <div
        className="sdt-dropdown-anchor relative"
        ref={anchorRef}
        onKeyDown={event => {
          if (anchor()?.disabled) return;
          if (event.key === 'Tab' && open && event.shiftKey) close();
          if (event.key === 'Tab' && open && !event.shiftKey) {
            const first = actions()[0];
            if (!first) return;
            event.preventDefault();
            first.focus();
          }
          if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
          event.preventDefault();
          const edge = event.key === 'ArrowUp' ? 'last' : 'first';
          if (open) {
            const items = actions();
            (edge === 'last' ? items.at(-1) : items[0])?.focus();
          } else {
            focusOnOpen.current = edge;
            setOpen(true);
          }
        }}
      >
        {React.cloneElement(button, { id: triggerId, 'aria-expanded': open, 'aria-controls': open ? id : undefined })}
      </div>
      {open && createPortal(
        <div
          ref={panelRef}
          id={id}
          role="group"
          aria-labelledby={triggerId}
          data-positioned={position ? 'true' : undefined}
          data-side={position?.side}
          style={{
            top: position?.top ?? 0,
            left: position?.left ?? 0,
            maxHeight: position?.maxHeight,
            visibility: position ? undefined : 'hidden',
          }}
          className={cn('sdt-dropdown-panel fixed z-[100] max-w-[calc(100vw-1rem)] overflow-auto overscroll-contain', className)}
          onKeyDown={event => {
            const items = actions();
            if (!items.length) return;
            const index = items.indexOf(event.target as HTMLElement);
            if (event.key === 'Tab') {
              if ((event.shiftKey && index === 0) || (!event.shiftKey && index === items.length - 1)) {
                close();
                anchor()?.focus();
              }
              return;
            }
            if ((event.target as HTMLElement).matches('input, textarea, select, [contenteditable="true"]')) return;
            let next: HTMLElement | undefined;
            if (event.key === 'Home') next = items[0];
            if (event.key === 'End') next = items.at(-1);
            if (event.key === 'ArrowDown') next = items[(index + 1) % items.length];
            if (event.key === 'ArrowUp') next = items[index <= 0 ? items.length - 1 : index - 1];
            if (next) {
              event.preventDefault();
              next.focus();
            }
          }}
        >
          {children(close)}
        </div>,
        document.body,
      )}
    </>
  );
}
