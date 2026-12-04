// SIMULACRO para pruebas (en Personal `role` es un enum de MySQL). No copiar a rrhhmini.
import { Column, Entity, JoinColumn, OneToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Employee } from '../employees/employee.entity';
import { Role } from './role.enum';

@Entity()
export class User {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ unique: true }) username!: string;
  @Column() passwordHash!: string;
  @Column({ type: 'varchar', default: Role.EMPLOYEE }) role!: Role;
  @OneToOne(() => Employee) @JoinColumn() employee!: Employee;
}
