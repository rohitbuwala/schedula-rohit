import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Appointment } from '../appointment/appointment.entity';
import { PatientProfile } from '../patient/patient-profile.entity';
import { NotificationType } from './notification-type.enum';

@Entity({ name: 'notifications' })
@Index('IDX_notifications_event_key', ['eventKey'], {
  unique: true,
})
export class Notification {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => PatientProfile, { nullable: false, onDelete: 'CASCADE' })
  patient: PatientProfile;

  @ManyToOne(() => Appointment, { nullable: false, onDelete: 'CASCADE' })
  appointment: Appointment;

  @Column({
    type: 'enum',
    enum: NotificationType,
  })
  type: NotificationType;

  @Column()
  title: string;

  @Column({ type: 'text' })
  message: string;

  @Column()
  eventKey: string;

  @Column({ default: false })
  isRead: boolean;

  @CreateDateColumn()
  createdAt: Date;
}
