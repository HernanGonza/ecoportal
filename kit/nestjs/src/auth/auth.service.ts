// SIMULACRO para pruebas: el `login()` es idéntico al de dist/auth/auth.service.js de Personal. No copiar a rrhhmini.
import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from './user.entity';

@Injectable()
export class AuthService {
  constructor(@InjectRepository(User) private usersRepository: Repository<User>, private jwtService: JwtService) {}

  async login(user: { id: string }) {
    const fullUser = await this.usersRepository.findOne({ where: { id: user.id }, relations: ['employee'] });
    if (!fullUser) return null;
    const payload = { username: fullUser.username, sub: fullUser.id, role: fullUser.role, employeeId: fullUser.employee?.id };
    return {
      access_token: this.jwtService.sign(payload),
      user: { username: fullUser.username, role: fullUser.role, id: fullUser.id, employeeId: fullUser.employee?.id,
        firstName: fullUser.employee?.firstName, lastName: fullUser.employee?.lastName },
    };
  }
}
