export interface Requirement {
  id: string;
  type: RequirementType;
  theme: Theme | null;
  title: string;
  summary: string | null;
  parentId: string | null;
  cadenceName: string | null;
  cadenceDays: number | null;
  suggestions?: string[];
}

export type RequirementType = 'clause' | 'control';

export type Theme = 'organizational' | 'people' | 'physical' | 'technological';

export const THEME_LABELS: Record<Theme, string> = {
  organizational: 'Organizacijske',
  people: 'Ljudi',
  physical: 'Fizičke',
  technological: 'Tehnološke',
};

export const TYPE_LABELS: Record<RequirementType, string> = {
  clause: 'Klauzula',
  control: 'Kontrola',
};

export type Category = 'clause' | Theme;

export interface CategoryInfo {
  key: Category;
  label: string;
  code: string;
  icon: string;
}

export const CATEGORIES: CategoryInfo[] = [
  { key: 'clause', label: 'Klauzule', code: '4 – 10', icon: 'menu_book' },
  { key: 'organizational', label: 'Organizacijske', code: 'A.5', icon: 'apartment' },
  { key: 'people', label: 'Ljudi', code: 'A.6', icon: 'groups' },
  { key: 'physical', label: 'Fizičke', code: 'A.7', icon: 'door_front' },
  { key: 'technological', label: 'Tehnološke', code: 'A.8', icon: 'memory' },
];

export function categoryOf(r: Requirement): Category {
  return r.theme ?? 'clause';
}
