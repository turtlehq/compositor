export const SETTINGS_BRAND: { name: string; version: string };
export const SETTINGS_SECTIONS: { id: string; group: string; label: string; description: string; icon: string }[];
export const SETTINGS_SCHEMA: Record<string, unknown>[];
export function sectionGroups(): string[];
export function defaultSettings(): Record<string, unknown>;
export function schemaKeySet(): Set<string>;
