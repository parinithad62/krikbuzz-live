import './env';
import type { Server } from 'http';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { WsHub } from './realtime/ws-hub.service';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix('api');
  app.enableCors();
  app.enableShutdownHooks();
  // WebSocket hub at /ws on the same port as the HTTP API.
  app.get(WsHub).attach(app.getHttpServer() as Server);
  await app.listen(process.env.PORT ?? 3000);
}
void bootstrap();
