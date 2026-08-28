import { Hono } from 'hono';
import { getPrisma } from '../plugins/prisma.js';
import bcrypt from 'bcryptjs';
import { sign } from 'hono/jwt';
import { Bindings } from '../server.js';

export const authRoutes = new Hono<{ Bindings: Bindings }>();

// Tokens with no `exp` claim never expire — a leaked/stolen token would stay
// valid forever. 30 days matches a normal "stay logged in" session length.
const TOKEN_TTL_SECONDS = 60 * 60 * 24 * 30;
function signAuthToken(secret: string, payload: Record<string, unknown>) {
  return sign({ ...payload, exp: Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS }, secret);
}

authRoutes.post('/auth/register', async (c) => {
  const prisma = getPrisma(c.env);
  const body = await c.req.json();
  const { name, email, password, role: requestedRole, areaId, voucherCode, companyName, cnpj } = body;

  // Public registration may only ever create self-service roles. 'admin' and 'hr'
  // are provisioned internally and must never be settable from this endpoint.
  const role = requestedRole === 'company' ? 'company' : 'student';

  if (!password || password.length < 8) {
    return c.json({ error: 'A senha precisa ter no mínimo 8 caracteres' }, 400);
  }

  const existingUser = await prisma.user.findUnique({ where: { email } });
  if (existingUser) {
    return c.json({ error: 'Email already exists' }, 400);
  }

  const hashedPassword = await bcrypt.hash(password, 10);
  let companyId = null;

  if (role === 'company' && companyName && cnpj) {
    const existingCompany = await prisma.company.findUnique({ where: { cnpj } });
    if (existingCompany) {
      return c.json({ error: 'CNPJ already exists' }, 400);
    }
    const newCompany = await prisma.company.create({
      data: {
        name: companyName,
        cnpj,
        areaId
      }
    });
    companyId = newCompany.id;
  } else if (voucherCode) {
    const voucher = await prisma.voucher.findUnique({ where: { code: voucherCode } });
    if (voucher && voucher.status === 'active') {
      companyId = voucher.companyId;
      await prisma.voucher.update({
        where: { id: voucher.id },
        data: { status: 'used' }
      });
    }
  }

  const user = await prisma.user.create({
    data: {
      name,
      email,
      password: hashedPassword,
      role: role || 'student',
      areaId
    }
  });

  // Note: the schema has no separate "company manager" link — CompanyStudent is the
  // only way a User is associated with a Company, and /auth/login derives the JWT's
  // companyId from it. So the manager account gets one too; /companies/:id/students
  // (companies.ts) explicitly filters role='company' back out of the employee list.
  if (companyId) {
    await prisma.companyStudent.create({
      data: {
        userId: user.id,
        companyId
      }
    });
    if (voucherCode) {
       await prisma.voucher.update({
        where: { code: voucherCode },
        data: { usedById: user.id }
      });
    }
  }

  const payload = { id: user.id, role: user.role, companyId, permissions: user.permissions };
  const token = await signAuthToken(c.env.JWT_SECRET, payload);

  return c.json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role, companyId, permissions: user.permissions } });
});

authRoutes.post('/auth/login', async (c) => {
  const prisma = getPrisma(c.env);
  const body = await c.req.json();
  const { email, password } = body;

  const user = await prisma.user.findUnique({ 
    where: { email },
    include: { companyStudent: true }
  });

  if (!user) {
    return c.json({ error: 'Invalid credentials' }, 401);
  }

  const isValid = await bcrypt.compare(password, user.password);
  if (!isValid) {
    return c.json({ error: 'Invalid credentials' }, 401);
  }

  const companyId = user.companyStudent?.companyId || null;
  const payload = { id: user.id, role: user.role, companyId, permissions: user.permissions };
  const token = await signAuthToken(c.env.JWT_SECRET, payload);

  return c.json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role, companyId, permissions: user.permissions } });
});

// Google Login Endpoint
// DISABLED: this endpoint decoded the Google credential without verifying its
// signature against Google's JWKS, allowing anyone to log in as any existing
// user (or create one) just by crafting an unsigned token with that user's
// email. The frontend's Google button is already disabled; keep this off
// until real signature verification (Google JWKS + configured OAuth client
// ID) is implemented.
authRoutes.post('/auth/google', async (c) => {
  return c.json({ error: 'Login com Google temporariamente indisponível.' }, 501);
});
