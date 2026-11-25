import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { Logger } from '@nestjs/common';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create(AppModule);

  app.enableCors({
    origin: '*',
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    credentials: true,
  });

  const PORT = process.env.PORT || 3002;
  await app.listen(PORT, '0.0.0.0');
  logger.log(`🚀 Load Testing Orchestrator Backend running on http://localhost:${PORT}`);
  logger.log(`🔌 WebSocket Gateway ready for live metrics`);
}
bootstrap();
