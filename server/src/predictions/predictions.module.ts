import { Module } from '@nestjs/common';
import { MatchesModule } from '../matches/matches.module';
import { SimulatorModule } from '../simulator/simulator.module';
import { PredictionsController } from './predictions.controller';
import { PredictionsService } from './predictions.service';

@Module({
  imports: [MatchesModule, SimulatorModule],
  controllers: [PredictionsController],
  providers: [PredictionsService],
})
export class PredictionsModule {}
