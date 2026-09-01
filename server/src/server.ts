import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { secureHeaders } from 'hono/secure-headers';
import { authRoutes } from './routes/auth.js';
import { userRoutes } from './routes/users.js';
import { courseRoutes } from './routes/courses.js';
import { paymentRoutes } from './routes/payments.js';
import { voucherRoutes } from './routes/vouchers.js';
import { companyRoutes } from './routes/companies.js';
import { adminRoutes } from './routes/admin.js';
import { classroomRoutes } from './routes/classroom.js';
import { certificateRoutes } from './routes/certificates.js';
import { analyticsRoutes } from './routes/analytics.js';
import { ecommerceRoutes } from './routes/ecommerce.js';
import { webhookRoutes } from './routes/webhooks.js';

export type Bindings = {
  DB: D1Database;
  BUCKET: R2Bucket;
  JWT_SECRET: string;
};

const app = new Hono<{ Bindings: Bindings }>();

// Global Middlewares
const ALLOWED_ORIGINS = [
  'https://riscozero.pages.dev',
  'https://riscoz.com.br',
  'https://www.riscoz.com.br',
  'http://localhost:5173',
];
// Cloudflare Pages preview deployments use a per-commit subdomain
// (<hash>.riscozero.pages.dev) — matched separately since it's not a fixed string.
const PAGES_PREVIEW_ORIGIN = /^https:\/\/[a-z0-9-]+\.riscozero\.pages\.dev$/;

app.use('*', cors({
  origin: (origin) => {
    if (origin && (ALLOWED_ORIGINS.includes(origin) || PAGES_PREVIEW_ORIGIN.test(origin))) {
      return origin;
    }
    return undefined;
  },
}));
app.use('*', secureHeaders());

// Routes
app.route('/', authRoutes);
app.route('/', userRoutes);
app.route('/', courseRoutes);
app.route('/', paymentRoutes);
app.route('/', voucherRoutes);
app.route('/', companyRoutes);
app.route('/', adminRoutes);
app.route('/', classroomRoutes);
app.route('/', certificateRoutes);
app.route('/', analyticsRoutes);
app.route('/', ecommerceRoutes);
app.route('/', webhookRoutes);

app.get('/health', (c) => {
  return c.json({ status: 'ok', message: 'riscozero-api is running on Cloudflare Workers (Hono)' });
});

export default app;
