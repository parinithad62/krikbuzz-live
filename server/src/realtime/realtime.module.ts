import { Global, Module } from '@nestjs/common';
import { WsHub } from './ws-hub.service';

@Global()
@Module({
  providers: [WsHub],
  exports: [WsHub],
})
export class RealtimeModule {}
