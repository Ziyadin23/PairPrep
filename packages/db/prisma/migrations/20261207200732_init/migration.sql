-- CreateEnum
CREATE TYPE "RunKind" AS ENUM ('RUN', 'TEST');

-- CreateEnum
CREATE TYPE "RunStatus" AS ENUM ('OK', 'RUNTIME_ERROR', 'COMPILE_ERROR', 'TIMEOUT', 'OUTPUT_LIMIT', 'MEMORY_LIMIT', 'REJECTED', 'INTERNAL_ERROR');

-- CreateTable
CREATE TABLE "rooms" (
    "id" VARCHAR(32) NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "host_key_hash" CHAR(64) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_active_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rooms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "doc_updates" (
    "id" BIGSERIAL NOT NULL,
    "room_id" VARCHAR(32) NOT NULL,
    "data" BYTEA NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "doc_updates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "doc_snapshots" (
    "id" BIGSERIAL NOT NULL,
    "room_id" VARCHAR(32) NOT NULL,
    "up_to_id" BIGINT NOT NULL,
    "data" BYTEA NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "doc_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "code_runs" (
    "id" UUID NOT NULL,
    "room_id" VARCHAR(32) NOT NULL,
    "participant_id" VARCHAR(32) NOT NULL,
    "language" VARCHAR(20) NOT NULL,
    "kind" "RunKind" NOT NULL,
    "status" "RunStatus" NOT NULL,
    "exit_code" INTEGER,
    "duration_ms" INTEGER,
    "passed" INTEGER,
    "total" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "code_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "host_notes" (
    "room_id" VARCHAR(32) NOT NULL,
    "content" TEXT NOT NULL DEFAULT '',
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "host_notes_pkey" PRIMARY KEY ("room_id")
);

-- CreateTable
CREATE TABLE "daily_metrics" (
    "day" DATE NOT NULL,
    "metric" VARCHAR(32) NOT NULL,
    "value" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "daily_metrics_pkey" PRIMARY KEY ("day","metric")
);

-- CreateIndex
CREATE INDEX "doc_updates_room_id_id_idx" ON "doc_updates"("room_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "doc_snapshots_room_id_up_to_id_key" ON "doc_snapshots"("room_id", "up_to_id");

-- CreateIndex
CREATE INDEX "code_runs_room_id_created_at_idx" ON "code_runs"("room_id", "created_at");

-- AddForeignKey
ALTER TABLE "doc_updates" ADD CONSTRAINT "doc_updates_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "doc_snapshots" ADD CONSTRAINT "doc_snapshots_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "code_runs" ADD CONSTRAINT "code_runs_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "host_notes" ADD CONSTRAINT "host_notes_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE;
