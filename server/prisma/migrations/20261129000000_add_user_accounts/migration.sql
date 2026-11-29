-- CreateTable
CREATE TABLE "projektbox"."UserAccount" (
    "id" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "emailVerified" BOOLEAN NOT NULL DEFAULT false,
    "emailVerifiedAt" TIMESTAMP(3),
    "role" TEXT NOT NULL DEFAULT 'player',
    "privacyAcceptedAt" TIMESTAMP(3),
    "failedLoginCount" INTEGER NOT NULL DEFAULT 0,
    "lockedUntil" TIMESTAMP(3),
    "lastLoginAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "projektbox"."AccountToken" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AccountToken_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "UserAccount_playerId_key" ON "projektbox"."UserAccount"("playerId");

-- CreateIndex
CREATE UNIQUE INDEX "UserAccount_email_key" ON "projektbox"."UserAccount"("email");

-- CreateIndex
CREATE INDEX "UserAccount_email_idx" ON "projektbox"."UserAccount"("email");

-- CreateIndex
CREATE UNIQUE INDEX "AccountToken_tokenHash_key" ON "projektbox"."AccountToken"("tokenHash");

-- CreateIndex
CREATE INDEX "AccountToken_accountId_purpose_idx" ON "projektbox"."AccountToken"("accountId", "purpose");

-- CreateIndex
CREATE INDEX "AccountToken_expiresAt_idx" ON "projektbox"."AccountToken"("expiresAt");

-- AddForeignKey
ALTER TABLE "projektbox"."UserAccount" ADD CONSTRAINT "UserAccount_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "projektbox"."Player"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "projektbox"."AccountToken" ADD CONSTRAINT "AccountToken_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "projektbox"."UserAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;
