import './env';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { WsHub } from './realtime/ws-hub.service';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  // Behind the hosting platform's proxy: use the real client IP for rate limits.
  app.set('trust proxy', 1);
  app.setGlobalPrefix('api');
  app.enableCors();
  app.enableShutdownHooks();
  // WebSocket hub at /ws on the same port as the HTTP API.
  app.get(WsHub).attach(app.getHttpServer());
  await app.listen(process.env.PORT ?? 3000);
}
void bootstrap();
