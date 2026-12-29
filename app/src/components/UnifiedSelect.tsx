import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';

export interface UnifiedSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface UnifiedSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: UnifiedSelectOption[];
  id?: string;
  placeholder?: string;
  size?: 'sm' | 'md' | 'lg';
  /** `plain` = inside a white card · `light` = standalone pill · `dark` = on eggplant surfaces */
  tone?: 'plain' | 'light' | 'dark';
  icon?: React.ReactNode;
  className?: string;
  align?: 'start' | 'end';
  disabled?: boolean;
  'aria-label'?: string;
  labelledBy?: string;
  'data-testid'?: string;
}

const SIZE_CLASS: Record<NonNullable<UnifiedSelectProps['size']>, string> = {
  sm: 'min-h-[34px] px-2.5 py-1.5 text-xs gap-1.5',
  md: 'min-h-[40px] px-3 py-2 text-sm gap-2',
  lg: 'min-h-[46px] px-3.5 py-2.5 text-sm gap-2',
};

const TONE_CLASS: Record<NonNullable<UnifiedSelectProps['tone']>, string> = {
  plain:
    'bg-white border border-[#400847]/15 text-[#400847] hover:border-[#C83D00]/55 hover:bg-[#FAF8FB]',
  light:
    'bg-white border border-[#400847]/20 text-[#400847] shadow-sm hover:border-[#C83D00]/55',
  dark:
    'bg-white/10 border border-white/25 text-white hover:bg-white/15 hover:border-[#E7B0DE]/70',
};

const POPUP_MAX = 296;

/**
 * Width the popup must reach so its widest option renders without an ellipsis:
 * option `px-3` padding, the `gap-3` before the selection check, the 16px check
 * itself, and the list's own `p-1` inset.
 */
const widestLabelPx = (labels: string[], fontFamily: string): number => {
  if (typeof document === 'undefined' || labels.length === 0) return 160;
  const probe = document.createElement('span');
  probe.style.cssText = `position:absolute;left:-9999px;top:0;visibility:hidden;white-space:nowrap;font:700 14px ${fontFamily};`;
  document.body.appendChild(probe);
  let max = 0;
  for (const label of labels) {
    probe.textContent = label;
    max = Math.max(max, probe.getBoundingClientRect().width);
  }
  probe.remove();
  return Math.ceil(max) + 66;
};

/**
 * Single source of truth for every dropdown / option selector on DociPDF.
 *
 * Renders an accessible combobox trigger plus a portalled, viewport-aware
 * listbox that flips above the trigger when there is not enough room below —
 * so selectors pinned to the bottom of a page (footer currency, footer
 * language) always open inside the viewport.
 */
export const UnifiedSelect: React.FC<UnifiedSelectProps> = ({
  value,
  onChange,
  options,
  id,
  placeholder,
  size = 'md',
  tone = 'plain',
  icon,
  className = '',
  align = 'start',
  disabled = false,
  'aria-label': ariaLabel,
  labelledBy,
  'data-testid': dataTestId,
}) => {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [pos, setPos] = useState<{ top: number; left: number; width: number; height: number } | null>(null);

  const selectedIndex = Math.max(
    0,
    options.findIndex((o) => o.value === value)
  );
  const selected = options[selectedIndex];
  const listId = useRef(`hay-sel-${Math.random().toString(36).slice(2, 9)}`).current;

  const reposition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const wanted = Math.min(POPUP_MAX, options.length * 38 + 18);
    const openUp = spaceBelow < Math.min(wanted, 200) && spaceAbove > spaceBelow;
    const available = (openUp ? spaceAbove : spaceBelow) - 16;
    const height = Math.max(132, Math.min(wanted, available));
    // Open flush with the trigger, but never narrower than the longest option
    // needs (label + option padding + selection check), so the list neither
    // juts out sideways nor ellipsises a choice.
    const content = widestLabelPx(
      options.map((o) => o.label),
      getComputedStyle(document.body).fontFamily
    );
    const width = Math.min(
      Math.max(rect.width, content),
      Math.max(160, window.innerWidth - 16)
    );
    const spill = Math.max(0, width - rect.width) / 2;
    const rawLeft = align === 'end' ? rect.right - width : rect.left - spill;
    const left = Math.min(
      Math.max(8, rawLeft),
      Math.max(8, window.innerWidth - width - 8)
    );
    const top = openUp ? Math.max(8, rect.top - height - 6) : rect.bottom + 6;
    setPos({ top, left, width, height });
  }, [align, options]);

  const close = useCallback(
    (refocus = false) => {
      setOpen(false);
      setPos(null);
      if (refocus) triggerRef.current?.focus();
    },
    []
  );

  const openList = useCallback(
    (direction: 'down' | 'up' | 'current') => {
      if (disabled) return;
      setActiveIndex(direction === 'up' ? options.length - 1 : direction === 'current' ? selectedIndex : 0);
      setOpen(true);
    },
    [disabled, options.length, selectedIndex]
  );

  // Keep the popup glued to its trigger while the page scrolls or resizes.
  useLayoutEffect(() => {
    if (!open) return;
    reposition();
    const onScroll = () => reposition();
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onScroll);
    };
  }, [open, reposition]);

  // Dismiss on outside pointer activity.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target)) return;
      if (listRef.current?.contains(target)) return;
      close();
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
  }, [open, close]);

  // Move keyboard focus to the listbox, then keep the active row visible.
  useEffect(() => {
    if (!open) return;
    const frame = window.requestAnimationFrame(() => listRef.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const node = optionRefs.current[activeIndex];
    node?.scrollIntoView({ block: 'nearest' });
  }, [open, activeIndex]);

  const commit = (index: number) => {
    const option = options[index];
    if (!option || option.disabled) return;
    onChange(option.value);
    close(true);
  };

  const handleTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (open) commit(activeIndex);
      else openList('down');
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (open) commit(activeIndex);
      else openList('up');
    } else if (e.key === 'Home' && open) {
      e.preventDefault();
      setActiveIndex(0);
    } else if (e.key === 'End' && open) {
      e.preventDefault();
      setActiveIndex(options.length - 1);
    } else if (e.key === 'Escape' && open) {
      e.preventDefault();
      close(true);
    }
  };

  const handleListKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => Math.min(options.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => Math.max(0, i - 1));
    } else if (e.key === 'Home') {
      e.preventDefault();
      setActiveIndex(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setActiveIndex(options.length - 1);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      commit(activeIndex);
    } else if (e.key === 'Escape' || e.key === 'Tab') {
      e.preventDefault();
      close(true);
    }
  };

  const triggerTone = TONE_CLASS[tone];
  const hasValue = Boolean(selected);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={open ? listId : undefined}
        aria-label={ariaLabel}
        aria-labelledby={labelledBy}
        data-testid={dataTestId}
        disabled={disabled}
        onClick={() => (open ? close() : openList('down'))}
        onKeyDown={handleTriggerKeyDown}
        className={`inline-flex items-center justify-between rounded-xl border font-semibold transition-all duration-150 outline-none focus-visible:ring-2 focus-visible:ring-[#C83D00]/35 focus-visible:border-[#C83D00] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${SIZE_CLASS[size]} ${triggerTone} ${className}`}
      >
        <span className="inline-flex items-center gap-2 min-w-0">
          {icon}
          <span
            className={`truncate ${
              hasValue ? (tone === 'dark' ? 'text-white' : 'text-[#400847]') : 'opacity-60'
            }`}
          >
            {hasValue ? selected.label : (placeholder ?? 'Select…')}
          </span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`shrink-0 transition-transform duration-200 ${
            open ? 'rotate-180' : 'rotate-0'
          } ${tone === 'dark' ? 'text-[#E7B0DE]' : 'text-[#C83D00]'} w-4 h-4`}
        />
      </button>

      {open && pos &&
        createPortal(
          <div
            ref={listRef}
            id={listId}
            role="listbox"
            tabIndex={-1}
            aria-label={ariaLabel ?? (labelledBy ? undefined : placeholder)}
            onKeyDown={handleListKeyDown}
            className="hay-select-pop fixed z-[70] rounded-xl border border-[#400847]/15 bg-white shadow-[0_18px_45px_-12px_rgba(64,8,71,0.35)] outline-none overflow-hidden"
            style={{ top: pos.top, left: pos.left, width: pos.width, maxHeight: pos.height }}
          >
            <div className="max-h-full overflow-y-auto overscroll-contain p-1">
              {options.map((option, index) => {
                const isSelected = option.value === value;
                const isActive = index === activeIndex;
                return (
                  <button
                    key={option.value}
                    ref={(node) => {
                      optionRefs.current[index] = node;
                    }}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    aria-disabled={option.disabled}
                    disabled={option.disabled}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => commit(index)}
                    className={`w-full text-start flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                      isSelected
                        ? 'bg-[#E7B0DE]/45 text-[#400847] font-bold'
                        : isActive
                        ? 'bg-[#FAF8FB] text-[#400847]'
                        : 'text-[#400847]/85 hover:bg-[#FAF8FB]'
                    }`}
                  >
                    <span className="min-w-0 truncate">{option.label}</span>
                    {isSelected && <Check className="w-4 h-4 shrink-0 text-[#C83D00]" aria-hidden="true" />}
                  </button>
                );
              })}
              {options.length === 0 && (
                <p className="px-3 py-3 text-xs text-[#5D4B61]">No options available</p>
              )}
            </div>
          </div>,
          document.body
        )}
    </>
  );
};

/** Build the option list for a native-style array of string codes. */
export const toOptions = (values: readonly string[]): UnifiedSelectOption[] =>
  values.map((v) => ({ value: v, label: v }));
