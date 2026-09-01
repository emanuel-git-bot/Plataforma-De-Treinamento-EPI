import { Hono } from 'hono';
import { getPrisma } from '../plugins/prisma.js';
import { Bindings } from '../server.js';
import { MercadoPagoConfig, Payment } from 'mercadopago';
import { decrypt } from '../utils/crypto.js';
import { secureAlphanumeric } from '../utils/random.js';

export const webhookRoutes = new Hono<{ Bindings: Bindings }>();

// DISABLED: there is no real PagBank integration anywhere in this codebase
// (only Mercado Pago is implemented; see services/payments/), so there is no
// way to verify a PagBank webhook against the actual gateway. As written this
// endpoint trusted whatever { gatewayId, status: 'PAID' } a caller posted and
// minted real vouchers/enrollments for it, with zero authenticity check —
// a full payment bypass. Keep disabled until real PagBank + signature
// verification is built.
webhookRoutes.post('/webhooks/pagbank', async (c) => {
  return c.json({ error: 'PagBank não está integrado nesta instância.' }, 501);
});

webhookRoutes.post('/webhooks/mercadopago', async (c) => {
  const prisma = getPrisma(c.env);
  
  // Mercado Pago envia notificações via Webhook (POST body JSON) ou IPN (query params).
  let paymentId = c.req.query('data.id');
  let type = c.req.query('type');

  if (!paymentId) {
    try {
      const body = await c.req.json();
      if (body.type === 'payment' && body.data?.id) {
        paymentId = body.data.id;
        type = body.type;
      }
    } catch (e) {
      // Body not JSON or empty
    }
  }
  
  if (!paymentId || type !== 'payment') {
    return c.json({ received: true }); // Ignore non-payment notifications
  }

  // Find the order that has this Mercado Pago payment ID as gatewayId
  const order = await prisma.order.findFirst({ where: { gatewayId: paymentId.toString() } });
  if (!order) return c.json({ error: 'Order not found' }, 404);

  if (order.status === 'paid') {
    return c.json({ received: true, message: 'Already processed' });
  }

  // A webhook body is unauthenticated input: anyone who knows (or guesses) a
  // gatewayId could otherwise POST this endpoint directly and get an order
  // marked paid for free. Always confirm the real payment status with
  // Mercado Pago's own API before crediting anything.
  const settings = await prisma.systemSettings.findFirst();
  const token = settings?.gatewayToken ? await decrypt(settings.gatewayToken) : null;
  if (!token) {
    return c.json({ error: 'Gateway not configured' }, 500);
  }

  let approved = false;
  try {
    const client = new MercadoPagoConfig({ accessToken: token });
    const payment = await new Payment(client).get({ id: paymentId });
    approved = payment.status === 'approved';
  } catch (err) {
    return c.json({ error: 'Could not verify payment with Mercado Pago' }, 502);
  }

  if (!approved) {
    return c.json({ received: true, message: 'Payment not approved yet' });
  }

  await prisma.order.update({ where: { id: order.id }, data: { status: 'paid' } });
  
  if (order.companyId && order.planId) {
    // B2B: Create Vouchers
    const plan = await prisma.plan.findUnique({ where: { id: order.planId } });
    if (plan) {
      const vouchersToCreate = Array.from({ length: plan.voucherCount }).map(() => ({
        code: `VTC-${order.companyId}-${secureAlphanumeric(6).toUpperCase()}`,
        companyId: order.companyId as number,
        status: 'active'
      }));
      await prisma.voucher.createMany({ data: vouchersToCreate });
      console.log(`[NF-e Trigger] Emitindo Nota Fiscal B2B para o pedido ${order.id} após webhook Mercado Pago...`);
    }
  } else if (order.userId && order.courseId) {
    // B2C: Create Enrollment
    await prisma.enrollment.create({
      data: { userId: order.userId, courseId: order.courseId, status: 'in_progress', progress: 0 }
    });
    console.log(`[NF-e Trigger] Emitindo Nota Fiscal B2C para o pedido ${order.id} após webhook Mercado Pago...`);
  }

  return c.json({ received: true });
});

