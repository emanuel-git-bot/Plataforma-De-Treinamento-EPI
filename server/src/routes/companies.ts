import { Hono } from 'hono';
import { getPrisma } from '../plugins/prisma.js';
import { authenticate, UserPayload } from '../middlewares/auth.js';
import { Bindings } from '../server.js';

export const companyRoutes = new Hono<{ Bindings: Bindings, Variables: { user: UserPayload } }>();

// Every /companies/:id/* route below acts on one company's data (vouchers, students,
// purchases). Without this check, any authenticated user could pass any company's id
// and read or modify a different company's data. Admins may act on any company.
function assertOwnCompany(jwtUser: UserPayload, id: string) {
  if (jwtUser.role === 'admin') return true;
  return jwtUser.companyId === Number(id);
}

// Not called by the frontend (registration creates companies internally) and unused
// enough to spam-create rows for any logged-in user; restrict to admin.
companyRoutes.post('/companies', authenticate, async (c) => {
  const jwtUser = c.get('user');
  if (jwtUser.role !== 'admin') return c.json({ error: 'Access denied' }, 403);
  const prisma = getPrisma(c.env);
  const body = await c.req.json();
  const { name, cnpj } = body;
  const company = await prisma.company.create({ data: { name, cnpj } });
  return c.json(company);
});

companyRoutes.get('/b2b/plans', authenticate, async (c) => {
  const prisma = getPrisma(c.env);
  const plans = await prisma.plan.findMany({ orderBy: { price: 'asc' } });
  return c.json(plans);
});

companyRoutes.post('/b2b/orders/simulate', authenticate, async (c) => {
  const prisma = getPrisma(c.env);
  const body = await c.req.json();
  const { planId, couponCode } = body;
  const plan = await prisma.plan.findUnique({ where: { id: Number(planId) } });
  if (!plan) return c.json({ error: 'Plano não encontrado' }, 404);

  let discount = 0;
  let coupon = null;

  if (couponCode) {
    coupon = await prisma.coupon.findUnique({ where: { code: couponCode } });
    if (coupon) {
      if (coupon.validUntil && new Date() > coupon.validUntil) {
        return c.json({ error: 'Cupom expirado' }, 400);
      }
      discount = (plan.price * coupon.discount) / 100;
    } else {
      return c.json({ error: 'Cupom inválido' }, 400);
    }
  }

  const finalPrice = Math.max(0, plan.price - discount);

  return c.json({
    planPrice: plan.price,
    discount,
    finalPrice,
    coupon: coupon ? { id: coupon.id, code: coupon.code, discount: coupon.discount } : null
  });
});

// DISABLED: created an order marked 'completed' and minted real vouchers with
// no payment provider call at all — any company account could get free vouchers
// for any plan. Not called anywhere in the frontend; the real, paid flow is
// POST /orders/checkout (ecommerce.ts), which actually charges through the
// payment provider before creating vouchers.
companyRoutes.post('/b2b/orders', authenticate, async (c) => {
  return c.json({ error: 'Use /orders/checkout para comprar um plano.' }, 410);
});

// DISABLED: same issue as above — generated vouchers for free with no payment
// check at all, and isn't called anywhere in the frontend either.
companyRoutes.post('/companies/:id/purchase', authenticate, async (c) => {
  return c.json({ error: 'Use /orders/checkout para comprar um plano.' }, 410);
});

companyRoutes.get('/companies/:id/vouchers', authenticate, async (c) => {
  const prisma = getPrisma(c.env);
  const id = c.req.param('id');
  const jwtUser = c.get('user');
  if (!assertOwnCompany(jwtUser, id)) return c.json({ error: 'Access denied' }, 403);
  const vouchers = await prisma.voucher.findMany({ where: { companyId: Number(id) } });
  return c.json(vouchers);
});

companyRoutes.post('/companies/:id/distribute', authenticate, async (c) => {
  return c.json({ success: true, message: 'Emails sent successfully' });
});

companyRoutes.get('/companies/:id/students', authenticate, async (c) => {
  const prisma = getPrisma(c.env);
  const id = c.req.param('id');
  const jwtUser = c.get('user');
  if (!assertOwnCompany(jwtUser, id)) return c.json({ error: 'Access denied' }, 403);
  const search = c.req.query('search');


  const students = await prisma.companyStudent.findMany({
    where: {
      companyId: Number(id),
      // The company's own manager account also has a CompanyStudent row (needed for
      // /auth/login to resolve its companyId — see auth.ts) but is not an employee.
      user: {
        role: { not: 'company' },
        ...(search ? { name: { contains: search } } : {})
      }
    },
    include: {
      user: {
        include: {
          enrollments: true,
          certificates: true
        }
      }
    }
  });

  const result = students.map(cs => {
    const u = cs.user;
    return {
      id: u.id,
      name: u.name,
      email: u.email,
      status: u.enrollments.length > 0 ? (u.certificates.length > 0 ? 'certified' : 'in_progress') : 'pending',
      progress: u.enrollments.length > 0 ? u.enrollments[0].progress : 0,
      courses: u.enrollments.length,
      cert: u.certificates.length > 0
    };
  });

  return c.json(result);
});

companyRoutes.delete('/companies/:id/students/:userId', authenticate, async (c) => {
  const prisma = getPrisma(c.env);
  const id = c.req.param('id');
  const userId = c.req.param('userId');
  const jwtUser = c.get('user');
  if (!assertOwnCompany(jwtUser, id)) return c.json({ error: 'Access denied' }, 403);

  const link = await prisma.companyStudent.findUnique({ where: { userId: Number(userId) } });
  if (!link || link.companyId !== Number(id)) {
    return c.json({ error: 'Student not found in this company' }, 404);
  }

  await prisma.companyStudent.delete({
    where: { userId: Number(userId) }
  });
  return c.json({ success: true });
});
