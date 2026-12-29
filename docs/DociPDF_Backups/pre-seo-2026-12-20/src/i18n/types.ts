import type { ToolCategory } from '../types';

export interface TranslationBundle {
  ui: Record<string, string>;
  categories: Record<ToolCategory, string>;
  tools: Record<string, { name: string; description: string }>;
}
