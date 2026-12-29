import type { ToolCategory, ToolDefinition } from '../types';
import { enBundle } from './en';

export function translate(key: string, vars?: Record<string, string | number>): string {
  let text = enBundle.ui[key] ?? key;
  if (vars) {
    for (const [varKey, varVal] of Object.entries(vars)) {
      text = text.replace(new RegExp(`\{${varKey}\}`, 'g'), String(varVal));
    }
  }
  return text;
}

export function getCategoryLabel(category: ToolCategory): string {
  return enBundle.categories[category] ?? category;
}

export function getToolLabels(
  tool: Pick<ToolDefinition, 'id' | 'name' | 'description'>
): { name: string; description: string } {
  const entry = enBundle.tools[tool.id];
  return {
    name: entry?.name || tool.name,
    description: entry?.description || tool.description,
  };
}

export function formatLocaleDate(
  dateInput: string | Date | { seconds: number } | null | undefined,
  options?: Intl.DateTimeFormatOptions
): string {
  if (!dateInput) return '—';
  let dateObj: Date;
  if (dateInput instanceof Date) {
    dateObj = dateInput;
  } else if (typeof dateInput === 'object' && typeof dateInput.seconds === 'number') {
    dateObj = new Date(dateInput.seconds * 1000);
  } else {
    dateObj = new Date(String(dateInput));
  }
  if (Number.isNaN(dateObj.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    ...options,
  }).format(dateObj);
}
