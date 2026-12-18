import { Body, Controller, Get, NotFoundException, Param, Patch, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { BearerGuard } from '../auth/bearer.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { DatabaseService } from '../database.service';
import { Role } from '../generated/prisma/client';
import { parseInput } from '../parse-input';

const updateRoleInput = z.strictObject({
    role: z.enum([Role.STUDENT, Role.TEACHER]),
});

@Controller('admin')
@UseGuards(BearerGuard, RolesGuard)
@Roles(Role.ADMIN)
export class AdminController {
    constructor(private readonly database: DatabaseService) { }

    @Get('users')
    listUsers() {
        return this.database.client.user.findMany({
            select: { id: true, username: true, name: true, role: true, createdAt: true },
            orderBy: { createdAt: 'desc' },
        });
    }

    @Patch('users/:id/role')
    async updateRole(@Param('id') id: string, @Body() body: unknown) {
        const { role } = parseInput(updateRoleInput, body, 'Invalid role.');
        const existing = await this.database.client.user.findUnique({ where: { id }, select: { id: true } });
        if (!existing) throw new NotFoundException('User not found.');

        return this.database.client.user.update({
            where: { id },
            data: { role },
            select: { id: true, username: true, name: true, role: true },
        });
    }
}