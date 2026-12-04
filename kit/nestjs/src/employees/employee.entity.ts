// SIMULACRO para pruebas (solo las columnas que usa el módulo sso). No copiar a rrhhmini.
import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity()
export class Employee {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ nullable: true }) firstName!: string;
  @Column({ nullable: true }) lastName!: string;
  @Column({ nullable: true }) email!: string;
  @Column({ nullable: true }) dni!: string;
  @Column({ default: true }) isActive!: boolean;
}
