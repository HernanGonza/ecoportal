import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { AuthModule } from '../auth/auth.module';
import { User } from '../auth/user.entity';
import { SsoController } from './sso.controller';
import { SsoService } from './sso.service';

/** Ingreso único con el ECOportal. Se suma a AppModule; no modifica el login existente. */
@Module({
  imports: [ConfigModule, TypeOrmModule.forFeature([User]), AuthModule, AuditModule],
  providers: [SsoService],
  controllers: [SsoController],
})
export class SsoModule {}
