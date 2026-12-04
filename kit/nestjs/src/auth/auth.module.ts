// SIMULACRO para pruebas: igual en lo que importa (JWT con JWT_SECRET, 8 h; exporta AuthService). No copiar a rrhhmini.
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthService } from './auth.service';
import { User } from './user.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([User]),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: async (c: ConfigService) => ({ secret: c.get('JWT_SECRET'), signOptions: { expiresIn: '8h' } }),
      inject: [ConfigService],
    }),
  ],
  providers: [AuthService],
  exports: [AuthService],
})
export class AuthModule {}
