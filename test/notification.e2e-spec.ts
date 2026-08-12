import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { Appointment } from '../src/appointment/appointment.entity';
import { NotificationType } from '../src/notification/notification-type.enum';
import { NotificationService } from '../src/notification/notification.service';
import { User } from '../src/users/user.entity';
import { UserRole } from '../src/users/user-role.enum';

describe('Notification flows (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let notificationService: NotificationService;
  const password = 'Password123';
  const emailSuffix = Date.now().toString();
  const emails = [
    `doctor-${emailSuffix}@example.com`,
    `patient-one-${emailSuffix}@example.com`,
    `patient-two-${emailSuffix}@example.com`,
  ];

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();

    dataSource = app.get(DataSource);
    notificationService = app.get(NotificationService);
  });

  afterAll(async () => {
    await dataSource
      .createQueryBuilder()
      .delete()
      .from(User)
      .where('email IN (:...emails)', { emails })
      .execute();

    await app.close();
  });

  it('handles notification APIs and appointment notification workflows', async () => {
    const doctorAuth = await signupAndLogin(
      'Doctor Demo',
      emails[0],
      UserRole.DOCTOR,
    );
    const patientOneAuth = await signupAndLogin(
      'Patient One',
      emails[1],
      UserRole.PATIENT,
    );
    const patientTwoAuth = await signupAndLogin(
      'Patient Two',
      emails[2],
      UserRole.PATIENT,
    );

    const doctorProfileResponse = await request(app.getHttpServer())
      .post('/doctor/profile')
      .set('Authorization', `Bearer ${doctorAuth.token}`)
      .send({
        specialization: 'Cardiology',
        qualification: 'MD',
        experienceYears: 10,
        consultationFee: 500,
        schedulingType: 'WAVE',
        maxPatientCapacity: 2,
        slotDurationMinutes: 30,
        bufferTimeMinutes: 0,
        clinicAddress: 'City Clinic',
      })
      .expect(201);
    const doctorProfileId = doctorProfileResponse.body.id as string;

    await createPatientProfile(patientOneAuth.token, '9999999991');
    await createPatientProfile(patientTwoAuth.token, '9999999992');

    await createCustomAvailability(doctorAuth.token, '2026-08-20', '09:00', '10:00');
    await createCustomAvailability(doctorAuth.token, '2026-08-20', '10:00', '11:00');
    await createCustomAvailability(doctorAuth.token, '2026-08-20', '11:00', '12:00');

    const bookedAppointmentResponse = await request(app.getHttpServer())
      .post('/appointments')
      .set('Authorization', `Bearer ${patientOneAuth.token}`)
      .send({
        doctorId: doctorProfileId,
        date: '2026-08-20',
        startTime: '09:00',
        endTime: '10:00',
      })
      .expect(201);

    expect(bookedAppointmentResponse.body.tokenNumber).toBe(1);
    const appointmentId = bookedAppointmentResponse.body.id as string;

    await request(app.getHttpServer())
      .post('/appointments')
      .set('Authorization', `Bearer ${patientTwoAuth.token}`)
      .send({
        doctorId: doctorProfileId,
        date: '2026-08-20',
        startTime: '09:00',
        endTime: '10:00',
      })
      .expect(201);

    await request(app.getHttpServer())
      .post('/appointments')
      .set('Authorization', `Bearer ${patientTwoAuth.token}`)
      .send({
        doctorId: doctorProfileId,
        date: '2026-08-20',
        startTime: '09:00',
        endTime: '10:00',
      })
      .expect(409);

    await request(app.getHttpServer())
      .patch(`/appointment/${appointmentId}/reschedule`)
      .set('Authorization', `Bearer ${patientOneAuth.token}`)
      .send({
        date: '2026-08-20',
        startTime: '10:00',
        endTime: '11:00',
      })
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/appointment/${appointmentId}/reschedule`)
      .set('Authorization', `Bearer ${patientOneAuth.token}`)
      .send({
        date: '2026-08-20',
        startTime: '11:00',
        endTime: '12:00',
      })
      .expect(200);

    const notificationsBeforeRetry = await request(app.getHttpServer())
      .get('/notifications/my')
      .set('Authorization', `Bearer ${patientOneAuth.token}`)
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/appointment/${appointmentId}/reschedule`)
      .set('Authorization', `Bearer ${patientOneAuth.token}`)
      .send({
        date: '2026-08-20',
        startTime: '11:00',
        endTime: '12:00',
      })
      .expect(409);

    const notificationsAfterRetry = await request(app.getHttpServer())
      .get('/notifications/my')
      .set('Authorization', `Bearer ${patientOneAuth.token}`)
      .expect(200);

    expect(notificationsAfterRetry.body).toHaveLength(
      notificationsBeforeRetry.body.length,
    );

    await request(app.getHttpServer())
      .patch(`/appointment/${appointmentId}/cancel`)
      .set('Authorization', `Bearer ${patientOneAuth.token}`)
      .expect(200);

    const patientOneNotificationsResponse = await request(app.getHttpServer())
      .get('/notifications/my')
      .set('Authorization', `Bearer ${patientOneAuth.token}`)
      .expect(200);

    const patientOneNotifications = patientOneNotificationsResponse.body as Array<{
      id: string;
      type: string;
      isRead: boolean;
      createdAt: string;
    }>;

    expect(patientOneNotifications.map((notification) => notification.type)).toEqual([
      NotificationType.APPOINTMENT_CANCELLED,
      NotificationType.APPOINTMENT_RESCHEDULED,
      NotificationType.APPOINTMENT_RESCHEDULED,
      NotificationType.APPOINTMENT_BOOKED,
    ]);

    const notificationTimes = patientOneNotifications.map((notification) =>
      new Date(notification.createdAt).getTime(),
    );
    expect(
      notificationTimes.every(
        (value, index, list) => index === 0 || list[index - 1] >= value,
      ),
    ).toBe(true);

    const patientTwoNotificationsResponse = await request(app.getHttpServer())
      .get('/notifications/my')
      .set('Authorization', `Bearer ${patientTwoAuth.token}`)
      .expect(200);

    expect(patientTwoNotificationsResponse.body).toHaveLength(1);
    expect(patientTwoNotificationsResponse.body[0].type).toBe(
      NotificationType.APPOINTMENT_BOOKED,
    );

    await request(app.getHttpServer()).get('/notifications/my').expect(401);

    const readTargetId = patientOneNotifications[0].id;

    const markedNotificationResponse = await request(app.getHttpServer())
      .patch(`/notifications/${readTargetId}/read`)
      .set('Authorization', `Bearer ${patientOneAuth.token}`)
      .expect(200);

    expect(markedNotificationResponse.body.isRead).toBe(true);

    await request(app.getHttpServer())
      .patch(`/notifications/${readTargetId}/read`)
      .set('Authorization', `Bearer ${patientTwoAuth.token}`)
      .expect(404);

    const markAllResponse = await request(app.getHttpServer())
      .patch('/notifications/read-all')
      .set('Authorization', `Bearer ${patientOneAuth.token}`)
      .expect(200);

    expect(markAllResponse.body.updatedCount).toBeGreaterThanOrEqual(0);

    const afterMarkAllResponse = await request(app.getHttpServer())
      .get('/notifications/my')
      .set('Authorization', `Bearer ${patientOneAuth.token}`)
      .expect(200);

    const notificationsAfterMarkAll = afterMarkAllResponse.body as Array<{
      id: string;
      isRead: boolean;
    }>;
    expect(
      notificationsAfterMarkAll.every((notification) => notification.isRead),
    ).toBe(true);

    const deleteTargetId =
      notificationsAfterMarkAll[notificationsAfterMarkAll.length - 1].id;

    await request(app.getHttpServer())
      .delete(`/notifications/${deleteTargetId}`)
      .set('Authorization', `Bearer ${patientTwoAuth.token}`)
      .expect(404);

    await request(app.getHttpServer())
      .delete(`/notifications/${deleteTargetId}`)
      .set('Authorization', `Bearer ${patientOneAuth.token}`)
      .expect(204);

    const afterDeleteResponse = await request(app.getHttpServer())
      .get('/notifications/my')
      .set('Authorization', `Bearer ${patientOneAuth.token}`)
      .expect(200);

    const notificationsAfterDelete = afterDeleteResponse.body as Array<{
      id: string;
      type: string;
    }>;
    expect(
      notificationsAfterDelete.some(
        (notification) => notification.id === deleteTargetId,
      ),
    ).toBe(false);

    const appointmentEntity = await dataSource.getRepository(Appointment).findOneOrFail({
      where: { id: appointmentId },
      relations: { doctor: true, patient: true },
    });

    await notificationService.createAppointmentNotification({
      appointment: appointmentEntity,
      type: NotificationType.APPOINTMENT_CANCELLED,
      title: 'Appointment cancelled',
      message: 'Duplicate retry check',
      eventKey: `cancelled:${appointmentEntity.id}`,
    });
    await notificationService.createAppointmentNotification({
      appointment: appointmentEntity,
      type: NotificationType.APPOINTMENT_CANCELLED,
      title: 'Appointment cancelled',
      message: 'Duplicate retry check',
      eventKey: `cancelled:${appointmentEntity.id}`,
    });

    const duplicateRetryResponse = await request(app.getHttpServer())
      .get('/notifications/my')
      .set('Authorization', `Bearer ${patientOneAuth.token}`)
      .expect(200);

    const cancelledNotifications = (duplicateRetryResponse.body as Array<{
      type: string;
    }>).filter(
      (notification) =>
        notification.type === NotificationType.APPOINTMENT_CANCELLED,
    );

    expect(cancelledNotifications).toHaveLength(1);
  });

  async function signupAndLogin(name: string, email: string, role: UserRole) {
    await request(app.getHttpServer()).post('/auth/signup').send({
      name,
      email,
      password,
      role,
    });

    const loginResponse = await request(app.getHttpServer())
      .post('/auth/login')
      .send({
        email,
        password,
      })
      .expect(201);

    return {
      token: loginResponse.body.access_token as string,
      userId: loginResponse.body.user.id as string,
    };
  }

  async function createPatientProfile(token: string, phone: string) {
    await request(app.getHttpServer())
      .post('/patient/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({
        age: 30,
        gender: 'Other',
        phone,
        address: 'Test Address',
      })
      .expect(201);
  }

  async function createCustomAvailability(
    token: string,
    date: string,
    startTime: string,
    endTime: string,
  ) {
    await request(app.getHttpServer())
      .post('/doctor/availability/override')
      .set('Authorization', `Bearer ${token}`)
      .send({
        date,
        startTime,
        endTime,
      })
      .expect(201);
  }
});
