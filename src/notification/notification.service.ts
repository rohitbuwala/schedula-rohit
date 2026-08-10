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
    },
    entityManager?: EntityManager,
  ) {
    const notificationRepository =
      entityManager?.getRepository(Notification) ?? this.notificationRepository;

    const existingNotification = await notificationRepository.findOne({
      where: {
        appointment: { id: input.appointment.id },
        type: input.type,
      },
      relations: { appointment: true },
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
    });

    return notificationRepository.save(notification);
  }

  async getPatientNotifications(userId: string) {
    const patient = await this.patientProfileRepository.findOne({
      where: { user: { id: userId } },
      relations: { user: true },
    });

    if (!patient) {
      throw new NotFoundException('Patient profile not found');
    }

    return this.notificationRepository.find({
      where: { patient: { id: patient.id } },
      relations: { appointment: true, patient: true },
      order: { createdAt: 'DESC' },
    });
  }
}
