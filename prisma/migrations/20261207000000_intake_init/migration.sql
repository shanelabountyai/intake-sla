-- intake-sla Phase 2 (PHASE-2-PLAN 2.1, 2.2). The billing tables the template migrations still create are left alone (D-006).

-- CreateTable
CREATE TABLE "DeskProfile" (
    "orgId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "role" TEXT NOT NULL,
    "team" TEXT,
    "allocationBps" INTEGER NOT NULL DEFAULT 10000,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "DeskProfile_pkey" PRIMARY KEY ("orgId","userId")
);

-- CreateTable
CREATE TABLE "TimeOff" (
    "id" UUID NOT NULL,
    "orgId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "fromAt" TEXT NOT NULL,
    "toAt" TEXT NOT NULL,

    CONSTRAINT "TimeOff_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeskConfigVersion" (
    "id" UUID NOT NULL,
    "orgId" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "doc" JSONB NOT NULL,
    "createdById" UUID,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DeskConfigVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Request" (
    "id" UUID NOT NULL,
    "orgId" UUID NOT NULL,
    "requesterId" UUID NOT NULL,
    "submittedAt" TIMESTAMPTZ(6) NOT NULL,
    "configVersions" JSONB NOT NULL,
    "acceptVersions" JSONB,

    CONSTRAINT "Request_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RequestEvent" (
    "id" UUID NOT NULL,
    "orgId" UUID NOT NULL,
    "requestId" UUID NOT NULL,
    "seq" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "at" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "actorRole" TEXT NOT NULL,
    "actorTeam" TEXT,
    "payload" JSONB NOT NULL,
    "code" TEXT NOT NULL,
    "recordedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RequestEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TimeOff_orgId_userId_idx" ON "TimeOff"("orgId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "DeskConfigVersion_orgId_kind_version_key" ON "DeskConfigVersion"("orgId", "kind", "version");

-- CreateIndex
CREATE INDEX "Request_orgId_requesterId_idx" ON "Request"("orgId", "requesterId");

-- CreateIndex
CREATE INDEX "RequestEvent_orgId_idx" ON "RequestEvent"("orgId");

-- CreateIndex
CREATE UNIQUE INDEX "RequestEvent_requestId_seq_key" ON "RequestEvent"("requestId", "seq");

-- AddForeignKey
ALTER TABLE "DeskProfile" ADD CONSTRAINT "DeskProfile_orgId_userId_fkey" FOREIGN KEY ("orgId", "userId") REFERENCES "Membership"("orgId", "userId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimeOff" ADD CONSTRAINT "TimeOff_orgId_userId_fkey" FOREIGN KEY ("orgId", "userId") REFERENCES "DeskProfile"("orgId", "userId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeskConfigVersion" ADD CONSTRAINT "DeskConfigVersion_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Org"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Request" ADD CONSTRAINT "Request_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Org"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RequestEvent" ADD CONSTRAINT "RequestEvent_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "Request"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Every event gets exactly one result code from the closed set (CLAUDE.md rule 5; RESULT_CODES in src/lib/desk/lifecycle.ts).
ALTER TABLE "RequestEvent" ADD CONSTRAINT "RequestEvent_code_check"
  CHECK ("code" IN ('UNKNOWN_EVENT', 'OUT_OF_ORDER', 'TERMINAL_STATE', 'INVALID_TRANSITION', 'NOT_PERMITTED', 'MISSING_FIELD', 'OK'));
ALTER TABLE "RequestEvent" ADD CONSTRAINT "RequestEvent_seq_check" CHECK ("seq" >= 1);

-- The event log and the configuration versions are append-only (CLAUDE.md rule 4, PRD 11). UPDATE is always refused.
-- DELETE is let through only once the org row is gone: the cascade of a deleted org (src/core/tenancy/delete.ts).
-- TRUNCATE is left alone (row triggers do not fire on it), as for AuditEvent, so tests can still empty the tables.
CREATE FUNCTION desk_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' AND NOT EXISTS (SELECT 1 FROM "Org" WHERE id = OLD."orgId") THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION '% is append-only', TG_TABLE_NAME;
END;
$$;

CREATE TRIGGER "RequestEvent_append_only"
  BEFORE UPDATE OR DELETE ON "RequestEvent"
  FOR EACH ROW EXECUTE FUNCTION desk_append_only();

CREATE TRIGGER "DeskConfigVersion_append_only"
  BEFORE UPDATE OR DELETE ON "DeskConfigVersion"
  FOR EACH ROW EXECUTE FUNCTION desk_append_only();
