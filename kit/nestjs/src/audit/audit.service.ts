// SIMULACRO para pruebas: guarda en memoria lo que se registra. No copiar a rrhhmini.
import { Injectable } from '@nestjs/common';

@Injectable()
export class AuditService {
  readonly entradas: Record<string, unknown>[] = [];
  log(entrada: Record<string, unknown>) { this.entradas.push(entrada); }
}
