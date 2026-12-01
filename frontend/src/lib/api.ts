const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080"
).replace(/\/$/, "");

export type PhysicalCondition = "EXCELLENT" | "GOOD" | "FAIR" | "POOR";

export interface BookCopy {
  id: number;
  inscriptionNumber: string;
  barcode?: string;
  status: string;
  shelfLocation?: string;
  queuedForLabel?: boolean;
  physicalCondition?: PhysicalCondition;
  unavailableReason?: string;
  unavailableNotes?: string;
  inLibrary?: boolean;
}

export interface BibliographicTitle {
  id: number;
  isbn: string | null;
  title: string;
  subtitle: string | null;
  author: string | null;
  publisher: string | null;
  publicationYear: string | null;
  deweyCode: string | null;
  cutterCode: string | null;
  descriptors: string[];
  synopsis: string | null;
  coverUrl: string | null;
  copies: BookCopy[];
}

export interface PagedTitlesResponse {
  items: BibliographicTitle[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface CatalogTitleFilters {
  recreational?: boolean;
  recommended?: boolean;
  availableOnly?: boolean;
}

export interface IsbnLookupResult {
  isbn: string;
  found: boolean;
  source: string;
  alreadyInCatalog: boolean;
  existingTitleId: number | null;
  existingCopyCount: number;
  title: string | null;
  subtitle: string | null;
  author: string | null;
  publisher: string | null;
  publicationYear: string | null;
  descriptors: string[];
  synopsis: string | null;
  coverUrl: string | null;
}

export interface DashboardStats {
  totalBookCopies: number;
  totalTechResources: number;
  activePatrons: number;
  activeLoans: number;
  returnedLoans: number;
  roomConsultations: number;
}

export interface LoanRecord {
  id: number;
  loanCode: string;
  itemType: string;
  itemCode: string;
  itemTitle: string;
  patronIdentification: string;
  patronName: string;
  loanedAt: string;
  dueDate: string | null;
  returnedAt: string | null;
  status: string;
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

function fetchPagedTitles(
  q = "",
  schoolCode?: string,
  page = 0,
  size = 24,
  filters?: CatalogTitleFilters
): Promise<PagedTitlesResponse> {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (schoolCode) params.set("school", schoolCode);
  if (filters?.recreational) params.set("recreational", "true");
  if (filters?.recommended) params.set("recommended", "true");
  if (filters?.availableOnly) params.set("availableOnly", "true");
  params.set("page", String(page));
  params.set("size", String(size));
  return requestJson<PagedTitlesResponse>(
    `/api/catalog/titles?${params.toString()}`
  );
}

export const biblioApi = {
  baseUrl: API_BASE,
  getStats: (schoolCode?: string) => {
    const query = schoolCode ? `?school=${encodeURIComponent(schoolCode)}` : "";
    return requestJson<DashboardStats>(`/api/circulation/stats${query}`, {
      headers: getAuthHeaders(),
    });
  },
  lookupIsbn: (isbn: string) =>
    requestJson<IsbnLookupResult>(
      `/api/catalog/isbn/${encodeURIComponent(isbn)}`
    ),
  searchTitlesPaged: (
    q = "",
    schoolCode?: string,
    page = 0,
    size = 24,
    filters?: CatalogTitleFilters
  ) => fetchPagedTitles(q, schoolCode, page, size, filters),

  searchTitles: (q = "") =>
    fetchPagedTitles(q, undefined, 0, 24).then((res) => res.items),

  searchTitlesBySchool: (q = "", schoolCode?: string) =>
    fetchPagedTitles(q, schoolCode, 0, 24).then((res) => res.items),

  createTitle: (payload: {
    isbn?: string;
    title: string;
    subtitle?: string;
    author?: string;
    publisher?: string;
    publicationYear?: string;
    deweyCode?: string;
    cutterCode?: string;
    synopsis?: string;
    coverUrl?: string;
    inscriptionNumber?: string;
  }) =>
    requestJson<BibliographicTitle>("/api/catalog/titles", {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify(payload),
    }),

  addCopy: (titleId: number, inscriptionNumber?: string) =>
    requestJson<BookCopy>(`/api/catalog/titles/${titleId}/copies`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify({ inscriptionNumber: inscriptionNumber || null }),
    }),

  listActiveLoans: () =>
    requestJson<LoanRecord[]>("/api/circulation/loans/active", {
      headers: getAuthHeaders(),
    }),

  checkout: (payload: {
    patronIdentification: string;
    itemCode: string;
    dueDate?: string;
  }) =>
    requestJson<LoanRecord>("/api/circulation/loans", {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify(payload),
    }),

  returnItem: (itemCode: string) =>
    requestJson<LoanRecord>("/api/circulation/returns", {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify({ itemCode }),
    }),

  registerRoomConsultation: (inscriptionNumber: string) =>
    requestJson("/api/circulation/room-consultations", {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify({ inscriptionNumber }),
    }),

  listPatrons: (q = "") =>
    requestJson<PatronRecord[]>(`/api/patrons?q=${encodeURIComponent(q)}`, {
      headers: getAuthHeaders(),
    }),

  upsertPatron: (payload: {
    identificationNumber: string;
    firstName: string;
    firstSurname?: string;
    secondSurname?: string;
    patronType?: "STUDENT" | "TEACHER" | "STAFF" | "PARTNER_LIBRARY";
    gradeSection?: string;
    phone?: string;
    email?: string;
    observations?: string;
  }) =>
    requestJson<PatronRecord>("/api/patrons", {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify(payload),
    }),
  listTechResources: (q = "") =>
    requestJson<TechResourceRecord[]>(
      `/api/catalog/tech-resources?q=${encodeURIComponent(q)}`
    ),
  getDigitalLibrary: () =>
    requestJson<DigitalLibraryResponse>("/api/opac/digital"),
  listPublicSchools: () =>
    requestJson<SchoolOption[]>("/api/public/schools"),

  loginAdmin: (payload: { email: string; password: string }) =>
    requestJson<AdminSession>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateCopyStatus: (
    copyId: number,
    payload: {
      status: string;
      physicalCondition?: PhysicalCondition;
      unavailableReason?: string;
      unavailableNotes?: string;
      inLibrary?: boolean;
    }
  ) =>
    requestJson<BookCopy>(`/api/catalog/copies/${copyId}/status`, {
      method: "PATCH",
      headers: getAuthHeaders(),
      body: JSON.stringify(payload),
    }),

    searchAudiovisualsPaged: (
    q = "",
    schoolCode?: string,
    page = 0,
    size = 24
  ) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (schoolCode) params.set("school", schoolCode);
    params.set("page", String(page));
    params.set("size", String(size));
    return requestJson<PagedAudiovisualsResponse>(
      `/api/catalog/audiovisuals?${params.toString()}`
    );
  },
  listAdminUsers: (schoolId?: number) => {
    const query = schoolId ? `?schoolId=${schoolId}` : "";
    return requestJson<AdminUserRecord[]>(`/api/auth/users${query}`, {
      headers: getAuthHeaders(),
    });
  },

  createAdminUser: (payload: CreateAdminUserPayload) =>
    requestJson<AdminUserRecord>("/api/auth/users", {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify(payload),
    }),

  setAdminUserActive: (userId: number, active: boolean) =>
    requestJson<AdminUserRecord>(`/api/auth/users/${userId}/active`, {
      method: "PATCH",
      headers: getAuthHeaders(),
      body: JSON.stringify({ active }),
    }),
  deactivatePatron: async (identificationNumber: string) => {
    const res = await fetch(
      `${API_BASE}/api/patrons/${encodeURIComponent(identificationNumber)}`,
      { method: "DELETE", headers: getAuthHeaders() }
    );
    if (!res.ok) {
      const text = await res.text();
      throw new Error(text || `HTTP ${res.status}`);
    }
  },
  createSupportIssue: (payload: CreateSupportIssuePayload) =>
    requestJson<SupportIssueResponse>("/api/public/support/issues", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateTitle: (titleId: number, payload: UpdateTitlePayload) =>
    requestJson<BibliographicTitle>(`/api/catalog/titles/${titleId}`, {
      method: "PUT",
      headers: getAuthHeaders(),
      body: JSON.stringify(payload),
    }),
    listRoomConsultations: () =>
    requestJson<RoomConsultation[]>("/api/circulation/room-consultations", {
      headers: getAuthHeaders(),
    }),

  deleteRoomConsultation: (id: number) =>
    requestJson<void>(`/api/circulation/room-consultations/${id}`, {
      method: "DELETE",
      headers: getAuthHeaders(),
    }),
  createAudiovisual: (payload: SaveAudiovisualPayload) =>
    requestJson<AudiovisualResource>("/api/catalog/audiovisuals", {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify(payload),
    }),

  updateAudiovisual: (id: number, payload: SaveAudiovisualPayload) =>
    requestJson<AudiovisualResource>(`/api/catalog/audiovisuals/${id}`, {
      method: "PUT",
      headers: getAuthHeaders(),
      body: JSON.stringify(payload),
    }),
  getReportsOverview: (period: ReportPeriod, schoolCode?: string) => {
    const params = new URLSearchParams({ period });
    if (schoolCode) params.set("school", schoolCode);
    return requestJson<ReportsOverview>(
      `/api/reports/overview?${params.toString()}`,
      { headers: getAuthHeaders() }
    );
  },
  searchInterlibraryAvailability: (q: string, excludeSchoolId?: number) => {
    const params = new URLSearchParams({ q });
    if (excludeSchoolId != null) {
      params.set("excludeSchoolId", String(excludeSchoolId));
    }
    return requestJson<PartnerAvailabilityItem[]>(
      `/api/interlibrary/availability?${params.toString()}`,
      { headers: getAuthHeaders() }
    );
  },

  listInterlibraryLoans: (direction: "ALL" | "INCOMING" | "OUTGOING" = "ALL") =>
    requestJson<IllLoanRecord[]>(
      `/api/interlibrary/loans?direction=${encodeURIComponent(direction)}`,
      { headers: getAuthHeaders() }
    ),

  createInterlibraryRequest: (payload: CreateIllPayload) =>
    requestJson<IllLoanRecord>("/api/interlibrary/loans", {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify(payload),
    }),

  approveInterlibraryLoan: (id: number, payload?: ApproveIllPayload) =>
    requestJson<IllLoanRecord>(`/api/interlibrary/loans/${id}/approve`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify(payload ?? {}),
    }),

  dispatchInterlibraryLoan: (id: number, notes?: string) =>
    requestJson<IllLoanRecord>(`/api/interlibrary/loans/${id}/dispatch`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify({ notes: notes || null }),
    }),

  receiveInterlibraryLoan: (id: number, notes?: string) =>
    requestJson<IllLoanRecord>(`/api/interlibrary/loans/${id}/receive`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify({ notes: notes || null }),
    }),

  returnInterlibraryLoan: (id: number, notes?: string) =>
    requestJson<IllLoanRecord>(`/api/interlibrary/loans/${id}/return`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify({ notes: notes || null }),
    }),

  completeInterlibraryLoan: (id: number, notes?: string) =>
    requestJson<IllLoanRecord>(`/api/interlibrary/loans/${id}/complete`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify({ notes: notes || null }),
    }),

  rejectInterlibraryLoan: (id: number, notes?: string) =>
    requestJson<IllLoanRecord>(`/api/interlibrary/loans/${id}/reject`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify({ notes: notes || null }),
    }),

  cancelInterlibraryLoan: (id: number, notes?: string) =>
    requestJson<IllLoanRecord>(`/api/interlibrary/loans/${id}/cancel`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify({ notes: notes || null }),
    }),
};

export interface PatronRecord {
  id: number;
  identificationNumber: string;
  firstName: string;
  firstSurname: string | null;
  secondSurname: string | null;
  fullName: string;
  patronType: "STUDENT" | "TEACHER" | "STAFF" | "PARTNER_LIBRARY";
  gradeSection: string | null;
  phone: string | null;
  email: string | null;
  observations: string | null;
  active: boolean;
}

export interface TechResourceRecord {
  id: number;
  assetTag: string;
  name: string;
  resourceType: string;
  brand: string | null;
  model: string | null;
  serialNumber: string | null;
  status: string;
}

export interface DigitalResourceRecord {
  id: number;
  title: string;
  author: string | null;
  category: string | null;
  resourceUrl: string;
  description: string | null;
}

export interface DigitalLibraryResponse {
  libraryName: string;
  driveFolderId: string | null;
  resources: DigitalResourceRecord[];
}

export interface SchoolOption {
  id: number;
  code: string;
  name: string;
  seqPadding?: number;
  lastInscriptionSeq?: number;
}

export interface AdminSession {
  token: string;
  email: string;
  fullName: string;
  role: "SUPER_ADMIN" | "SCHOOL_ADMIN" | "LIBRARIAN";
  schoolId: number | null;
  schoolCode: string | null;
}

export interface UpdateCopyStatusPayload {
  status: "AVAILABLE" | "LOANED" | "RESERVED" | "LOST" | "DAMAGED" | "ERROR_ENTRY" | "WITHDRAWN";
  unavailableReason?: string;
  unavailableNotes?: string;
  physicalCondition?: "EXCELLENT" | "GOOD" | "FAIR" | "POOR";
  inLibrary?: boolean;
}

export interface AudiovisualResource {
  id: number;
  inscriptionNumber: string;
  itemType: string;
  description: string | null;
  author: string | null;
  publisher: string | null;
  country: string | null;
  publicationYear: string | null;
}

export interface PagedAudiovisualsResponse {
  items: AudiovisualResource[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

function getAuthHeaders(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.sessionStorage.getItem("bibliomesh_admin_session");
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Partial<AdminSession>;
    return parsed.token ? { Authorization: `Bearer ${parsed.token}` } : {};
  } catch {
    return {};
  }
  
}

export interface AdminUserRecord {
  id: number;
  email: string;
  fullName: string;
  role: "SUPER_ADMIN" | "SCHOOL_ADMIN" | "LIBRARIAN";
  schoolId: number | null;
  active: boolean;
  createdAt: string;
}

export interface CreateAdminUserPayload {
  email: string;
  password: string;
  fullName: string;
  role: "SUPER_ADMIN" | "SCHOOL_ADMIN" | "LIBRARIAN";
  schoolId?: number | null;
}

export interface CreateSupportIssuePayload {
  category: "BUG" | "QUESTION" | "ENHANCEMENT";
  title: string;
  description: string;
  contact?: string;
  schoolCode?: string;
  currentTab?: string;
  userRole?: string;
  website?: string;
}

export interface SupportIssueResponse {
  issueNumber: number;
  issueUrl: string;
}

export interface UpdateTitlePayload {
  isbn?: string;
  title: string;
  author?: string;
  publisher?: string;
  publicationYear?: string;
  deweyCode?: string;
  cutterCode?: string;
  coverUrl?: string;
  synopsis?: string;
}

export interface RoomConsultation {
  id: number;
  movementCode: string;
  inscriptionNumber: string;
  title: string;
  consultedAt: string;
}

export interface SaveAudiovisualPayload {
  inscriptionNumber: string;
  itemType: string;
  description?: string;
  author?: string;
  publisher?: string;
  country?: string;
  publicationYear?: string;
  schoolCode?: string;
}

export type ReportPeriod = "DAY" | "WEEK" | "MONTH" | "YEAR";

export interface ReportPeriodPoint {
  label: string;
  loanCount: number;
}

export interface TopBookEntry {
  titleId: number;
  title: string;
  author?: string;
  loanCount: number;
  consultationCount: number;
  totalRequests: number;
}

export interface TopPatronEntry {
  patronId: number;
  identificationNumber: string;
  fullName: string;
  gradeSection?: string;
  patronType: string;
  loanCount: number;
}

export interface OverdueLoanEntry {
  loanId: number;
  loanCode: string;
  itemCode: string;
  itemTitle: string;
  patronName: string;
  patronIdentification: string;
  gradeSection?: string;
  phone?: string;
  email?: string;
  dueDate: string;
  daysOverdue: number;
}

export interface ReportsOverview {
  period: ReportPeriod;
  totalLoansInPeriod: number;
  overdueCount: number;
  loansByPeriod: ReportPeriodPoint[];
  topBooks: TopBookEntry[];
  topPatrons: TopPatronEntry[];
  overdueLoans: OverdueLoanEntry[];
}

export type IllStatus =
  | "REQUESTED"
  | "APPROVED"
  | "LOANED_INTERLIBRARY"
  | "RECEIVED"
  | "RETURNED_TO_ORIGIN"
  | "COMPLETED"
  | "REJECTED"
  | "CANCELLED";

export interface PartnerAvailabilityItem {
  lendingSchoolId: number;
  lendingSchoolCode: string;
  lendingSchoolName: string;
  titleId: number;
  isbn: string | null;
  title: string;
  author: string | null;
  publisher: string | null;
  publicationYear: string | null;
  deweyCode: string | null;
  coverUrl: string | null;
  availableCopies: number;
  totalCopies: number;
}

export interface CreateIllPayload {
  lendingSchoolId: number;
  titleId: number;
  desiredDueDate?: string | null;
  notes?: string | null;
  requestingSchoolId?: number | null;
}

export interface ApproveIllPayload {
  copyId?: number | null;
  dueDate?: string | null;
  notes?: string | null;
}

export interface IllLoanRecord {
  id: number;
  requestCode: string;
  direction: "OUTGOING" | "INCOMING" | "ADMIN";
  requestingSchoolId: number;
  requestingSchoolCode: string;
  requestingSchoolName: string;
  lendingSchoolId: number;
  lendingSchoolCode: string;
  lendingSchoolName: string;
  titleId: number;
  title: string;
  author: string | null;
  isbn: string | null;
  copyId: number | null;
  copyInscriptionNumber: string | null;
  status: IllStatus;
  requestedByEmail: string;
  approvedByEmail: string | null;
  dueDate: string | null;
  requestNotes: string | null;
  responseNotes: string | null;
  requestedAt: string;
  approvedAt: string | null;
  dispatchedAt: string | null;
  receivedAt: string | null;
  returnedAt: string | null;
  completedAt: string | null;
}