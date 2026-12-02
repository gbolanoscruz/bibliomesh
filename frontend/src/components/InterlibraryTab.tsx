"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  biblioApi,
  IllLoanRecord,
  PartnerAvailabilityItem,
  SchoolOption,
} from "@/lib/api";
import { AdminSession } from "@/lib/session";
import { DirectionFilter } from "./interlibrary/interlibraryMeta";
import { PartnerAvailabilitySection } from "./interlibrary/PartnerAvailabilitySection";
import { IllLoansList } from "./interlibrary/IllLoansList";
import { CreateIllRequestModal } from "./interlibrary/CreateIllRequestModal";
import {
  IllActionModal,
  PendingIllAction,
} from "./interlibrary/IllActionModal";

interface InterlibraryTabProps {
  readonly adminSession: AdminSession | null;
  readonly schools: readonly SchoolOption[];
  readonly selectedSchoolCode: string;
  readonly onBanner: (banner: { type: "ok" | "err"; msg: string } | null) => void;
}

export function InterlibraryTab({
  adminSession,
  schools,
  selectedSchoolCode,
  onBanner,
}: InterlibraryTabProps) {
  const isSuperAdmin = adminSession?.role === "SUPER_ADMIN";

  const activeSchoolId = useMemo(() => {
    if (!isSuperAdmin && adminSession?.schoolId) {
      return adminSession.schoolId;
    }
    const matched = schools.find(
      (s) => s.code.toUpperCase() === selectedSchoolCode.toUpperCase()
    );
    return matched?.id ?? schools[0]?.id ?? null;
  }, [isSuperAdmin, adminSession?.schoolId, schools, selectedSchoolCode]);

  const [superAdminSchoolId, setSuperAdminSchoolId] = useState("");
  useEffect(() => {
    if (isSuperAdmin && activeSchoolId && !superAdminSchoolId) {
      setSuperAdminSchoolId(String(activeSchoolId));
    }
  }, [isSuperAdmin, activeSchoolId, superAdminSchoolId]);

  const effectiveRequestingSchoolId = isSuperAdmin
    ? Number(superAdminSchoolId) || activeSchoolId
    : adminSession?.schoolId ?? null;

  const [direction, setDirection] = useState<DirectionFilter>("ALL");
  const [loans, setLoans] = useState<IllLoanRecord[]>([]);
  const [loadingLoans, setLoadingLoans] = useState(false);

  const [requestTarget, setRequestTarget] =
    useState<PartnerAvailabilityItem | null>(null);
  const [pendingAction, setPendingAction] =
    useState<PendingIllAction | null>(null);

  const loadLoans = useCallback(
    async (dir: DirectionFilter = direction) => {
      setLoadingLoans(true);
      try {
        const list = await biblioApi.listInterlibraryLoans(dir);
        setLoans(list);
      } catch (err) {
        onBanner({
          type: "err",
          msg:
            err instanceof Error
              ? err.message
              : "No se pudo cargar la bandeja interbibliotecaria",
        });
      } finally {
        setLoadingLoans(false);
      }
    },
    [direction, onBanner]
  );

  useEffect(() => {
    void loadLoans(direction);
  }, [direction, loadLoans]);

  return (
    <div className="space-y-6">
      <PartnerAvailabilitySection
        isSuperAdmin={isSuperAdmin}
        schools={schools}
        superAdminSchoolId={superAdminSchoolId}
        effectiveRequestingSchoolId={effectiveRequestingSchoolId}
        onSuperAdminSchoolIdChange={setSuperAdminSchoolId}
        onRequestLoan={setRequestTarget}
        onBanner={onBanner}
      />

      <IllLoansList
        loans={loans}
        direction={direction}
        loading={loadingLoans}
        isSuperAdmin={isSuperAdmin}
        adminSchoolId={adminSession?.schoolId ?? null}
        onDirectionChange={setDirection}
        onRefresh={() => {
          void loadLoans(direction);
        }}
        onSelectAction={(loan, action) => setPendingAction({ loan, action })}
      />

      <CreateIllRequestModal
        target={requestTarget}
        isSuperAdmin={isSuperAdmin}
        requestingSchoolId={effectiveRequestingSchoolId}
        onClose={() => setRequestTarget(null)}
        onCreated={() => loadLoans(direction)}
        onBanner={onBanner}
      />

      <IllActionModal
        pendingAction={pendingAction}
        onClose={() => setPendingAction(null)}
        onCompleted={() => loadLoans(direction)}
        onBanner={onBanner}
      />
    </div>
  );
}