CREATE TABLE "TeamSettings" ("id" TEXT NOT NULL PRIMARY KEY);
CREATE TABLE "TeamUser" (
  "id" TEXT NOT NULL PRIMARY KEY, "email" TEXT NOT NULL, "name" TEXT NOT NULL, "secretHash" TEXT NOT NULL
);
CREATE TABLE "TeamSession" (
  "tokenHash" TEXT NOT NULL PRIMARY KEY, "userId" TEXT NOT NULL, "expiresAt" DATETIME NOT NULL, "lastUsedAt" DATETIME NOT NULL,
  CONSTRAINT "TeamSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "TeamUser" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE TABLE "TeamProject" (
  "id" TEXT NOT NULL PRIMARY KEY, "title" TEXT NOT NULL, "notes" TEXT NOT NULL, "revision" INTEGER NOT NULL DEFAULT 0,
  "updatedAt" DATETIME NOT NULL
);
CREATE TABLE "TeamMembership" (
  "projectId" TEXT NOT NULL, "userId" TEXT NOT NULL, "role" TEXT NOT NULL,
  PRIMARY KEY ("projectId", "userId"),
  CONSTRAINT "TeamMembership_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "TeamProject" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "TeamMembership_userId_fkey" FOREIGN KEY ("userId") REFERENCES "TeamUser" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE TABLE "TeamInvitation" (
  "id" TEXT NOT NULL PRIMARY KEY, "projectId" TEXT NOT NULL, "email" TEXT NOT NULL, "role" TEXT NOT NULL, "codeHash" TEXT NOT NULL,
  "expiresAt" DATETIME NOT NULL, "acceptedAt" DATETIME,
  CONSTRAINT "TeamInvitation_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "TeamProject" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "TeamUser_email_key" ON "TeamUser"("email");
CREATE INDEX "TeamSession_userId_idx" ON "TeamSession"("userId");
CREATE INDEX "TeamMembership_userId_idx" ON "TeamMembership"("userId");
CREATE UNIQUE INDEX "TeamInvitation_codeHash_key" ON "TeamInvitation"("codeHash");
CREATE UNIQUE INDEX "TeamInvitation_projectId_email_key" ON "TeamInvitation"("projectId", "email");

