export interface Requirement {
  id: string;
  type: RequirementType;
  theme: Theme | null;
  title: string;
  summary: string | null;
  parentId: string | null;
  cadenceName: string | null;
  cadenceDays: number | null;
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
