import { Controller, Get, Header, Query, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { UserRole } from '../generated/prisma/enums.js';
import { ReportsService } from './reports.service.js';
import { ExportQueryDto, RangeQueryDto } from './dto/export-query.dto.js';

/** AD-06: report export (admin only, per the SRS permission matrix). */
@Controller('admin/reports')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN, UserRole.SUPER_DEV)
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  /** Figures for the printable report (saved as PDF from the browser). */
  @Get('range')
  range(@Query() query: RangeQueryDto) {
    return this.reports.rangeReport(query);
  }

  @Get('export')
  @Header('Cache-Control', 'no-store')
  async export(@Query() query: ExportQueryDto, @Res() res: Response) {
    const file = await this.reports.export(query);
    res
      .status(200)
      .type('text/csv; charset=utf-8')
      .attachment(file.filename)
      .send(file.csv);
  }
}
