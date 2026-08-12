import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { Appointment } from '../appointment/appointment.entity';
import { PatientProfile } from '../patient/patient-profile.entity';
import { Notification } from './notification.entity';
import { NotificationType } from './notification-type.enum';

@Injectable()
export class NotificationService {
  constructor(
    @InjectRepository(Notification)
    private readonly notificationRepository: Repository<Notification>,
    @InjectRepository(PatientProfile)
    private readonly patientProfileRepository: Repository<PatientProfile>,
  ) {}

  async createAppointmentNotification(
    input: {
      appointment: Appointment;
      type: NotificationType;
      title: string;
      message: string;
      eventKey: string;
    },
    entityManager?: EntityManager,
  ) {
    const notificationRepository =
      entityManager?.getRepository(Notification) ?? this.notificationRepository;

    const existingNotification = await notificationRepository.findOne({
      where: {
        eventKey: input.eventKey,
      },
    });

    if (existingNotification) {
      return existingNotification;
    }

    const notification = notificationRepository.create({
      patient: input.appointment.patient,
      appointment: input.appointment,
      type: input.type,
      title: input.title,
      message: input.message,
      eventKey: input.eventKey,
    });

    return notificationRepository.save(notification);
  }

  async getPatientNotifications(userId: string) {
    const patient = await this.findPatientByUserId(userId);

    return this.notificationRepository.find({
      where: { patient: { id: patient.id } },
      relations: { appointment: true, patient: true },
      order: { createdAt: 'DESC' },
    });
  }

  async markNotificationAsRead(userId: string, notificationId: string) {
    const patient = await this.findPatientByUserId(userId);
    const notification = await this.findOwnedNotification(
      patient.id,
      notificationId,
    );

    if (!notification.isRead) {
      notification.isRead = true;
      await this.notificationRepository.save(notification);
    }

    return notification;
  }

  async markAllNotificationsAsRead(userId: string) {
    const patient = await this.findPatientByUserId(userId);

    const result = await this.notificationRepository
      .createQueryBuilder()
      .update(Notification)
      .set({ isRead: true })
      .where('"patientId" = :patientId', { patientId: patient.id })
      .andWhere('"isRead" = false')
      .execute();

    return {
      updatedCount: result.affected ?? 0,
    };
  }

  async deleteNotification(userId: string, notificationId: string) {
    const patient = await this.findPatientByUserId(userId);
    const notification = await this.findOwnedNotification(
      patient.id,
      notificationId,
    );

    await this.notificationRepository.remove(notification);
  }

  private async findPatientByUserId(userId: string) {
    const patient = await this.patientProfileRepository.findOne({
      where: { user: { id: userId } },
      relations: { user: true },
    });

    if (!patient) {
      throw new NotFoundException('Patient profile not found');
    }

    return patient;
  }

  private async findOwnedNotification(
    patientId: string,
    notificationId: string,
  ) {
    const notification = await this.notificationRepository.findOne({
      where: {
        id: notificationId,
        patient: { id: patientId },
      },
      relations: { appointment: true, patient: true },
    });

    if (!notification) {
      throw new NotFoundException('Notification not found');
    }

    return notification;
  }
}
