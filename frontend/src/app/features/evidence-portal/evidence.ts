export type EvidenceType = 'document' | 'screenshot' | 'config' | 'link' | 'attestation';

export const EVIDENCE_TYPE_LABELS: Record<EvidenceType, string> = {
  document: 'Dokument',
  screenshot: 'Screenshot',
  config: 'Konfiguracija',
  link: 'Link',
  attestation: 'Atestacija',
};


export const EVIDENCE_TYPE_ICONS: Record<EvidenceType, string> = {
  document: 'description',
  screenshot: 'image',
  config: 'code',
  link: 'link',
  attestation: 'verified',
};


export interface Evidence {
  id: number;
  type: EvidenceType;
  title: string;
  description: string | null;
  fileName: string | null;
  mimeType: string | null;
  sha256: string | null;
  url: string | null;
  configText: string | null;
  owner: string | null;
  collectedAt: string;
  lastReviewedAt: string | null;
  nextReviewAt: string | null;
  createdBy: string | null;
  createdAt: string;
  requirementIds: string[];
}

export interface EvidenceFilters {
  type?: EvidenceType | '';
  requirementId?: string;
  search?: string;
}

export interface EvidenceFormValue {
  type: EvidenceType;
  title: string;
  description?: string;
  url?: string;
  configText?: string;
  owner?: string;
  lastReviewedAt?: string;
  nextReviewAt?: string;
  requirementIds: string[];
  file?: File | null;
}

export interface EvidenceSaveResult {
  id: number;
  sha256: string | null;
}