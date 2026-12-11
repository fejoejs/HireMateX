import { INestApplication, ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';
import * as express from 'express';
import { sanitizeMongoInput } from './common/sanitize';

export function configureApp(app: INestApplication): void {
  // Increase payload limits for base64 image uploads (like profile pictures)
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ limit: '10mb', extended: true }));

  // Sanitize all incoming bodies, queries, and route params against MongoDB operators ($ne, $gt, etc.)
  app.use(
    (
      req: express.Request,
      res: express.Response,
      next: express.NextFunction,
    ) => {
      if (req.body) sanitizeMongoInput(req.body);
      if (req.query) sanitizeMongoInput(req.query);
      if (req.params) sanitizeMongoInput(req.params);
      next();
    },
  );

  // Enable Helmet for comprehensive security headers
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  // Strict CORS configuration driven by environment variables
  const allowedOrigins = [
    ...(process.env.VERCEL || process.env.NODE_ENV === 'production'
      ? []
      : ['http://localhost:3000', 'http://localhost:3001']),
    ...(process.env.WEB_URL
      ? [process.env.WEB_URL.trim().replace(/\/+$/, '')]
      : []),
    ...(process.env.CORS_ORIGINS
      ? process.env.CORS_ORIGINS.split(',')
          .map((o) => o.trim().replace(/\/+$/, ''))
          .filter(Boolean)
      : []),
  ];
  app.enableCors({
    origin: (
      origin: string | undefined,
      callback: (err: Error | null, allow?: boolean) => void,
    ) => {
      if (
        !origin ||
        allowedOrigins.indexOf(origin) !== -1 ||
        origin.startsWith('chrome-extension://') ||
        /https?:\/\/([a-z0-9-]+\.)*(linkedin\.com|indeed\.com|naukri\.com)(:\d+)?$/i.test(
          origin,
        )
      ) {
        callback(null, true);
      } else {
        callback(new Error('Not allowed by CORS'));
      }
    },
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
    }),
  );
}
