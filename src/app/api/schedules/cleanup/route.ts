import { handleSchedule } from '@vercel/schedules';
import { ensureEmsSchema, getEmsSql } from '@/lib/ems-db';
import { deletePrivateBlob } from '@/lib/storage';

/**
 * Daily automated retention policy (Vercel Schedules, private schedule/v1beta function).
 * Deletes student-uploaded practical exam files older than 180 days (6 months)
 * while permanently preserving marks, student details, and admin remarks.
 */
export const POST = handleSchedule(async (metadata) => {
  await ensureEmsSchema();
  const sql = getEmsSql();

  // Idempotency check using executionId
  const alreadyRan = await sql`
    SELECT execution_id FROM ncit_schedule_runs WHERE execution_id = ${metadata.executionId}
  `;
  if (alreadyRan.length > 0) {
    console.log(`[cleanup] Skipping duplicate execution ${metadata.executionId}`);
    return;
  }

  const expired = await sql`
    SELECT id, file_pathname
    FROM ncit_practical_submissions
    WHERE file_pathname IS NOT NULL
      AND uploaded_at < NOW() - INTERVAL '180 days'
  `;

  let deletedCount = 0;
  const now = new Date().toISOString();
  for (const row of expired) {
    await deletePrivateBlob(String(row.file_pathname));
    await sql`
      UPDATE ncit_practical_submissions
      SET file_pathname = NULL, file_purged_at = ${now}
      WHERE id = ${String(row.id)}
    `;
    deletedCount++;
  }

  await sql`
    INSERT INTO ncit_schedule_runs (execution_id, schedule_name, deleted_count, ran_at)
    VALUES (${metadata.executionId}, ${metadata.name}, ${deletedCount}, ${now})
    ON CONFLICT (execution_id) DO NOTHING
  `;

  console.log(
    `[cleanup] ${metadata.name} (${metadata.executionId}) purged ${deletedCount} expired practical file(s).`
  );
});
