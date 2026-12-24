import { Global, Module } from '@nestjs/common';
import { MatchesModule } from '../matches/matches.module';
import { SimulatorModule } from '../simulator/simulator.module';
import { AskController } from './ask.controller';
import { AskService } from './ask.service';
import { CommentaryService } from './commentary.service';
import { LlmService } from './llm.service';

@Global()
@Module({
  imports: [MatchesModule, SimulatorModule],
  controllers: [AskController],
  providers: [LlmService, CommentaryService, AskService],
  exports: [LlmService],
})
export class AiModule {}
