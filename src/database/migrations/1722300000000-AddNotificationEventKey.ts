import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddNotificationEventKey1722300000000
  implements MigrationInterface
{
  name = 'AddNotificationEventKey1722300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "eventKey" character varying`,
    );
    await queryRunner.query(
      `UPDATE "notifications" AS "notification"
      SET "eventKey" = CASE
        WHEN "notification"."type" = 'APPOINTMENT_BOOKED'
          THEN 'booked:' || "notification"."appointmentId"::text
        WHEN "notification"."type" = 'APPOINTMENT_CANCELLED'
          THEN 'cancelled:' || "notification"."appointmentId"::text
        WHEN "notification"."type" = 'APPOINTMENT_RESCHEDULED'
          THEN 'rescheduled:' || "notification"."appointmentId"::text || ':' || TO_CHAR("appointment"."date", 'YYYY-MM-DD') || ':' || TO_CHAR("appointment"."startTime", 'HH24:MI:SS') || ':' || TO_CHAR("appointment"."endTime", 'HH24:MI:SS')
        ELSE "notification"."appointmentId"::text
      END
      FROM "appointments" AS "appointment"
      WHERE "appointment"."id" = "notification"."appointmentId"
        AND "notification"."eventKey" IS NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "notifications" ALTER COLUMN "eventKey" SET NOT NULL`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "public"."IDX_notifications_appointment_type"`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_notifications_event_key" ON "notifications" ("eventKey")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "public"."IDX_notifications_event_key"`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_notifications_appointment_type" ON "notifications" ("appointmentId", "type")`,
    );
    await queryRunner.query(
      `ALTER TABLE "notifications" DROP COLUMN IF EXISTS "eventKey"`,
    );
  }
}
