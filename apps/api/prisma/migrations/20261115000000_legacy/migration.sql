-- CreateTable
CREATE TABLE "FilmProject" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "format" TEXT NOT NULL,
    "stage" TEXT NOT NULL,
    "country" TEXT NOT NULL,
    "languages" JSONB NOT NULL,
    "runtimeMinutes" INTEGER,
    "budgetEur" INTEGER,
    "financedEur" INTEGER,
    "synopsis" TEXT NOT NULL,
    "themes" JSONB NOT NULL,
    "premiereStatus" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Opportunity" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "type" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "organization" TEXT,
    "country" TEXT,
    "deadline" DATETIME,
    "summary" TEXT NOT NULL,
    "tags" JSONB NOT NULL,
    "details" JSONB,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "verifiedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Evidence" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "opportunityId" TEXT NOT NULL,
    "sourceUrl" TEXT NOT NULL,
    "sourceLabel" TEXT NOT NULL,
    "excerpt" TEXT,
    "confidence" REAL NOT NULL,
    "inferred" BOOLEAN NOT NULL DEFAULT false,
    "demo" BOOLEAN NOT NULL DEFAULT false,
    "retrievedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Evidence_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "Opportunity" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Match" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "projectId" TEXT NOT NULL,
    "opportunityId" TEXT NOT NULL,
    "eligible" BOOLEAN NOT NULL,
    "score" INTEGER NOT NULL,
    "reasons" JSONB NOT NULL,
    "warnings" JSONB NOT NULL,
    "rulesVersion" TEXT NOT NULL DEFAULT 'v1',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Match_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "FilmProject" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Match_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "Opportunity" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "FilmProject_stage_idx" ON "FilmProject"("stage");

-- CreateIndex
CREATE INDEX "FilmProject_country_idx" ON "FilmProject"("country");

-- CreateIndex
CREATE INDEX "Opportunity_type_idx" ON "Opportunity"("type");

-- CreateIndex
CREATE INDEX "Opportunity_deadline_idx" ON "Opportunity"("deadline");

-- CreateIndex
CREATE INDEX "Opportunity_status_idx" ON "Opportunity"("status");

-- CreateIndex
CREATE INDEX "Evidence_opportunityId_idx" ON "Evidence"("opportunityId");

-- CreateIndex
CREATE INDEX "Match_projectId_score_idx" ON "Match"("projectId", "score");

-- CreateIndex
CREATE INDEX "Match_opportunityId_idx" ON "Match"("opportunityId");

-- CreateIndex
CREATE UNIQUE INDEX "Match_projectId_opportunityId_key" ON "Match"("projectId", "opportunityId");
