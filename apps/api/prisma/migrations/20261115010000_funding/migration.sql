-- CreateTable
CREATE TABLE "FundingRun" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "projectId" TEXT NOT NULL,
    "activeProjectId" TEXT,
    "idempotencyKey" TEXT,
    "status" TEXT NOT NULL DEFAULT 'QUEUED',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "leaseToken" TEXT,
    "leaseUntil" DATETIME,
    "input" JSONB NOT NULL,
    "engineRunId" TEXT,
    "errorCode" TEXT,
    "diagnostics" JSONB,
    "availableAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "startedAt" DATETIME,
    "completedAt" DATETIME,
    CONSTRAINT "FundingRun_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "FilmProject" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "FundingProgram" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "programKey" TEXT NOT NULL,
    "sourceRegistryId" TEXT NOT NULL,
    "demo" BOOLEAN NOT NULL
);

-- CreateTable
CREATE TABLE "FundingCall" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "programId" TEXT NOT NULL,
    "cycleKey" TEXT NOT NULL,
    "cycle" TEXT,
    CONSTRAINT "FundingCall_programId_fkey" FOREIGN KEY ("programId") REFERENCES "FundingProgram" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "FundingDocument" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "runId" TEXT NOT NULL,
    "programKey" TEXT,
    "sourceUrl" TEXT,
    "sha256" TEXT,
    "retrievedAt" DATETIME,
    "cycle" TEXT,
    "edition" TEXT,
    "applicability" TEXT NOT NULL,
    "snapshot" JSONB NOT NULL,
    CONSTRAINT "FundingDocument_runId_fkey" FOREIGN KEY ("runId") REFERENCES "FundingRun" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "FundingEvaluation" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "runId" TEXT NOT NULL,
    "callId" TEXT NOT NULL,
    "eligibility" TEXT NOT NULL,
    "callStatus" TEXT NOT NULL,
    "score" INTEGER,
    "rulesVersion" TEXT NOT NULL,
    "evaluatedAt" DATETIME NOT NULL,
    "snapshot" JSONB NOT NULL,
    CONSTRAINT "FundingEvaluation_runId_fkey" FOREIGN KEY ("runId") REFERENCES "FundingRun" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "FundingEvaluation_callId_fkey" FOREIGN KEY ("callId") REFERENCES "FundingCall" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "FundingRun_activeProjectId_key" ON "FundingRun"("activeProjectId");

-- CreateIndex
CREATE INDEX "FundingRun_status_createdAt_idx" ON "FundingRun"("status", "createdAt");

-- CreateIndex
CREATE INDEX "FundingRun_status_leaseUntil_idx" ON "FundingRun"("status", "leaseUntil");

-- CreateIndex
CREATE UNIQUE INDEX "FundingRun_projectId_idempotencyKey_key" ON "FundingRun"("projectId", "idempotencyKey");

-- CreateIndex
CREATE UNIQUE INDEX "FundingProgram_programKey_demo_key" ON "FundingProgram"("programKey", "demo");

-- CreateIndex
CREATE UNIQUE INDEX "FundingCall_programId_cycleKey_key" ON "FundingCall"("programId", "cycleKey");

-- CreateIndex
CREATE INDEX "FundingDocument_runId_programKey_idx" ON "FundingDocument"("runId", "programKey");

-- CreateIndex
CREATE INDEX "FundingEvaluation_callId_evaluatedAt_idx" ON "FundingEvaluation"("callId", "evaluatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "FundingEvaluation_runId_callId_key" ON "FundingEvaluation"("runId", "callId");
