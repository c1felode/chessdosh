import { Controller, Get, NotFoundException, Param, Query } from '@nestjs/common';
import { gambits, findGambit } from './gambits.service';

@Controller('gambits')
export class GambitsController {
  @Get()
  list(@Query('q') q?: string, @Query('side') side?: string, @Query('level') level?: string) {
    return gambits(q, side, level);
  }

  @Get(':slug')
  detail(@Param('slug') slug: string) {
    const gambit = findGambit(slug);
    if (!gambit) throw new NotFoundException('Gambit not found.');
    return gambit;
  }

}
