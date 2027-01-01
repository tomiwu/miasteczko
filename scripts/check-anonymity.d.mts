export type AnonymityHit = { file: string; line: number; term: number };
export const BANNED_TERMS: string[];
export function findInText(text: string, file: string): AnonymityHit[];
export function contentText(data: Buffer): string;
export function checkRepository(root: string): AnonymityHit[];
export function formatReport(hits: AnonymityHit[]): string;
