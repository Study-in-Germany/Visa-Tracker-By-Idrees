/** Client-safe audience types (the zod schema and database access live in audience.ts, server only). */
export type StudentFilters = {
  consulate?: string[];
  university?: string[];
  intake?: string[];
  visaStatus?: ("WAITING_LIST" | "WAITING_FOR_SUBMISSION" | "SUBMISSION_RECEIVED" | "UNDER_CORRECTION" | "APPOINTMENT_SCHEDULED" | "PROCESSING" | "VISA_ISSUED" | "VISA_REJECTED" | "WITHDRAWN" | "OTHER")[];
  waitingListCategory?: string[];
  registeredFrom?: string;
  registeredTo?: string;
  dateField?: "createdAt" | "waitingListDate" | "submissionInviteDate" | "documentSubmissionDate" | "appointmentDate" | "decisionDate";
  dateFrom?: string;
  dateTo?: string;
  q?: string;
};

export type AudienceDef = {
  subscribers?: { mode: "all" | "recent" | "selected"; recentDays?: number; ids?: string[] };
  students?: { mode: "all_matching" | "selected"; filters: StudentFilters; selectedIds?: string[]; excludedIds?: string[] };
  manual?: { emails: string[] };
  imports?: { importIds: string[] };
  consent: { students?: boolean; manual?: boolean; imports?: boolean; note?: string };
};

export type AudienceSummary = {
  candidates: number;
  eligible: number;
  duplicatesRemoved: number;
  invalid: number;
  suppressed: number;
  unsubscribed: number;
  consentPending: number;
  bySource: Record<string, number>;
};
