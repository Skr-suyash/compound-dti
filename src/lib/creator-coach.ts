export interface CoachSource {
  title: string;
  body: string;
  revision: string;
  outcome: string;
}
export interface CoachDraft {
  id: string;
  postId: string | null;
  presentationId: string | null;
  baseRevision: string;
  originalTitle: string;
  originalBody: string;
  title: string;
  body: string;
  facts: string[];
  guidance: string[];
  model: string | null;
  notice: string | null;
  appliedRevision: string | null;
  appliedAt: string | null;
  createdAt: string;
}
export interface CoachContext {
  source: CoachSource;
  draft: CoachDraft | null;
}
